/**
 * Renders the source portrait plus optional 478-point blueprint geometry overlay onto a canvas.
 */

export function drawPortraitCanvas(canvas, sourceImage, landmarks, showMesh, side) {
  const ctx = canvas.getContext("2d");
  const targetW = 720;
  const targetH = 756;
  canvas.width = targetW;
  canvas.height = targetH;

  // Cover-crop source image cleanly
  const srcW = Math.max(1, sourceImage.naturalWidth || sourceImage.videoWidth || sourceImage.width || 1);
  const srcH = Math.max(1, sourceImage.naturalHeight || sourceImage.videoHeight || sourceImage.height || 1);
  const srcAspect = srcW / srcH;
  const dstAspect = targetW / targetH;

  let drawW = targetW;
  let drawH = targetH;
  let offsetX = 0;
  let offsetY = 0;

  if (srcAspect > dstAspect) {
    drawH = targetH;
    drawW = targetH * srcAspect;
    offsetX = (targetW - drawW) / 2;
  } else {
    drawW = targetW;
    drawH = targetW / srcAspect;
    offsetY = (targetH - drawH) / 2;
  }

  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(sourceImage, offsetX, offsetY, drawW, drawH);

  if (!landmarks || !showMesh) return;

  const accent = side === "left" ? "#ff3b5c" : "#38bdf8";
  const px = (p) => p.x * targetW;
  const py = (p) => p.y * targetH;

  ctx.save();

  // Midline axis
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(px(landmarks[10]), py(landmarks[10]) - 24);
  ctx.lineTo(px(landmarks[152]), py(landmarks[152]) + 18);
  ctx.stroke();

  // Inter-cheekbone & eye alignment lines
  ctx.beginPath();
  ctx.moveTo(px(landmarks[234]), py(landmarks[234]));
  ctx.lineTo(px(landmarks[454]), py(landmarks[454]));
  ctx.moveTo(px(landmarks[33]), py(landmarks[33]));
  ctx.lineTo(px(landmarks[263]), py(landmarks[263]));
  ctx.stroke();

  // Jawline contour polyline
  ctx.setLineDash([]);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 10;
  const jawIds = [234, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 454];
  ctx.beginPath();
  jawIds.forEach((id, idx) => {
    const pt = landmarks[id];
    if (idx === 0) ctx.moveTo(px(pt), py(pt));
    else ctx.lineTo(px(pt), py(pt));
  });
  ctx.stroke();

  // Canthal tilt vectors
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px(landmarks[33]), py(landmarks[33]));
  ctx.lineTo(px(landmarks[133]), py(landmarks[133]));
  ctx.moveTo(px(landmarks[362]), py(landmarks[362]));
  ctx.lineTo(px(landmarks[263]), py(landmarks[263]));
  ctx.stroke();

  // Key landmark nodes
  ctx.shadowBlur = 0;
  const keyNodes = [10, 168, 1, 2, 152, 33, 133, 362, 263, 105, 334, 234, 454, 172, 397, 61, 291];
  for (const id of keyNodes) {
    const pt = landmarks[id];
    ctx.fillStyle = "#08090d";
    ctx.beginPath();
    ctx.arc(px(pt), py(pt), 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(px(pt), py(pt), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
