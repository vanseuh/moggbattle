import { METRIC_META } from "./analyzer.js";

const TRAIT_STYLE = {
  sharpness: { symbol: "✦", color: "#fb7185", color2: "#e11d48", bg: "rgba(244, 63, 94, 0.2)" },
  jawline: { symbol: "⚡", color: "#fbbf24", color2: "#d97706", bg: "rgba(245, 158, 11, 0.2)" },
  health: { symbol: "♥", color: "#34d399", color2: "#059669", bg: "rgba(16, 185, 129, 0.2)" },
  symmetry: { symbol: "✿", color: "#a5b4fc", color2: "#6366f1", bg: "rgba(129, 140, 248, 0.22)" },
  eyeHarmony: { symbol: "◎", color: "#7dd3fc", color2: "#0284c7", bg: "rgba(56, 189, 248, 0.22)" },
};

const RARITY_CLASSES = ["rarity-secret", "rarity-ultra", "rarity-holo", "rarity-rare"];

/**
 * Shared dragon engraving vector paths (viewBox 0 0 360 500) used by both
 * the DOM watermark SVG and the offscreen Canvas PNG renderer.
 */
const DRAGON_FILL_PATHS = [
  // Sweeping left dragon wing across lower-mid card (visible behind translucent stat bars)
  "M172 344 C140 302 90 264 16 250 C48 274 62 296 36 314 C72 314 96 328 76 350 C108 340 132 348 122 372 C146 360 162 362 174 378 Z",
  // Sweeping right dragon wing
  "M188 344 C220 302 270 264 344 250 C312 274 298 296 324 314 C288 314 264 328 284 350 C252 340 228 348 238 372 C214 360 198 362 186 378 Z",
  // Horned dragon head, arched neck, torso & coiled tail across stat area
  "M180 246 C196 234 218 234 226 246 C208 248 200 256 210 266 C226 266 234 276 220 288 C202 290 190 296 192 312 C194 330 210 348 204 378 C196 410 156 426 154 452 C152 472 184 484 218 486 C192 496 144 486 134 458 C124 430 164 404 168 374 C172 348 154 326 156 296 C158 272 166 256 180 246 Z",
];

const DRAGON_STROKE_PATHS = [
  // Wing bone ribs
  "M166 340 C124 306 82 280 34 260",
  "M162 350 C128 332 94 320 52 310",
  "M194 340 C236 306 278 280 326 260",
  "M198 350 C232 332 266 320 308 310",
  // Subtle top corner scale/cloud filigree around header
  "M14 44 C36 24 64 20 88 32",
  "M346 44 C324 24 296 20 272 32",
  // Dorsal spine crest & lower tail curls
  "M180 272 C174 302 190 336 184 372 C178 408 144 430 148 456",
  "M42 406 C76 392 108 404 122 432",
  "M318 406 C284 392 252 404 238 432",
];

export function getRarityMeta(tier, overall) {
  if (overall >= 90 || tier === "Giga-Mog") {
    return {
      className: "rarity-secret",
      badge: "★★★ SECRET",
      stage: "VMAX",
      frameStops: ["#e5c158", "#fb7185", "#a5b4fc", "#38bdf8", "#e5c158"],
      accent: "#fde047",
    };
  }
  if (overall >= 82 || tier === "Aura Tier") {
    return {
      className: "rarity-ultra",
      badge: "★★ ULTRA",
      stage: "GX · ULTRA",
      frameStops: ["#a5b4fc", "#38bdf8", "#818cf8", "#e2b866"],
      accent: "#fde047",
    };
  }
  if (overall >= 74 || tier === "Sharp") {
    return {
      className: "rarity-holo",
      badge: "★ HOLO",
      stage: "EX · HOLO",
      frameStops: ["#94a3b8", "#818cf8", "#7dd3fc", "#cbd5e1"],
      accent: "#7dd3fc",
    };
  }
  return {
    className: "rarity-rare",
    badge: "★ RARE",
    stage: "STAGE 1",
    frameStops: ["#64748b", "#818cf8", "#94a3b8", "#475569"],
    accent: "#cbd5e1",
  };
}

function populateDragonEngravingSVG(svgEl, isLeft) {
  if (!svgEl || svgEl.dataset.built === "1") return;
  svgEl.dataset.built = "1";
  const ns = "http://www.w3.org/2000/svg";
  const gradId = isLeft ? "dragonFadeL" : "dragonFadeR";

  const defs = document.createElementNS(ns, "defs");
  const grad = document.createElementNS(ns, "linearGradient");
  grad.setAttribute("id", gradId);
  grad.setAttribute("x1", "0");
  grad.setAttribute("y1", "0");
  grad.setAttribute("x2", "0");
  grad.setAttribute("y2", "1");

  const stops = isLeft
    ? [
        ["0%", "#fda4af", "0.75"],
        ["45%", "#fda4af", "0.95"],
        ["75%", "#e2b866", "0.5"],
        ["100%", "#fb7185", "0.06"],
      ]
    : [
        ["0%", "#7dd3fc", "0.75"],
        ["45%", "#7dd3fc", "0.95"],
        ["75%", "#a5b4fc", "0.5"],
        ["100%", "#38bdf8", "0.06"],
      ];

  for (const [offset, color, opacity] of stops) {
    const s = document.createElementNS(ns, "stop");
    s.setAttribute("offset", offset);
    s.setAttribute("stop-color", color);
    s.setAttribute("stop-opacity", opacity);
    grad.appendChild(s);
  }
  defs.appendChild(grad);
  svgEl.appendChild(defs);

  for (const d of DRAGON_FILL_PATHS) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", `url(#${gradId})`);
    p.setAttribute("fill-opacity", "0.35");
    p.setAttribute("stroke", `url(#${gradId})`);
    p.setAttribute("stroke-width", "1.6");
    svgEl.appendChild(p);
  }

  for (const d of DRAGON_STROKE_PATHS) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", `url(#${gradId})`);
    p.setAttribute("stroke-width", "2");
    p.setAttribute("stroke-linecap", "round");
    svgEl.appendChild(p);
  }
}

function drawDragonEngravingCanvas(ctx, pad, cardW, cardH, isLeft) {
  ctx.save();
  const scaleX = (cardW - pad * 2) / 360;
  const scaleY = (cardH - pad * 2) / 500;
  ctx.translate(pad, pad);
  ctx.scale(scaleX, scaleY);

  const grad = ctx.createLinearGradient(0, 230, 0, 490);
  if (isLeft) {
    grad.addColorStop(0, "rgba(253, 164, 175, 0.22)");
    grad.addColorStop(0.5, "rgba(226, 184, 102, 0.14)");
    grad.addColorStop(1, "rgba(251, 113, 133, 0.02)");
  } else {
    grad.addColorStop(0, "rgba(125, 211, 252, 0.22)");
    grad.addColorStop(0.5, "rgba(165, 180, 252, 0.14)");
    grad.addColorStop(1, "rgba(56, 189, 248, 0.02)");
  }

  for (const d of DRAGON_FILL_PATHS) {
    const p = new Path2D(d);
    ctx.fillStyle = grad;
    ctx.fill(p);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.stroke(p);
  }

  ctx.lineCap = "round";
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.9;
  for (const d of DRAGON_STROKE_PATHS) {
    ctx.stroke(new Path2D(d));
  }
  ctx.restore();
}

function drawCoverImage(ctx, source, x, y, w, h) {
  if (!source) return;
  const sw = source.width || source.naturalWidth || 1;
  const sh = source.height || source.naturalHeight || 1;
  const srcRatio = sw / sh;
  const dstRatio = w / h;

  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (srcRatio > dstRatio) {
    sWidth = sh * dstRatio;
    sx = (sw - sWidth) / 2;
  } else {
    sHeight = sw / dstRatio;
    sy = (sh - sHeight) * 0.28;
  }

  ctx.drawImage(source, sx, sy, sWidth, sHeight, x, y, w, h);
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function getCardViewData(side, sides, h2h, customName) {
  const cap = side === "left" ? "Left" : "Right";
  const result = sides[side].result;
  const cleanCanvas = sides[side].cleanCanvas;
  const isLeft = side === "left";
  const hp = isLeft ? h2h.leftOverall : h2h.rightOverall;
  const wins = isLeft ? h2h.leftWins : h2h.rightWins;
  const fallbackName = isLeft ? "YOU" : "RIVAL";
  const displayName = (customName || fallbackName).trim().slice(0, 16) || fallbackName;
  const rarity = getRarityMeta(result.tier, result.overall);

  const traits = METRIC_META.map((m) => {
    const t = h2h.traits[m.key];
    const score = isLeft ? t.left : t.right;
    const oppScore = isLeft ? t.right : t.left;
    return {
      key: m.key,
      label: m.label,
      score,
      won: score > oppScore,
      style: TRAIT_STYLE[m.key] || { symbol: "●", color: "#38bdf8", color2: "#818cf8", bg: "rgba(56,189,248,0.22)" },
    };
  });

  return {
    cap,
    side,
    isLeft,
    displayName,
    hp,
    psl: result.psl.toFixed(1),
    wins,
    rarity,
    cleanCanvas,
    traits,
  };
}

export function renderPokemonCardDOM(side, sides, h2h, customName) {
  const data = getCardViewData(side, sides, h2h, customName);
  const { cap } = data;

  const cardEl = document.getElementById(`pokeCard${cap}`);
  if (!cardEl) return;

  cardEl.classList.remove(...RARITY_CLASSES);
  cardEl.classList.add(data.rarity.className);

  populateDragonEngravingSVG(document.getElementById(`pokeEngrave${cap}`), data.isLeft);

  document.getElementById(`pokeStage${cap}`).textContent = data.rarity.stage;
  document.getElementById(`pokeDisplayName${cap}`).textContent = data.displayName;
  document.getElementById(`pokeHp${cap}`).textContent = String(data.hp);
  document.getElementById(`pokeCaption${cap}`).textContent =
    `PSL ${data.psl} · ${data.wins} ${data.wins === 1 ? "trait" : "traits"} won`;
  document.getElementById(`pokeFooterPsl${cap}`).textContent = data.psl;
  document.getElementById(`pokeFooterWins${cap}`).textContent = `${data.wins}/5`;
  document.getElementById(`pokeRarity${cap}`).textContent = data.rarity.badge;

  const artCanvas = document.getElementById(`pokeArt${cap}`);
  if (artCanvas && data.cleanCanvas) {
    artCanvas.width = 520;
    artCanvas.height = 350;
    const ctx = artCanvas.getContext("2d");
    ctx.clearRect(0, 0, artCanvas.width, artCanvas.height);
    drawCoverImage(ctx, data.cleanCanvas, 0, 0, artCanvas.width, artCanvas.height);
  }

  const movesEl = document.getElementById(`pokeMoves${cap}`);
  if (movesEl) {
    movesEl.innerHTML = data.traits
      .map(
        (tr) => `
      <div class="poke-move-row${tr.won ? " is-lead" : ""}">
        <span class="poke-energy" style="color:${tr.style.color};background:${tr.style.bg};border-color:${tr.style.color}55" aria-hidden="true">${tr.style.symbol}</span>
        <div class="poke-move-body">
          <div class="poke-move-top">
            <span class="poke-move-name">${tr.label}</span>
            <span class="poke-move-dmg">${tr.score}</span>
          </div>
          <div class="poke-move-bar-track" aria-hidden="true">
            <div class="poke-move-bar-fill" style="width:${tr.score}%;background:linear-gradient(90deg,${tr.style.color},${tr.style.color2})"></div>
          </div>
        </div>
      </div>`
      )
      .join("");
  }
}

export function renderPokemonCardToPng(side, sides, h2h, customName) {
  const data = getCardViewData(side, sides, h2h, customName);
  const W = 750;
  const H = 1050;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Refined Metallic Outer Border
  drawRoundedRectPath(ctx, 0, 0, W, H, 42);
  const borderGrad = ctx.createLinearGradient(0, 0, W, H);
  const stops = data.rarity.frameStops;
  stops.forEach((col, i) => {
    borderGrad.addColorStop(i / Math.max(1, stops.length - 1), col);
  });
  ctx.fillStyle = borderGrad;
  ctx.fill();

  // Subtle foil sweep across border
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, W, H, 42);
  ctx.clip();
  const foilGrad = ctx.createLinearGradient(0, 0, W, H);
  foilGrad.addColorStop(0.22, "rgba(255,255,255,0)");
  foilGrad.addColorStop(0.46, "rgba(255,255,255,0.2)");
  foilGrad.addColorStop(0.56, "rgba(255,255,255,0.05)");
  foilGrad.addColorStop(0.78, "rgba(255,255,255,0)");
  ctx.fillStyle = foilGrad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 2. Balanced Jewel-Slate Card Face (richly colored, never overpowering)
  const pad = 24;
  drawRoundedRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 28);
  const faceGrad = ctx.createLinearGradient(0, pad, W, H - pad);
  if (data.isLeft) {
    faceGrad.addColorStop(0, "#381427");
    faceGrad.addColorStop(0.45, "#211533");
    faceGrad.addColorStop(1, "#12131d");
  } else {
    faceGrad.addColorStop(0, "#10283d");
    faceGrad.addColorStop(0.45, "#151a36");
    faceGrad.addColorStop(1, "#0f131e");
  }
  ctx.fillStyle = faceGrad;
  ctx.fill();

  ctx.save();
  drawRoundedRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 28);
  ctx.clip();

  const orb1 = ctx.createRadialGradient(140, 170, 10, 140, 170, 340);
  orb1.addColorStop(0, data.isLeft ? "rgba(244, 63, 94, 0.28)" : "rgba(56, 189, 248, 0.28)");
  orb1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb1;
  ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  const orb2 = ctx.createRadialGradient(W - 120, H - 180, 10, W - 120, H - 180, 360);
  orb2.addColorStop(0, data.isLeft ? "rgba(245, 158, 11, 0.16)" : "rgba(99, 102, 241, 0.22)");
  orb2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb2;
  ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  // Fading Dragon Engraving etched onto card face
  drawDragonEngravingCanvas(ctx, pad, W, H, data.isLeft);
  ctx.restore();

  // Inner subtle highlight border
  drawRoundedRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 28);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 3. Header Bar
  const innerX = 52;
  const innerW = W - innerX * 2;
  const headerY = 66;

  ctx.font = '700 17px "JetBrains Mono", monospace';
  const stageText = data.rarity.stage;
  const stageW = ctx.measureText(stageText).width + 26;
  drawRoundedRectPath(ctx, innerX, headerY - 4, stageW, 30, 15);
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = data.rarity.accent;
  ctx.textBaseline = "middle";
  ctx.fillText(stageText, innerX + 13, headerY + 11);

  // Compute right-side HP + orb width first so long trainer names never overlap HP
  const orbR = 20;
  const orbX = innerX + innerW - orbR;
  const orbY = headerY + 11;

  ctx.textAlign = "right";
  ctx.font = '700 38px "Space Grotesk", sans-serif';
  const hpText = String(data.hp);
  const hpWidth = ctx.measureText(hpText).width;
  ctx.font = '700 17px "JetBrains Mono", monospace';
  const hpLabelWidth = ctx.measureText("HP").width;
  const nameX = innerX + stageW + 14;
  const rightBoundary = orbX - orbR - 26 - hpWidth - hpLabelWidth;
  const maxNameW = Math.max(80, rightBoundary - nameX);

  ctx.textAlign = "left";
  ctx.font = '700 38px "Space Grotesk", "Inter", sans-serif';
  ctx.fillStyle = "#ffffff";
  ctx.fillText(data.displayName, nameX, headerY + 12, maxNameW);

  const typeGrad = ctx.createLinearGradient(orbX - orbR, orbY - orbR, orbX + orbR, orbY + orbR);
  if (data.isLeft) {
    typeGrad.addColorStop(0, "#fb7185");
    typeGrad.addColorStop(1, "#e11d48");
  } else {
    typeGrad.addColorStop(0, "#38bdf8");
    typeGrad.addColorStop(1, "#6366f1");
  }
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fillStyle = typeGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '700 20px "Inter", sans-serif';
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(data.isLeft ? "★" : "⚡", orbX, orbY + 1);

  ctx.textAlign = "right";
  ctx.font = '700 38px "Space Grotesk", sans-serif';
  ctx.fillStyle = "#ffffff";
  ctx.fillText(hpText, orbX - orbR - 14, headerY + 12);

  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
  ctx.fillText("HP", orbX - orbR - 20 - hpWidth, headerY + 16);
  ctx.textAlign = "left";

  // 4. Portrait Artwork Frame
  const artX = innerX;
  const artY = 120;
  const artW = innerW;
  const artH = 384;

  drawRoundedRectPath(ctx, artX - 5, artY - 5, artW + 10, artH + 10, 20);
  ctx.fillStyle = borderGrad;
  ctx.fill();

  ctx.save();
  drawRoundedRectPath(ctx, artX, artY, artW, artH, 16);
  ctx.clip();
  ctx.fillStyle = "#0b0e16";
  ctx.fillRect(artX, artY, artW, artH);
  drawCoverImage(ctx, data.cleanCanvas, artX, artY, artW, artH);

  const artVig = ctx.createLinearGradient(0, artY + artH - 74, 0, artY + artH);
  artVig.addColorStop(0, "rgba(10, 12, 20, 0)");
  artVig.addColorStop(1, "rgba(10, 12, 20, 0.86)");
  ctx.fillStyle = artVig;
  ctx.fillRect(artX, artY + artH - 74, artW, 74);
  ctx.restore();

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.fillText(
    `PSL ${data.psl}  ·  ${data.wins} ${data.wins === 1 ? "trait" : "traits"} won`,
    W / 2,
    artY + artH - 22
  );
  ctx.textAlign = "left";

  // 5. 5 Trait Rows
  let rowY = 534;
  const rowH = 74;
  const rowGap = 10;

  for (const tr of data.traits) {
    drawRoundedRectPath(ctx, innerX, rowY, innerW, rowH, 16);
    ctx.fillStyle = tr.won ? "rgba(15, 23, 42, 0.56)" : "rgba(15, 23, 42, 0.42)";
    ctx.fill();
    ctx.strokeStyle = tr.won ? `${tr.style.color}88` : "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const eX = innerX + 30;
    const eY = rowY + rowH / 2;
    ctx.beginPath();
    ctx.arc(eX, eY, 17, 0, Math.PI * 2);
    ctx.fillStyle = tr.style.bg;
    ctx.fill();
    ctx.strokeStyle = tr.style.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = '700 18px "Inter", sans-serif';
    ctx.fillStyle = tr.style.color;
    ctx.textAlign = "center";
    ctx.fillText(tr.style.symbol, eX, eY + 1);
    ctx.textAlign = "left";

    ctx.font = '700 22px "Space Grotesk", sans-serif';
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(tr.label, innerX + 62, rowY + 25);

    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillStyle = tr.style.color;
    ctx.textAlign = "right";
    ctx.fillText(String(tr.score), innerX + innerW - 20, rowY + 26);
    ctx.textAlign = "left";

    const barX = innerX + 62;
    const barY = rowY + 46;
    const barW = innerW - 82;
    const barH = 10;
    drawRoundedRectPath(ctx, barX, barY, barW, barH, 5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.13)";
    ctx.fill();

    const fillW = Math.max(12, (barW * tr.score) / 100);
    const barGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
    barGrad.addColorStop(0, tr.style.color);
    barGrad.addColorStop(1, tr.style.color2);
    drawRoundedRectPath(ctx, barX, barY, fillW, barH, 5);
    ctx.fillStyle = barGrad;
    ctx.fill();

    rowY += rowH + rowGap;
  }

  // 6. Collectible Card Footer
  const footY = 964;
  ctx.beginPath();
  ctx.moveTo(innerX, footY - 18);
  ctx.lineTo(innerX + innerW, footY - 18);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = "rgba(226, 232, 240, 0.8)";
  ctx.fillText(`PSL ${data.psl}   ·   WINS ${data.wins}/5`, innerX, footY + 14);

  ctx.textAlign = "center";
  ctx.font = 'italic 400 24px "Instrument Serif", Georgia, serif';
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("mogg Battle", W / 2, footY + 14);

  ctx.textAlign = "right";
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = data.rarity.accent;
  ctx.fillText(data.rarity.badge, innerX + innerW, footY + 14);
  ctx.textAlign = "left";

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      const slug = data.displayName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || side;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mogg-battle-${slug}-card.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve(true);
    }, "image/png");
  });
}

export function initPokemonCardHoverEffects() {
  const isCoarse = window.matchMedia?.("(hover: none), (pointer: coarse)").matches;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (isCoarse || reduced) return;

  document.querySelectorAll(".poke-card").forEach((card) => {
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    card.addEventListener("mousemove", (e) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const r = card.getBoundingClientRect();
        const nx = (lastX - r.left) / r.width - 0.5;
        const ny = (lastY - r.top) / r.height - 0.5;
        card.style.transition = "none";
        card.style.transform = `perspective(900px) rotateX(${(-ny * 8).toFixed(2)}deg) rotateY(${(nx * 8).toFixed(2)}deg) translateY(-3px)`;
        const foil = card.querySelector(".poke-holo-foil");
        if (foil) {
          foil.style.backgroundPosition = `${50 + nx * 60}% ${50 + ny * 60}%`;
          foil.style.opacity = "0.75";
        }
      });
    });

    card.addEventListener("mouseleave", () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      card.style.transition = "transform 0.3s cubic-bezier(.16, 1, .3, 1)";
      card.style.transform = "";
      const foil = card.querySelector(".poke-holo-foil");
      if (foil) foil.style.opacity = "";
    });
  });
}
