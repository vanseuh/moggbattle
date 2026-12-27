/**
 * Facial geometry & pixel analyzer computing 5 core metrics (0-100 scale, pure integers):
 * 1. sharpness  - Face Sharpness (contour edge contrast & cheek/jaw definition)
 * 2. jawline    - Jawline (gonial taper, jaw-to-cheekbone ratio, lower-contour crispness)
 * 3. health     - Health & Skin (skin tone evenness, luminance balance, under-eye freshness)
 * 4. symmetry   - Symmetry (bilateral 3D landmark alignment across midline)
 * 5. eyeHarmony - Eye Area & Harmony (canthal tilt, brow spacing, facial thirds ratio)
 */

export const METRIC_META = [
  {
    key: "sharpness",
    label: "Face Sharpness",
    desc: "Cheekbone & jaw contour edge definition + clarity",
  },
  {
    key: "jawline",
    label: "Jawline",
    desc: "Gonial angle taper, chin balance & lower-third structure",
  },
  {
    key: "health",
    label: "Health & Skin",
    desc: "Skin tone uniformity, brightness balance & natural glow",
  },
  {
    key: "symmetry",
    label: "Symmetry",
    desc: "Left-right 3D alignment across eyes, cheeks, mouth & jaw",
  },
  {
    key: "eyeHarmony",
    label: "Eye Area & Harmony",
    desc: "Canthal tilt, brow framing & facial thirds proportion",
  },
];

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function getNormCanvasData(sourceCanvas, landmarks) {
  const xs = landmarks.map((p) => p.x);
  const ys = landmarks.map((p) => p.y);
  const minX = clamp(Math.min(...xs) - 0.05, 0, 1);
  const maxX = clamp(Math.max(...xs) + 0.05, 0, 1);
  const minY = clamp(Math.min(...ys) - 0.06, 0, 1);
  const maxY = clamp(Math.max(...ys) + 0.05, 0, 1);

  const sx = Math.floor(minX * sourceCanvas.width);
  const sy = Math.floor(minY * sourceCanvas.height);
  const sw = Math.max(32, Math.floor((maxX - minX) * sourceCanvas.width));
  const sh = Math.max(32, Math.floor((maxY - minY) * sourceCanvas.height));

  const size = 256;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const ctx = off.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;

  // Map normalized [0..1] landmarks into [0..256] crop coordinates
  const mapPt = (p) => ({
    x: clamp(((p.x - minX) / Math.max(0.01, maxX - minX)) * size, 2, size - 3),
    y: clamp(((p.y - minY) / Math.max(0.01, maxY - minY)) * size, 2, size - 3),
  });

  return { size, pixels, mapPt };
}

function lumaAt(pixels, size, x, y) {
  const ix = clamp(Math.round(x), 0, size - 1);
  const iy = clamp(Math.round(y), 0, size - 1);
  const i = (iy * size + ix) * 4;
  return 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
}

function sampleGradientAlongPoints(pixels, size, points, radius = 4) {
  let totalGrad = 0;
  let samples = 0;

  for (const pt of points) {
    for (let dy = -radius; dy <= radius; dy += 2) {
      for (let dx = -radius; dx <= radius; dx += 2) {
        const px = pt.x + dx;
        const py = pt.y + dy;
        const gx = lumaAt(pixels, size, px + 1, py) - lumaAt(pixels, size, px - 1, py);
        const gy = lumaAt(pixels, size, px, py + 1) - lumaAt(pixels, size, px, py - 1);
        totalGrad += Math.hypot(gx, gy);
        samples++;
      }
    }
  }
  return samples > 0 ? totalGrad / samples : 0;
}

function samplePatchStats(pixels, size, centerPt, halfBox = 12) {
  const lumas = [];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;

  for (let dy = -halfBox; dy <= halfBox; dy += 2) {
    for (let dx = -halfBox; dx <= halfBox; dx += 2) {
      const ix = clamp(Math.round(centerPt.x + dx), 0, size - 1);
      const iy = clamp(Math.round(centerPt.y + dy), 0, size - 1);
      const idx = (iy * size + ix) * 4;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      lumas.push(0.299 * r + 0.587 * g + 0.114 * b);
      rSum += r;
      gSum += g;
      bSum += b;
    }
  }

  const n = Math.max(1, lumas.length);
  const mean = lumas.reduce((a, b) => a + b, 0) / n;
  const variance = lumas.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const std = Math.sqrt(variance);

  return {
    mean,
    std,
    r: rSum / n,
    g: gSum / n,
    b: bSum / n,
  };
}

function angleDeg(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const mag = Math.max(1e-6, Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
  return (Math.acos(clamp(dot / mag, -1, 1)) * 180) / Math.PI;
}

export function getTierLabel(score) {
  if (score >= 90) return "Giga-Mog";
  if (score >= 82) return "Aura Tier";
  if (score >= 74) return "Sharp";
  if (score >= 65) return "Solid";
  return "Rising";
}

export function analyzeFace(canvas, landmarks, mode = "mediapipe") {
  const { size, pixels, mapPt } = getNormCanvasData(canvas, landmarks);

  // 1. FACE SHARPNESS
  const contourIds = [234, 132, 58, 172, 136, 150, 152, 379, 365, 397, 288, 361, 454, 50, 280];
  const contourPts = contourIds.map((i) => mapPt(landmarks[i]));
  const contourGrad = sampleGradientAlongPoints(pixels, size, contourPts, 5);

  // Cheek hollow / inner structure gradient (high-def facial planes)
  const planeIds = [116, 50, 205, 345, 280, 425, 168, 6];
  const planeGrad = sampleGradientAlongPoints(pixels, size, planeIds.map((i) => mapPt(landmarks[i])), 4);

  const sharpnessRaw = contourGrad * 0.7 + planeGrad * 0.45;
  const sharpness = Math.round(clamp(54 + sharpnessRaw * 1.15, 48, 97));

  // 2. JAWLINE
  const cheekWidth = Math.max(0.01, dist2D(landmarks[234], landmarks[454]));
  const jawWidth = dist2D(landmarks[172], landmarks[397]);
  const taperRatio = jawWidth / cheekWidth; // Balanced athletic/sharp ~0.77 - 0.85
  const taperPenalty = Math.abs(taperRatio - 0.80) * 95;

  const leftGonial = angleDeg(landmarks[132], landmarks[172], landmarks[152]);
  const rightGonial = angleDeg(landmarks[361], landmarks[397], landmarks[152]);
  const avgGonial = (leftGonial + rightGonial) / 2; // Ideal crisp angle ~122-136 deg
  const gonialPenalty = Math.abs(avgGonial - 129) * 0.65;

  const jawContourGrad = sampleGradientAlongPoints(
    pixels,
    size,
    [172, 136, 150, 152, 379, 365, 397].map((i) => mapPt(landmarks[i])),
    5
  );
  const jawEdgeBonus = clamp(jawContourGrad * 0.55, 0, 16);
  const jawline = Math.round(clamp(84 - taperPenalty - gonialPenalty + jawEdgeBonus, 48, 97));

  // 3. HEALTH & SKIN (no penalty for dark skin tones or low-light photos)
  const leftCheek = samplePatchStats(pixels, size, mapPt(landmarks[101]), 13);
  const rightCheek = samplePatchStats(pixels, size, mapPt(landmarks[330]), 13);
  const forehead = samplePatchStats(pixels, size, mapPt(landmarks[151]), 13);
  const underEyeL = samplePatchStats(pixels, size, mapPt(landmarks[118]), 8);
  const underEyeR = samplePatchStats(pixels, size, mapPt(landmarks[347]), 8);

  const avgStd = (leftCheek.std + rightCheek.std + forehead.std) / 3;
  const toneSpread =
    Math.abs(leftCheek.mean - rightCheek.mean) * 0.5 +
    Math.abs((leftCheek.mean + rightCheek.mean) / 2 - forehead.mean) * 0.4;
  const avgLuma = (leftCheek.mean + rightCheek.mean + forehead.mean) / 3;
  const exposurePenalty = avgLuma > 240 ? (avgLuma - 240) * 0.3 : 0;

  const underEyeAvg = (underEyeL.mean + underEyeR.mean) / 2;
  const cheekAvg = (leftCheek.mean + rightCheek.mean) / 2;
  const underEyeDrop = Math.max(0, cheekAvg - underEyeAvg - 18) * 0.35;

  const warmth = ((leftCheek.r + rightCheek.r) / 2) - ((leftCheek.b + rightCheek.b) / 2);
  const vibrancyBonus = warmth > 6 && warmth < 75 ? 5 : 2;

  const health = Math.round(
    clamp(93 - avgStd * 0.9 - toneSpread * 0.45 - exposurePenalty - underEyeDrop + vibrancyBonus, 48, 97)
  );

  // 4. SYMMETRY
  // Line through forehead (10) -> chin (152) corrected for head roll
  const top = landmarks[10];
  const chin = landmarks[152];
  const axisDx = chin.x - top.x;
  const axisDy = chin.y - top.y;
  const axisLen = Math.max(0.01, Math.hypot(axisDx, axisDy));
  const ux = axisDx / axisLen;
  const uy = axisDy / axisLen;

  // Signed perpendicular distance from midline
  const signedDist = (p) => (p.x - top.x) * -uy + (p.y - top.y) * ux;

  const pairs = [
    [33, 263],
    [133, 362],
    [105, 334],
    [234, 454],
    [50, 280],
    [49, 279],
    [61, 291],
    [172, 397],
  ];

  let symErr = 0;
  for (const [li, ri] of pairs) {
    const dl = Math.abs(signedDist(landmarks[li]));
    const dr = Math.abs(signedDist(landmarks[ri]));
    const hDiff = Math.abs(
      (landmarks[li].y - landmarks[ri].y) * uy + (landmarks[li].x - landmarks[ri].x) * ux
    );
    symErr += Math.abs(dl - dr) / cheekWidth + (hDiff / axisLen) * 0.65;
  }
  const avgSymErr = symErr / pairs.length;
  const yawZ = Math.abs((landmarks[234].z ?? 0) - (landmarks[454].z ?? 0));
  const yawCompensation = Math.min(0.035, yawZ * 0.35);
  const effectiveSymErr = Math.max(0, avgSymErr - yawCompensation);
  const symmetry = Math.round(clamp(96 - effectiveSymErr * 280, 50, 98));

  // 5. EYE AREA & HARMONY
  const leftEyeTilt =
    (Math.atan2(landmarks[133].y - landmarks[33].y, landmarks[133].x - landmarks[33].x) * 180) / Math.PI;
  const rightEyeTilt =
    (Math.atan2(landmarks[362].y - landmarks[263].y, landmarks[263].x - landmarks[362].x) * 180) / Math.PI;
  const avgCanthalTilt = (leftEyeTilt + rightEyeTilt) / 2; // Positive tilt (>0) means outer corner is higher
  const tiltScore = clamp(82 + avgCanthalTilt * 1.9, 64, 96);

  const midThird = dist2D(landmarks[168], landmarks[2]);
  const lowerThird = dist2D(landmarks[2], landmarks[152]);
  const thirdRatio = midThird / Math.max(0.01, lowerThird);
  const thirdsPenalty = Math.abs(thirdRatio - 0.94) * 38;

  const browSpaceL = dist2D(landmarks[105], landmarks[159]) / axisLen;
  const browSpaceR = dist2D(landmarks[334], landmarks[386]) / axisLen;
  const avgBrowSpace = (browSpaceL + browSpaceR) / 2;
  const browBonus = avgBrowSpace >= 0.05 && avgBrowSpace <= 0.115 ? 4 : 0;

  const eyeHarmony = Math.round(clamp(tiltScore - thirdsPenalty + browBonus, 50, 97));

  // OVERALL MOG SCORE (pure integer, never /100)
  const overall = Math.round(
    clamp(
      jawline * 0.24 +
        sharpness * 0.22 +
        symmetry * 0.20 +
        eyeHarmony * 0.18 +
        health * 0.16,
      48,
      97
    )
  );

  // PSL RATING (1.0 - 8.0 scale)
  const psl = Number(clamp(2.4 + ((overall - 48) / 49) * 5.4, 1.0, 8.0).toFixed(1));

  // Actionable, constructive glow-up & photo tips
  const tips = [];
  if (Math.abs(leftCheek.mean - rightCheek.mean) > 16) {
    tips.push("Uneven side lighting detected — face a soft front light to bring out symmetrical jaw shadow.");
  }
  if (avgLuma < 80) {
    tips.push("Photo is slightly dark — brighter natural daylight will raise Face Sharpness and Skin scores.");
  }
  if (yawZ > 0.08) {
    tips.push("Slight head turn detected — square your shoulders and look straight into the lens for true symmetry.");
  }
  if (sharpness < 74) {
    tips.push("Step back 2 feet from the camera to cut wide-angle distortion and boost contour sharpness.");
  }
  if (jawline < 76) {
    tips.push("Angle the camera slightly above eye level and keep relaxed neck posture for cleaner jawline definition.");
  }
  if (health < 76) {
    tips.push("Even, diffused window light + hydration/rested under-eyes will boost your Health & Skin score.");
  }
  if (tips.length === 0) {
    tips.push("Strong front lighting and clean camera distance — your geometry and contours are reading sharply.");
  }
  if (mode === "offline") {
    tips.push("Running in Offline Pixel Mode (MediaPipe CDN blocked/offline) — connect online for 478-point 3D mesh.");
  }

  return {
    overall,
    psl,
    tier: getTierLabel(overall),
    metrics: {
      sharpness,
      jawline,
      health,
      symmetry,
      eyeHarmony,
    },
    meta: {
      canthalTiltDeg: Number(avgCanthalTilt.toFixed(1)),
      taperRatio: Number(taperRatio.toFixed(2)),
      avgGonialDeg: Number(avgGonial.toFixed(0)),
      thirdRatio: Number(thirdRatio.toFixed(2)),
      toneSpread: Number(toneSpread.toFixed(1)),
      contourGrad: Number(contourGrad.toFixed(1)),
      mode,
    },
    tips: tips.slice(0, 3),
  };
}
