/**
 * On-device facial landmark detector powered by MediaPipe Face Landmarker (478 3D points).
 * Falls back cleanly to an offline pixel-region locator only if the WASM/CDN bundle cannot be reached.
 */

const TASKS_VISION_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
const WASM_ROOT =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const OBJECT_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";

const LIVING_CATEGORIES = new Set([
  "person",
  "bird",
  "cat",
  "dog",
  "horse",
  "sheep",
  "cow",
  "elephant",
  "bear",
  "zebra",
  "giraffe",
]);

let landmarkerPromise = null;
let filesetResolverRef = null;
let visionModuleRef = null;
let objectDetectorPromise = null;
let engineMode = "loading"; // "mediapipe" | "offline" | "loading"

function withTimeout(promise, ms, fallbackVal) {
  let timer = null;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallbackVal), ms);
    }),
  ]);
}

export function getEngineMode() {
  return engineMode;
}

export async function initFaceEngine(onStatus) {
  if (landmarkerPromise) return landmarkerPromise;

  landmarkerPromise = (async () => {
    try {
      onStatus?.("Loading face engine...");
      const initWork = (async () => {
        const vision = await import(TASKS_VISION_URL);
        visionModuleRef = vision;
        const { FaceLandmarker, FilesetResolver } = vision;
        const filesetResolver = await FilesetResolver.forVisionTasks(WASM_ROOT);
        filesetResolverRef = filesetResolver;

        return FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
          runningMode: "IMAGE",
          numFaces: 1,
          outputFacialTransformationMatrixes: true,
        });
      })();

      // Never hang indefinitely on slow CDN/WASM initialization
      const instance = await withTimeout(initWork, 7000, null);
      if (!instance) {
        engineMode = "offline";
        onStatus?.("Fast Pixel Mode active");
        return null;
      }

      engineMode = "mediapipe";
      onStatus?.("Face engine ready (100% on-device)");
      return instance;
    } catch {
      engineMode = "offline";
      onStatus?.("Fast Pixel Mode active");
      return null;
    }
  })();

  return landmarkerPromise;
}

async function getLazyObjectDetector() {
  if (!visionModuleRef || !filesetResolverRef) return null;
  if (!objectDetectorPromise) {
    const loader = visionModuleRef.ObjectDetector.createFromOptions(filesetResolverRef, {
      baseOptions: { modelAssetPath: OBJECT_MODEL_URL, delegate: "CPU" },
      runningMode: "IMAGE",
      scoreThreshold: 0.25,
      maxResults: 5,
    }).catch(() => null);
    objectDetectorPromise = withTimeout(loader, 4000, null);
  }
  return objectDetectorPromise;
}

/**
 * Detects facial landmarks on humans and animals only.
 * Rejects non-living objects with a clear error message.
 * Guaranteed to resolve/reject within a bounded timeout so analysis never stalls.
 */
export async function detectFace(canvas, onStatus) {
  const runDetect = async () => {
    const landmarker = await initFaceEngine(onStatus);

    // 1. Direct 3D human face landmark detection (works for clear & most faces)
    if (landmarker) {
      try {
        const res = landmarker.detect(canvas);
        if (res.faceLandmarks && res.faceLandmarks.length > 0) {
          return {
            landmarks: res.faceLandmarks[0],
            mode: "mediapipe",
          };
        }
      } catch {
        // Fall through to living-subject check
      }
    }

    // 2. Check for dark/unclear human OR animal via lazy on-device ObjectDetector
    const objectDetectorInstance = await getLazyObjectDetector();
    if (objectDetectorInstance) {
      try {
        const objRes = objectDetectorInstance.detect(canvas);
        const detections = objRes?.detections || [];
        const livingMatch = detections.find((d) =>
          d.categories?.some((c) => LIVING_CATEGORIES.has(String(c.categoryName).toLowerCase()))
        );

        if (livingMatch) {
          const bbox = livingMatch.boundingBox;
          const fallbackLandmarks = estimateOfflineLandmarks(canvas, bbox);
          return {
            landmarks: fallbackLandmarks,
            mode: "offline",
          };
        }

        // No human or animal detected (e.g. non-living object, blank image, etc.)
        throw new Error("Add clear faces.");
      } catch (err) {
        if (err.message === "Add clear faces.") {
          throw err;
        }
      }
    }

    // 3. Offline fallback (when CDN/ObjectDetector is unavailable or timed out): require organic face structure
    if (!hasOrganicFaceStructure(canvas)) {
      throw new Error("Add clear faces.");
    }

    const fallbackLandmarks = estimateOfflineLandmarks(canvas);
    return {
      landmarks: fallbackLandmarks,
      mode: "offline",
    };
  };

  const result = await withTimeout(runDetect(), 9500, "__TIMED_OUT__");
  if (result === "__TIMED_OUT__") {
    if (!hasOrganicFaceStructure(canvas)) {
      throw new Error("Add clear faces.");
    }
    return {
      landmarks: estimateOfflineLandmarks(canvas),
      mode: "offline",
    };
  }
  return result;
}

function hasOrganicFaceStructure(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;

  let lumas = [];
  let leftSum = 0;
  let rightSum = 0;
  let pairCount = 0;

  const step = Math.max(4, Math.floor(Math.min(w, h) / 48));
  for (let y = Math.floor(h * 0.2); y < h * 0.8; y += step) {
    for (let x = Math.floor(w * 0.25); x < w * 0.5; x += step) {
      const li = (y * w + x) * 4;
      const ri = (y * w + (w - 1 - x)) * 4;
      const lL = 0.299 * img[li] + 0.587 * img[li + 1] + 0.114 * img[li + 2];
      const rL = 0.299 * img[ri] + 0.587 * img[ri + 1] + 0.114 * img[ri + 2];
      lumas.push(lL, rL);
      leftSum += lL;
      rightSum += rL;
      pairCount++;
    }
  }

  if (lumas.length < 16) return false;
  const mean = lumas.reduce((a, b) => a + b, 0) / lumas.length;
  const std = Math.sqrt(lumas.reduce((a, v) => a + (v - mean) ** 2, 0) / lumas.length);
  const symDiff = Math.abs(leftSum - rightSum) / Math.max(1, pairCount);

  // Reject flat/blank/uniform surfaces (std < 8) or strongly asymmetric non-face clutter
  return std >= 8 && symDiff < 42;
}

function estimateOfflineLandmarks(canvas, bbox = null) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;

  // If ObjectDetector gave us a living-subject bounding box (person or animal), anchor to it
  if (bbox && bbox.width > 10 && bbox.height > 10) {
    const cx = Math.max(0.15, Math.min(0.85, (bbox.originX + bbox.width * 0.5) / w));
    // Upper portion of a person box is typically the head/face; for animals it's centered-upper
    const cy = Math.max(0.15, Math.min(0.82, (bbox.originY + bbox.height * 0.36) / h));
    const bw = Math.max(0.24, Math.min(0.72, (bbox.width / w) * 0.65));
    const bh = Math.max(0.28, Math.min(0.76, (bbox.height / h) * 0.52));
    return projectCanonicalLandmarks(cx, cy, bw, bh);
  }

  // Estimate skin-like pixel bounding box to anchor the portrait region
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;

  const step = Math.max(2, Math.floor(Math.min(w, h) / 120));
  for (let y = Math.floor(h * 0.08); y < h * 0.88; y += step) {
    for (let x = Math.floor(w * 0.12); x < w * 0.88; x += step) {
      const idx = (y * w + x) * 4;
      const r = img[idx];
      const g = img[idx + 1];
      const b = img[idx + 2];
      const isSkin =
        r > 18 &&
        r >= g &&
        r >= b &&
        (r - b >= 4 || (r + g + b) / 3 > 25);

      if (isSkin) {
        sumX += x;
        sumY += y;
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const cx = count > 30 ? sumX / count / w : 0.5;
  const cy = count > 30 ? sumY / count / h : 0.48;
  const bw = count > 30 ? Math.max(0.28, Math.min(0.68, (maxX - minX) / w)) : 0.44;
  const bh = count > 30 ? Math.max(0.36, Math.min(0.76, (maxY - minY) / h)) : 0.58;

  return projectCanonicalLandmarks(cx, cy, bw, bh);
}

function projectCanonicalLandmarks(cx, cy, bw, bh) {

  // Populate sparse landmark table needed by analyzer & overlay
  const pts = Array.from({ length: 478 }, () => ({ x: cx, y: cy, z: 0 }));
  const set = (i, dx, dy, dz = 0) => {
    pts[i] = {
      x: Math.max(0.02, Math.min(0.98, cx + dx * bw)),
      y: Math.max(0.02, Math.min(0.98, cy + dy * bh)),
      z: dz,
    };
  };

  set(10, 0, -0.46, -0.02);
  set(151, 0, -0.34, -0.03);
  set(109, -0.18, -0.40, 0);
  set(338, 0.18, -0.40, 0);
  set(168, 0, -0.16, -0.04);
  set(9, 0, -0.22, -0.03);
  set(6, 0, -0.08, -0.05);
  set(1, 0, 0.03, -0.09);
  set(2, 0, 0.09, -0.04);
  set(13, 0, 0.21, -0.03);
  set(14, 0, 0.25, -0.03);
  set(152, 0, 0.48, -0.02);

  // Eyes & brows
  set(33, -0.27, -0.14, 0.01);
  set(133, -0.11, -0.13, -0.01);
  set(159, -0.19, -0.16, -0.01);
  set(145, -0.19, -0.11, -0.01);
  set(468, -0.19, -0.135, -0.01);

  set(362, 0.11, -0.13, -0.01);
  set(263, 0.27, -0.14, 0.01);
  set(386, 0.19, -0.16, -0.01);
  set(374, 0.19, -0.11, -0.01);
  set(473, 0.19, -0.135, -0.01);

  set(70, -0.31, -0.23, 0);
  set(105, -0.20, -0.25, -0.01);
  set(107, -0.09, -0.23, -0.01);
  set(336, 0.09, -0.23, -0.01);
  set(334, 0.20, -0.25, -0.01);
  set(300, 0.31, -0.23, 0);

  // Cheeks, nose wings, mouth, jaw
  set(234, -0.44, -0.04, 0.08);
  set(454, 0.44, -0.04, 0.08);
  set(50, -0.26, 0.03, -0.02);
  set(280, 0.26, 0.03, -0.02);
  set(101, -0.18, 0.01, -0.02);
  set(330, 0.18, 0.01, -0.02);
  set(118, -0.21, -0.05, -0.01);
  set(347, 0.21, -0.05, -0.01);
  set(205, -0.21, 0.12, -0.01);
  set(425, 0.21, 0.12, -0.01);
  set(49, -0.10, 0.07, -0.02);
  set(279, 0.10, 0.07, -0.02);
  set(61, -0.14, 0.23, 0);
  set(291, 0.14, 0.23, 0);

  set(132, -0.41, 0.12, 0.07);
  set(58, -0.38, 0.20, 0.06);
  set(172, -0.34, 0.28, 0.04);
  set(136, -0.26, 0.36, 0.02);
  set(150, -0.18, 0.42, 0.01);
  set(149, -0.12, 0.45, 0);
  set(176, -0.07, 0.47, -0.01);
  set(148, -0.03, 0.48, -0.02);

  set(361, 0.41, 0.12, 0.07);
  set(288, 0.38, 0.20, 0.06);
  set(397, 0.34, 0.28, 0.04);
  set(365, 0.26, 0.36, 0.02);
  set(379, 0.18, 0.42, 0.01);
  set(378, 0.12, 0.45, 0);
  set(400, 0.07, 0.47, -0.01);
  set(377, 0.03, 0.48, -0.02);

  return pts;
}
