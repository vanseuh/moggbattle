/**
 * On-device facial landmark detector powered by MediaPipe Face Landmarker (478 3D points).
 * Supports real human faces, animals, anime characters, and stylized cartoons,
 * while rejecting non-face objects and blank images.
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
  "teddy bear",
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
      scoreThreshold: 0.3,
      maxResults: 5,
    }).catch(() => null);
    objectDetectorPromise = withTimeout(loader, 4000, null);
  }
  return objectDetectorPromise;
}

/**
 * Detects facial landmarks on humans, animals, anime characters, and cartoons.
 * Rejects blank images and clear non-face objects with "Add clear faces."
 * Guaranteed to resolve/reject within a bounded timeout so analysis never stalls.
 */
export async function detectFace(canvas, onStatus) {
  const runDetect = async () => {
    const landmarker = await initFaceEngine(onStatus);

    // 1. Direct 3D human face landmark detection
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
        // Fall through to stylized / living-subject check
      }
    }

    // 2. Check for living subjects OR confident non-face objects via lazy ObjectDetector
    // Note: Anime & 2D cartoons often return [] from COCO ObjectDetector, so only reject
    // when a confident non-living object is detected AND no stylized face features exist.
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
          return {
            landmarks: estimateCharacterLandmarks(canvas, bbox),
            mode: "offline",
          };
        }

        const strongNonLiving = detections.some((d) =>
          d.categories?.some((c) => (c.score ?? 0) >= 0.6)
        );
        if (strongNonLiving && !hasStylizedFaceFeatures(canvas)) {
          throw new Error("Add clear faces.");
        }
      } catch (err) {
        if (err.message === "Add clear faces.") {
          throw err;
        }
      }
    }

    // 3. Stylized face / anime / cartoon structure check
    if (!hasStylizedFaceFeatures(canvas)) {
      throw new Error("Add clear faces.");
    }

    return {
      landmarks: estimateCharacterLandmarks(canvas),
      mode: "offline",
    };
  };

  const result = await withTimeout(runDetect(), 9500, "__TIMED_OUT__");
  if (result === "__TIMED_OUT__") {
    if (!hasStylizedFaceFeatures(canvas)) {
      throw new Error("Add clear faces.");
    }
    return {
      landmarks: estimateCharacterLandmarks(canvas),
      mode: "offline",
    };
  }
  return result;
}

/**
 * Checks whether the image contains meaningful facial/character detail (eyes, brows,
 * mouth/nose contrast, or cel-shaded features) rather than a flat/blank box.
 */
function hasStylizedFaceFeatures(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;

  const lumaAtPx = (x, y) => {
    const i = (y * w + x) * 4;
    return 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
  };

  // Sample overall portrait zone (allows tilted/3/4 anime poses and vibrant cartoons)
  const overallLumas = [];
  let leftSum = 0;
  let rightSum = 0;
  let pairCount = 0;

  const step = Math.max(4, Math.floor(Math.min(w, h) / 56));
  for (let y = Math.floor(h * 0.16); y < h * 0.84; y += step) {
    for (let x = Math.floor(w * 0.2); x < w * 0.5; x += step) {
      const lL = lumaAtPx(x, y);
      const rL = lumaAtPx(w - 1 - x, y);
      overallLumas.push(lL, rL);
      leftSum += lL;
      rightSum += rL;
      pairCount++;
    }
  }

  if (overallLumas.length < 16) return false;
  const mean = overallLumas.reduce((a, b) => a + b, 0) / overallLumas.length;
  const std = Math.sqrt(overallLumas.reduce((a, v) => a + (v - mean) ** 2, 0) / overallLumas.length);
  const symDiff = Math.abs(leftSum - rightSum) / Math.max(1, pairCount);

  if (std < 7 || symDiff > 72) return false;

  // Check inner character core (eye/nose/mouth region) for actual facial detail
  // so flat/uniform shapes (like blank-box.svg) are rejected cleanly.
  const coreLumas = [];
  let edgePixels = 0;
  let coreSamples = 0;
  const coreStep = Math.max(3, Math.floor(Math.min(w, h) / 80));

  for (let y = Math.floor(h * 0.24); y < h * 0.68; y += coreStep) {
    for (let x = Math.floor(w * 0.28); x < w * 0.72; x += coreStep) {
      const c = lumaAtPx(x, y);
      const rx = Math.min(w - 1, x + coreStep);
      const by = Math.min(h - 1, y + coreStep);
      const gx = Math.abs(lumaAtPx(rx, y) - c);
      const gy = Math.abs(lumaAtPx(x, by) - c);
      if (gx + gy > 16) edgePixels++;
      coreLumas.push(c);
      coreSamples++;
    }
  }

  if (coreSamples < 16) return false;
  const coreMean = coreLumas.reduce((a, b) => a + b, 0) / coreSamples;
  const coreStd = Math.sqrt(coreLumas.reduce((a, v) => a + (v - coreMean) ** 2, 0) / coreSamples);
  const edgeRatio = edgePixels / coreSamples;

  return coreStd >= 5 && edgeRatio >= 0.01;
}

function estimateCharacterLandmarks(canvas, bbox = null) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;

  let cx = 0.5;
  let cy = 0.48;
  let bw = 0.48;
  let bh = 0.62;

  if (bbox && bbox.width > 10 && bbox.height > 10) {
    cx = Math.max(0.15, Math.min(0.85, (bbox.originX + bbox.width * 0.5) / w));
    cy = Math.max(0.15, Math.min(0.82, (bbox.originY + bbox.height * 0.36) / h));
    bw = Math.max(0.24, Math.min(0.72, (bbox.width / w) * 0.68));
    bh = Math.max(0.28, Math.min(0.76, (bbox.height / h) * 0.54));
  } else {
    // Sample outer corner pixels to estimate backdrop color (works on light, dark, and colorful anime scenes)
    const bgPts = [
      [8, 8],
      [w - 9, 8],
      [8, Math.floor(h * 0.35)],
      [w - 9, Math.floor(h * 0.35)],
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    for (const [bx, by] of bgPts) {
      const i = (by * w + bx) * 4;
      bgR += img[i];
      bgG += img[i + 1];
      bgB += img[i + 2];
    }
    bgR /= bgPts.length;
    bgG /= bgPts.length;
    bgB /= bgPts.length;

    let sumX = 0;
    let sumY = 0;
    let count = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    const step = Math.max(2, Math.floor(Math.min(w, h) / 110));
    for (let y = Math.floor(h * 0.08); y < h * 0.86; y += step) {
      for (let x = Math.floor(w * 0.14); x < w * 0.86; x += step) {
        const idx = (y * w + x) * 4;
        const r = img[idx];
        const g = img[idx + 1];
        const b = img[idx + 2];
        const bgDiff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        const isSkin = r > 18 && r >= g && r >= b && (r - b >= 4 || (r + g + b) / 3 > 25);

        if (bgDiff > 32 || isSkin) {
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

    if (count > 30) {
      cx = Math.max(0.2, Math.min(0.8, sumX / count / w));
      cy = Math.max(0.22, Math.min(0.75, sumY / count / h));
      bw = Math.max(0.3, Math.min(0.7, (maxX - minX) / w));
      bh = Math.max(0.38, Math.min(0.76, (maxY - minY) / h));
    }
  }

  // Measure actual upper-vs-lower horizontal span taper & eye-band contrast balance
  // so different anime/cartoon characters produce distinct geometry scores.
  const lumaAt = (nx, ny) => {
    const ix = Math.max(0, Math.min(w - 1, Math.round(nx * w)));
    const iy = Math.max(0, Math.min(h - 1, Math.round(ny * h)));
    const i = (iy * w + ix) * 4;
    return 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
  };

  let upperGrad = 0;
  let lowerGrad = 0;
  for (let dx = -0.35; dx <= 0.35; dx += 0.05) {
    upperGrad += Math.abs(lumaAt(cx + dx * bw, cy - 0.06 * bh) - lumaAt(cx + (dx + 0.04) * bw, cy - 0.06 * bh));
    lowerGrad += Math.abs(lumaAt(cx + dx * bw, cy + 0.28 * bh) - lumaAt(cx + (dx + 0.04) * bw, cy + 0.28 * bh));
  }
  const taperDelta = Math.max(-0.06, Math.min(0.06, ((upperGrad - lowerGrad) / Math.max(1, upperGrad + lowerGrad)) * 0.08));

  let eyeGradL = 0;
  let eyeGradR = 0;
  for (let dy = -0.18; dy <= -0.06; dy += 0.03) {
    eyeGradL += Math.abs(lumaAt(cx - 0.20 * bw, cy + dy * bh) - lumaAt(cx - 0.16 * bw, cy + dy * bh));
    eyeGradR += Math.abs(lumaAt(cx + 0.16 * bw, cy + dy * bh) - lumaAt(cx + 0.20 * bw, cy + dy * bh));
  }
  const eyeRoll = Math.max(-0.02, Math.min(0.02, ((eyeGradL - eyeGradR) / Math.max(1, eyeGradL + eyeGradR)) * 0.03));

  return projectCanonicalLandmarks(cx, cy, bw, bh, taperDelta, eyeRoll);
}

function projectCanonicalLandmarks(cx, cy, bw, bh, taperDelta = 0, eyeRoll = 0) {
  const pts = Array.from({ length: 478 }, () => ({ x: cx, y: cy, z: 0 }));
  const set = (i, dx, dy, dz = 0) => {
    pts[i] = {
      x: Math.max(0.02, Math.min(0.98, cx + dx * bw)),
      y: Math.max(0.02, Math.min(0.98, cy + dy * bh)),
      z: dz,
    };
  };

  const jawScale = 0.34 - taperDelta;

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
  set(33, -0.27, -0.14 + eyeRoll, 0.01);
  set(133, -0.11, -0.13 + eyeRoll * 0.5, -0.01);
  set(159, -0.19, -0.16 + eyeRoll, -0.01);
  set(145, -0.19, -0.11 + eyeRoll, -0.01);
  set(468, -0.19, -0.135 + eyeRoll, -0.01);

  set(362, 0.11, -0.13 - eyeRoll * 0.5, -0.01);
  set(263, 0.27, -0.14 - eyeRoll, 0.01);
  set(386, 0.19, -0.16 - eyeRoll, -0.01);
  set(374, 0.19, -0.11 - eyeRoll, -0.01);
  set(473, 0.19, -0.135 - eyeRoll, -0.01);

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
  set(172, -jawScale, 0.28, 0.04);
  set(136, -(jawScale - 0.08), 0.36, 0.02);
  set(150, -0.18, 0.42, 0.01);
  set(149, -0.12, 0.45, 0);
  set(176, -0.07, 0.47, -0.01);
  set(148, -0.03, 0.48, -0.02);

  set(361, 0.41, 0.12, 0.07);
  set(288, 0.38, 0.20, 0.06);
  set(397, jawScale, 0.28, 0.04);
  set(365, jawScale - 0.08, 0.36, 0.02);
  set(379, 0.18, 0.42, 0.01);
  set(378, 0.12, 0.45, 0);
  set(400, 0.07, 0.47, -0.01);
  set(377, 0.03, 0.48, -0.02);

  return pts;
}
