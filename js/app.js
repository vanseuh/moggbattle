import { initFaceEngine, detectFace } from "./landmarks.js";
import { METRIC_META, analyzeFace } from "./analyzer.js";
import { drawPortraitCanvas } from "./overlay.js";
import { animateCounter, triggerMainEntrance } from "./motion.js";
import {
  renderPokemonCardDOM,
  renderPokemonCardToPng,
  initPokemonCardHoverEffects,
} from "./pokemon-card.js";

const sides = {
  left: createSideState("left"),
  right: createSideState("right"),
};

function createSideState(side) {
  const cap = side === "left" ? "Left" : "Right";
  return {
    side,
    sourceImage: null,
    cleanCanvas: null,
    landmarks: null,
    result: null,
    showMesh: true,
    stream: null,
    loadSeq: 0,
    els: {
      card: document.getElementById(`card${cap}`),
      drop: document.getElementById(`drop${cap}`),
      file: document.getElementById(`file${cap}`),
      empty: document.getElementById(`empty${cap}`),
      previewWrap: document.getElementById(`previewWrap${cap}`),
      canvas: document.getElementById(`canvas${cap}`),
      scan: document.getElementById(`scan${cap}`),
      crown: document.getElementById(`crown${cap}`),
      camWrap: document.getElementById(`camWrap${cap}`),
      video: document.getElementById(`video${cap}`),
      countdown: document.getElementById(`countdown${cap}`),
      status: document.getElementById(`status${cap}`),
      overlayBtn: document.querySelector(`.overlay-toggle[data-side="${side}"]`),
      clearBtn: document.querySelector(`.clear-btn[data-side="${side}"]`),
    },
  };
}

const analyzeBtn = document.getElementById("analyzeBtn");
const analyzeBtnText = document.getElementById("analyzeBtnText");
const engineStatus = document.getElementById("engineStatus");
const vsBadge = document.getElementById("vsBadge");
const fightProgressWrap = document.getElementById("fightProgressWrap");
const fightStageText = document.getElementById("fightStageText");
const fightStagePct = document.getElementById("fightStagePct");
const fightProgressFill = document.getElementById("fightProgressFill");
const verdictBanner = document.getElementById("verdictBanner");
const metricsList = document.getElementById("metricsList");
const traitDetailBox = document.getElementById("traitDetailBox");
const toastEl = document.getElementById("toast");
const pokeActionBar = document.getElementById("pokeActionBar");
const pokeToggleBtn = document.getElementById("pokeToggleBtn");
const pokeToggleText = document.getElementById("pokeToggleText");
const pokeCardsSection = document.getElementById("pokeCardsSection");
const pokeCloseBtn = document.getElementById("pokeCloseBtn");
const pokeNameLeftInput = document.getElementById("pokeNameLeft");
const pokeNameRightInput = document.getElementById("pokeNameRight");

let selectedTraitKey = METRIC_META[0].key;
let lastH2H = null;

const TRAIT_ICONS = {
  sharpness: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 9 12 22 2 9 12 2"/></svg>`,
  jawline: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7v5l4 6 4 3 4-3 4-6V7"/></svg>`,
  health: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-4.5-7-10a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 5.5-11 10-11 10z"/></svg>`,
  symmetry: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="21"/><path d="M5 8l-3 5h6l-3-5zm14 0l-3 5h6l-3-5z"/><line x1="4" y1="6" x2="20" y2="6"/></svg>`,
  eyeHarmony: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/></svg>`,
};

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2800);
}

function setEngineStatus(msg) {
  engineStatus.textContent = msg;
}

const HERO_TAGLINES = [
  "Drop two face cards. Let the geometry settle the debate.",
  "Five traits. Red vs. Blue. Zero filters, zero mercy.",
  "Jawline, sharpness, symmetry & glow — raw facial math.",
  "Snap live or upload to see who holds the crown.",
];

let taglineIdx = 0;
const heroTaglineEl = document.getElementById("heroTagline");
if (heroTaglineEl) {
  setInterval(() => {
    taglineIdx = (taglineIdx + 1) % HERO_TAGLINES.length;
    heroTaglineEl.classList.add("is-fading");
    setTimeout(() => {
      heroTaglineEl.textContent = HERO_TAGLINES[taglineIdx];
      heroTaglineEl.classList.remove("is-fading");
    }, 320);
  }, 3800);
}

// Defer heavy WASM face-engine download until after initial first paint
const scheduleEngineInit = window.requestIdleCallback
  ? (fn) => window.requestIdleCallback(fn, { timeout: 900 })
  : (fn) => setTimeout(fn, 250);
scheduleEngineInit(() => initFaceEngine(setEngineStatus));
initPokemonCardHoverEffects();

// Trigger 3D entrance directly on load
triggerMainEntrance();

// Pokémon Card Deck interactions
function refreshPokemonCards() {
  if (!lastH2H || !sides.left.result || !sides.right.result) return;
  renderPokemonCardDOM("left", sides, lastH2H, pokeNameLeftInput?.value);
  renderPokemonCardDOM("right", sides, lastH2H, pokeNameRightInput?.value);
}

function setPokemonDeckVisible(visible) {
  if (!pokeCardsSection || !pokeToggleText) return;
  pokeCardsSection.hidden = !visible;
  pokeToggleText.textContent = visible
    ? "Hide Stat Cards"
    : "Get Your Stat Cards";
  if (visible) {
    refreshPokemonCards();
    pokeCardsSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

pokeToggleBtn?.addEventListener("click", () => {
  if (!lastH2H) return;
  setPokemonDeckVisible(pokeCardsSection.hidden);
});

pokeCloseBtn?.addEventListener("click", () => {
  setPokemonDeckVisible(false);
});

for (const [inputEl, cap, fallback] of [
  [pokeNameLeftInput, "Left", "YOU"],
  [pokeNameRightInput, "Right", "RIVAL"],
]) {
  inputEl?.addEventListener("input", () => {
    const label = document.getElementById(`pokeDisplayName${cap}`);
    if (label) {
      label.textContent = inputEl.value.trim().slice(0, 16) || fallback;
    }
  });
}

document.querySelectorAll(".poke-download-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    if (!lastH2H) return;
    const side = btn.dataset.side;
    const input = side === "left" ? pokeNameLeftInput : pokeNameRightInput;
    const ok = await renderPokemonCardToPng(side, sides, lastH2H, input?.value);
    showToast(ok ? "Stat card PNG downloaded!" : "Could not export card PNG.");
  });
});

// Theme toggle
const themeToggle = document.getElementById("themeToggle");
const themeIcon = document.getElementById("themeIcon");
themeToggle.addEventListener("click", () => {
  const html = document.documentElement;
  const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", next);
  themeIcon.textContent = next === "dark" ? "☀" : "☾";
});

// Wire per-side interactions
for (const side of ["left", "right"]) {
  const s = sides[side];
  const { drop, file, overlayBtn, clearBtn } = s.els;

  document.querySelectorAll(`.pick-btn[data-side="${side}"]`).forEach((btn) => {
    btn.addEventListener("click", () => file.click());
  });

  document.querySelectorAll(`.cam-btn[data-side="${side}"]`).forEach((btn) => {
    btn.addEventListener("click", () => startCamera(side));
  });

  document.querySelector(`.snap-btn[data-side="${side}"]`).addEventListener("click", () => {
    snapWithCountdown(side);
  });

  document.querySelector(`.cancel-cam-btn[data-side="${side}"]`).addEventListener("click", () => {
    stopCamera(side);
  });

  file.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) loadImageFile(side, f);
    file.value = "";
  });

  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("drag-over");
  });

  drop.addEventListener("dragleave", () => {
    drop.classList.remove("drag-over");
  });

  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("drag-over");
    const f = e.dataTransfer?.files?.[0];
    if (f && f.type.startsWith("image/")) {
      loadImageFile(side, f);
    }
  });

  drop.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === drop && !s.sourceImage && !s.stream) {
      e.preventDefault();
      file.click();
    }
  });

  overlayBtn.addEventListener("click", () => {
    s.showMesh = !s.showMesh;
    overlayBtn.textContent = `Mesh: ${s.showMesh ? "ON" : "OFF"}`;
    if (s.sourceImage) {
      drawPortraitCanvas(s.els.canvas, s.sourceImage, s.landmarks, s.showMesh, side);
    }
  });

  clearBtn.addEventListener("click", () => clearSide(side));
}

analyzeBtn.addEventListener("click", runComparison);

// Render zeroed empty state immediately on load
renderEmptyResults();

function loadImageFile(side, file) {
  stopCamera(side);
  const s = sides[side];
  const seq = ++s.loadSeq;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (s.loadSeq !== seq) return;
    setLoadedSource(side, img, `Photo ready (${img.naturalWidth}×${img.naturalHeight})`);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    if (s.loadSeq !== seq) return;
    showToast("Could not read that image file.");
  };
  img.src = url;
}

function buildCleanCroppedCanvas(sourceImage) {
  const off = document.createElement("canvas");
  drawPortraitCanvas(off, sourceImage, null, false, "left");
  return off;
}

function setLoadedSource(side, sourceImage, statusMsg) {
  const s = sides[side];
  s.sourceImage = sourceImage;
  s.cleanCanvas = buildCleanCroppedCanvas(sourceImage);
  s.landmarks = null;
  s.result = null;
  s.els.status.textContent = statusMsg;

  syncSideUI(side);
  clearWinnerBadges();
  renderEmptyResults();
  updateAnalyzeButton();
}

function syncSideUI(side) {
  const s = sides[side];
  const hasImg = Boolean(s.sourceImage);

  s.els.empty.hidden = hasImg;
  s.els.previewWrap.hidden = !hasImg;
  s.els.camWrap.hidden = true;
  s.els.clearBtn.hidden = !hasImg;
  s.els.overlayBtn.disabled = !s.landmarks;
  s.els.overlayBtn.textContent = `Mesh: ${s.showMesh ? "ON" : "OFF"}`;

  if (hasImg) {
    drawPortraitCanvas(s.els.canvas, s.sourceImage, s.landmarks, s.showMesh, side);
  } else {
    s.els.status.textContent = "Waiting for photo...";
  }
}

function clearSide(side) {
  stopCamera(side);
  const s = sides[side];
  s.sourceImage = null;
  s.cleanCanvas = null;
  s.landmarks = null;
  s.result = null;
  syncSideUI(side);
  clearWinnerBadges();
  renderEmptyResults();
  updateAnalyzeButton();
}

function updateAnalyzeButton() {
  const ready = Boolean(sides.left.sourceImage && sides.right.sourceImage);
  analyzeBtn.disabled = !ready;
  analyzeBtnText.textContent = ready
    ? "Compare Faces"
    : "Upload Both Photos to Compare";
}

function clearWinnerBadges() {
  for (const side of ["left", "right"]) {
    sides[side].els.card.classList.remove("is-winner");
    sides[side].els.crown.hidden = true;
  }
  const pcL = document.getElementById("playCardLeft");
  const pcR = document.getElementById("playCardRight");
  pcL?.classList.remove("is-winner", "is-dealt");
  pcR?.classList.remove("is-winner", "is-dealt");
  const sealL = document.getElementById("cardSealLeft");
  const sealR = document.getElementById("cardSealRight");
  if (sealL) sealL.hidden = true;
  if (sealR) sealR.hidden = true;
}

// Live Camera
async function startCamera(side) {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("Live camera is unavailable in this browser/context.");
    return;
  }
  const s = sides[side];
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 960 } },
      audio: false,
    });
    s.stream = stream;
    s.els.video.srcObject = stream;
    s.els.empty.hidden = true;
    s.els.previewWrap.hidden = true;
    s.els.camWrap.hidden = false;
    s.els.status.textContent = "Center face in oval guide...";
  } catch {
    showToast("Camera permission denied or no camera found.");
  }
}

function stopCamera(side) {
  const s = sides[side];
  if (s.stream) {
    s.stream.getTracks().forEach((t) => t.stop());
    s.stream = null;
  }
  s.els.video.srcObject = null;
  s.els.camWrap.hidden = true;
  s.els.countdown.hidden = true;
  if (!s.sourceImage) {
    s.els.empty.hidden = false;
    s.els.status.textContent = "Waiting for photo...";
  } else {
    s.els.previewWrap.hidden = false;
  }
}

async function snapWithCountdown(side) {
  const s = sides[side];
  const cd = s.els.countdown;
  cd.hidden = false;
  for (const num of [3, 2, 1]) {
    cd.textContent = String(num);
    await new Promise((r) => setTimeout(r, 550));
    if (!s.stream) return;
  }
  cd.hidden = true;

  const video = s.els.video;
  const snapCanvas = document.createElement("canvas");
  snapCanvas.width = video.videoWidth || 720;
  snapCanvas.height = video.videoHeight || 720;
  const ctx = snapCanvas.getContext("2d");
  ctx.translate(snapCanvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);

  stopCamera(side);
  setLoadedSource(side, snapCanvas, "Live selfie snapped");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CIRC = 2 * Math.PI * 36; // ~226.19 stroke-dasharray

async function runFightScanSequence() {
  const stages = [
    { text: "Mapping facial landmarks...", pct: 25, delay: 620 },
    { text: "Evaluating jawline & contour...", pct: 55, delay: 680 },
    { text: "Analyzing symmetry & skin tone...", pct: 82, delay: 620 },
    { text: "Computing head-to-head verdict...", pct: 100, delay: 520 },
  ];

  const ringFill = document.getElementById("fightRingFill");
  fightProgressWrap.hidden = false;
  fightProgressFill.style.width = "8%";
  fightStagePct.textContent = "8%";
  ringFill.style.strokeDashoffset = String(CIRC * 0.92);

  for (const st of stages) {
    fightStageText.textContent = st.text;
    fightStagePct.textContent = `${st.pct}%`;
    fightProgressFill.style.width = `${st.pct}%`;
    ringFill.style.strokeDashoffset = String(CIRC * (1 - st.pct / 100));
    await sleep(st.delay);
  }
}

let isComparing = false;

// Run 1v1 Analysis with dramatic fighter clash delay
async function runComparison() {
  if (isComparing || !sides.left.cleanCanvas || !sides.right.cleanCanvas) return;
  isComparing = true;

  analyzeBtn.disabled = true;
  analyzeBtnText.textContent = "Analyzing Matchup...";
  sides.left.els.clearBtn.disabled = true;
  sides.right.els.clearBtn.disabled = true;
  sides.left.els.scan.hidden = false;
  sides.right.els.scan.hidden = false;
  sides.left.els.card.classList.add("is-fighting");
  sides.right.els.card.classList.add("is-fighting");
  vsBadge.classList.add("is-clashing");
  verdictBanner.classList.remove("is-ko-pop");
  clearWinnerBadges();

  try {
    const scanDone = runFightScanSequence().then(() => {
      if (isComparing && fightStageText) {
        fightStageText.textContent = "Finalizing verdict...";
      }
    });

    const [[detL, detR]] = await Promise.all([
      Promise.all([
        detectFace(sides.left.cleanCanvas, setEngineStatus),
        detectFace(sides.right.cleanCanvas, setEngineStatus),
      ]),
      scanDone,
    ]);

    if (!sides.left.cleanCanvas || !sides.right.cleanCanvas) return;

    sides.left.landmarks = detL.landmarks;
    sides.right.landmarks = detR.landmarks;

    sides.left.result = analyzeFace(sides.left.cleanCanvas, detL.landmarks, detL.mode);
    sides.right.result = analyzeFace(sides.right.cleanCanvas, detR.landmarks, detR.mode);

    sides.left.els.overlayBtn.disabled = false;
    sides.right.els.overlayBtn.disabled = false;
    drawPortraitCanvas(
      sides.left.els.canvas,
      sides.left.sourceImage,
      sides.left.landmarks,
      sides.left.showMesh,
      "left"
    );
    drawPortraitCanvas(
      sides.right.els.canvas,
      sides.right.sourceImage,
      sides.right.landmarks,
      sides.right.showMesh,
      "right"
    );

    sides.left.els.status.textContent = `Analyzed · ${sides.left.result.tier}`;
    sides.right.els.status.textContent = `Analyzed · ${sides.right.result.tier}`;

    renderResults();
    verdictBanner.classList.add("is-ko-pop");
    verdictBanner.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    showToast(err.message || "Could not detect a face in one of the photos.");
  } finally {
    isComparing = false;
    sides.left.els.clearBtn.disabled = false;
    sides.right.els.clearBtn.disabled = false;
    sides.left.els.scan.hidden = true;
    sides.right.els.scan.hidden = true;
    sides.left.els.card.classList.remove("is-fighting");
    sides.right.els.card.classList.remove("is-fighting");
    vsBadge.classList.remove("is-clashing");
    fightProgressWrap.hidden = true;
    updateAnalyzeButton();
  }
}

function computeHeadToHead(L, R) {
  const traits = {};
  let sumLeft = 0;
  let leftWins = 0;
  let rightWins = 0;

  for (const m of METRIC_META) {
    const diff = L.metrics[m.key] - R.metrics[m.key];
    const leftPct = Math.max(15, Math.min(85, Math.round(50 + diff * 1.45)));
    const rightPct = 100 - leftPct;
    traits[m.key] = { left: leftPct, right: rightPct, edge: Math.abs(leftPct - rightPct) };
    sumLeft += leftPct;
    if (leftPct > rightPct) leftWins++;
    else if (rightPct > leftPct) rightWins++;
  }

  const leftOverall = Math.round(sumLeft / METRIC_META.length);
  const rightOverall = 100 - leftOverall;
  return {
    leftOverall,
    rightOverall,
    leftWins,
    rightWins,
    traits,
  };
}

let lastVerdictTitle = "";
let lastVerdictSub = "";

function pickNonRepeating(arr, lastVal) {
  if (arr.length <= 1) return arr[0];
  const pool = arr.filter((item) => item !== lastVal);
  return pool[Math.floor(Math.random() * pool.length)];
}

function getVerdictCopy(L, R, h2h) {
  const diff = Math.abs(h2h.leftOverall - h2h.rightOverall);
  const { leftWins, rightWins, traits } = h2h;
  let bestYouTrait = null;
  let bestYouEdge = 0;
  let bestRivalTrait = null;
  let bestRivalEdge = 0;
  let closestTrait = null;
  let closestEdge = Infinity;

  for (const m of METRIC_META) {
    const t = traits[m.key];
    if (t.left > t.right && t.edge > bestYouEdge) {
      bestYouEdge = t.edge;
      bestYouTrait = m.label;
    } else if (t.right > t.left && t.edge > bestRivalEdge) {
      bestRivalEdge = t.edge;
      bestRivalTrait = m.label;
    }
    if (t.edge > 0 && t.edge < closestEdge) {
      closestEdge = t.edge;
      closestTrait = m.label;
    }
  }

  if (h2h.leftOverall > h2h.rightOverall) {
    const titles = [
      "Pure Giga Chad",
      "Certified Giga Chad",
      "Uncontested Mogging",
      "Total Frame Dominance",
      "Peak Geometry — You Mogged",
      "Aura Unmatched — You Mogged",
    ];
    const lines = [];
    if (diff >= 16) {
      lines.push(`Total domination — ${bestYouTrait} alone swung ${traits[METRIC_META.find(m => m.label === bestYouTrait).key].left} marks your way`);
      lines.push(`Not even close — ${leftWins} of 5 traits locked down (${h2h.leftOverall} vs ${h2h.rightOverall})`);
      lines.push(`${bestYouTrait} (+${bestYouEdge} edge) turned this into a one-sided sweep`);
      lines.push(`Rival had no answer for your ${bestYouTrait} — ${h2h.leftOverall} to ${h2h.rightOverall}`);
      lines.push(`Commanding ${diff}-mark lead across ${leftWins} traits`);
      lines.push(`Pure structural superiority — ${leftWins} traits won cleanly`);
    } else if (diff >= 8) {
      lines.push(`${bestYouTrait} sealed the matchup (+${bestYouEdge} edge)`);
      if (closestTrait) lines.push(`${closestTrait} was neck and neck, but you controlled the rest`);
      lines.push(`Clean ${leftWins}-trait advantage on the cards`);
      lines.push(`You took ${h2h.leftOverall} to ${h2h.rightOverall} on the strength of ${bestYouTrait}`);
      lines.push(`Steady lead across ${leftWins} of 5 traits (+${diff} overall)`);
      lines.push(`${bestYouTrait} (+${bestYouEdge}) gave you clear separation`);
    } else {
      if (closestTrait) lines.push(`${closestTrait} was razor-close — ${bestYouTrait} gave you the edge`);
      lines.push(`Came down to the wire — ${h2h.leftOverall} to ${h2h.rightOverall}`);
      if (bestRivalTrait) lines.push(`Rival pushed back on ${bestRivalTrait} but couldn't flip it`);
      lines.push(`Narrow ${diff}-mark win powered by ${bestYouTrait}`);
      lines.push(`Clutch ${leftWins}-trait victory in a tight battle`);
      lines.push(`${bestYouTrait} (+${bestYouEdge}) made all the difference at the finish`);
    }
    const title = pickNonRepeating(titles, lastVerdictTitle);
    const sub = pickNonRepeating(lines, lastVerdictSub);
    lastVerdictTitle = title;
    lastVerdictSub = sub;
    return { winner: "left", title, sub };
  }

  if (h2h.rightOverall > h2h.leftOverall) {
    const titles = [
      "Bro got mogged",
      "You got mogged — Rival took the crown",
      "Mogged on every angle",
      "Bro just got mogged",
      "Rival mogged you cleanly",
      "Brutal — Rival mogged you",
    ];
    const lines = [];
    if (diff >= 16) {
      lines.push(`Rival's ${bestRivalTrait} swung the whole matchup (+${bestRivalEdge} edge)`);
      lines.push(`Rival took ${rightWins} of 5 traits (${h2h.rightOverall} vs ${h2h.leftOverall})`);
      lines.push(`Nothing left on the table — Rival led by ${diff} marks overall`);
      lines.push(`Rival's ${bestRivalTrait} (+${bestRivalEdge}) overpowered the scorecard`);
      lines.push(`One-sided duel — Rival locked ${rightWins} traits`);
      lines.push(`Clear ${diff}-mark gap in Rival's favor`);
    } else if (diff >= 8) {
      lines.push(`${bestRivalTrait} was the difference-maker (+${bestRivalEdge} edge)`);
      if (closestTrait) lines.push(`${closestTrait} stayed tight, but Rival pulled ahead elsewhere`);
      lines.push(`Rival controls the scorecard — ${rightWins} of 5 traits`);
      lines.push(`Rival took ${h2h.rightOverall} to ${h2h.leftOverall} behind ${bestRivalTrait}`);
      lines.push(`Solid ${diff}-mark lead for Rival across ${rightWins} traits`);
      lines.push(`${bestRivalTrait} (+${bestRivalEdge}) tipped the whole battle to Rival`);
    } else {
      if (closestTrait) lines.push(`${closestTrait} nearly evened it, but ${bestRivalTrait} tipped the scale`);
      lines.push(`Photo finish — Rival takes ${h2h.rightOverall} to ${h2h.leftOverall}`);
      if (bestYouTrait) lines.push(`You held ${bestYouTrait}, just shy of flipping the duel`);
      lines.push(`Rival edged you out by ${diff} marks on ${bestRivalTrait}`);
      lines.push(`Tight battle — Rival snuck away with ${rightWins} traits`);
      lines.push(`${bestRivalTrait} (+${bestRivalEdge}) barely handed Rival the win`);
    }
    const title = pickNonRepeating(titles, lastVerdictTitle);
    const sub = pickNonRepeating(lines, lastVerdictSub);
    lastVerdictTitle = title;
    lastVerdictSub = sub;
    return { winner: "right", title, sub };
  }

  const tieTitles = [
    "Dead Even — Mirror Match",
    "Stalemate — 50 vs 50",
    "Exact Split — Zero Edge",
    "Twin Geometry — Tied Up",
    "Unbreakable Tie",
    "Neck and Neck — 50 vs 50",
  ];
  const tieSubs = [
    `Locked at 50 vs 50. ${leftWins > 0 ? `Split ${leftWins}-${rightWins} on traits` : "Every trait matched"}`,
    "Neither side blinked — identical overall marks",
    `Balanced down the middle (${leftWins}-${rightWins} trait split)`,
    "Upload a different angle to break the deadlock",
    "Pure 50-50 parity across the scorecard",
    "Zero overall separation between YOU and RIVAL",
  ];
  const title = pickNonRepeating(tieTitles, lastVerdictTitle);
  const sub = pickNonRepeating(tieSubs, lastVerdictSub);
  lastVerdictTitle = title;
  lastVerdictSub = sub;
  return { winner: "tie", title, sub };
}

function renderEmptyResults() {
  clearWinnerBadges();
  lastH2H = null;
  if (pokeActionBar) pokeActionBar.hidden = true;
  if (pokeCardsSection) pokeCardsSection.hidden = true;
  if (pokeToggleText) pokeToggleText.textContent = "Get Your Stat Cards";
  verdictBanner.hidden = true;
  document.getElementById("verdictTitle").textContent = "";
  document.getElementById("verdictSub").textContent = "";
  document.getElementById("cardCenterNumLeft").textContent = "0";
  document.getElementById("cardCenterNumRight").textContent = "0";
  document.getElementById("pslLeft").textContent = "0.0";
  document.getElementById("pslRight").textContent = "0.0";
  document.getElementById("cardWinsLeft").textContent = "0 traits won";
  document.getElementById("cardWinsRight").textContent = "0 traits won";
  document.getElementById("overallBarLeft").style.width = "0%";
  document.getElementById("overallBarRight").style.width = "0%";

  renderTraitBreakdown();
}

function renderResults() {
  const L = sides.left.result;
  const R = sides.right.result;

  const h2h = computeHeadToHead(L, R);
  lastH2H = h2h;
  if (pokeActionBar) pokeActionBar.hidden = false;
  if (pokeCardsSection && !pokeCardsSection.hidden) {
    refreshPokemonCards();
  }
  const verdict = getVerdictCopy(L, R, h2h);
  const playCardLeft = document.getElementById("playCardLeft");
  const playCardRight = document.getElementById("playCardRight");

  clearWinnerBadges();
  if (verdict.winner === "left") {
    sides.left.els.card.classList.add("is-winner");
    sides.left.els.crown.hidden = false;
    playCardLeft.classList.add("is-winner");
    document.getElementById("cardSealLeft").hidden = false;
  } else if (verdict.winner === "right") {
    sides.right.els.card.classList.add("is-winner");
    sides.right.els.crown.hidden = false;
    playCardRight.classList.add("is-winner");
    document.getElementById("cardSealRight").hidden = false;
  }

  void playCardLeft.offsetWidth;
  playCardLeft.classList.add("is-dealt");
  playCardRight.classList.add("is-dealt");

  verdictBanner.hidden = false;
  document.getElementById("verdictTitle").textContent = verdict.title;
  document.getElementById("verdictSub").textContent = verdict.sub;

  // Playing Card center score — single head-to-head mark (YOU + RIVAL = 100)
  const bigScoreL = document.getElementById("cardCenterNumLeft");
  const bigScoreR = document.getElementById("cardCenterNumRight");
  animateCounter(bigScoreL, h2h.leftOverall, 650);
  animateCounter(bigScoreR, h2h.rightOverall, 650);
  bigScoreL.classList.remove("score-pop");
  bigScoreR.classList.remove("score-pop");
  void bigScoreL.offsetWidth;
  bigScoreL.classList.add("score-pop");
  bigScoreR.classList.add("score-pop");
  document.getElementById("pslLeft").textContent = L.psl.toFixed(1);
  document.getElementById("pslRight").textContent = R.psl.toFixed(1);
  document.getElementById("cardWinsLeft").textContent = `${h2h.leftWins} ${h2h.leftWins === 1 ? "trait" : "traits"} won`;
  document.getElementById("cardWinsRight").textContent = `${h2h.rightWins} ${h2h.rightWins === 1 ? "trait" : "traits"} won`;

  requestAnimationFrame(() => {
    document.getElementById("overallBarLeft").style.width = `${h2h.leftOverall}%`;
    document.getElementById("overallBarRight").style.width = `${h2h.rightOverall}%`;
  });

  renderTraitBreakdown(h2h);
}

function getTraitBreakdownCopy(key, L, R, h2h) {
  if (!L || !R || !h2h) {
    return "Upload both photos and compare to unlock head-to-head trait marks.";
  }
  const t = h2h.traits[key];
  const winIsYou = t.left > t.right;
  const winMeta = t.left >= t.right ? L.meta : R.meta;

  if (t.left === t.right) {
    return `Dead even on this trait — locked at 50 vs 50.`;
  }

  switch (key) {
    case "sharpness":
      return winIsYou
        ? `You hold crisper cheekbone & jaw contour definition (${t.left} vs ${t.right}).`
        : `Rival holds crisper cheekbone & jaw contour definition (${t.right} vs ${t.left}).`;
    case "jawline":
      return winIsYou
        ? `You show stronger gonial taper (${winMeta.taperRatio}) and lower-jaw angle (${winMeta.avgGonialDeg}°) (${t.left} vs ${t.right}).`
        : `Rival has stronger gonial taper (${winMeta.taperRatio}) and lower-jaw angle (${winMeta.avgGonialDeg}°) (${t.right} vs ${t.left}).`;
    case "health":
      return winIsYou
        ? `You read with smoother skin tone uniformity and cleaner lighting balance (${t.left} vs ${t.right}).`
        : `Rival reads with smoother skin tone uniformity and cleaner lighting balance (${t.right} vs ${t.left}).`;
    case "symmetry":
      return winIsYou
        ? `You have tighter bilateral alignment across eyes, cheeks & jaw (${t.left} vs ${t.right}).`
        : `Rival has tighter bilateral alignment across eyes, cheeks & jaw (${t.right} vs ${t.left}).`;
    case "eyeHarmony":
      return winIsYou
        ? `You lead with stronger canthal tilt (${winMeta.canthalTiltDeg}°) and facial thirds balance (${t.left} vs ${t.right}).`
        : `Rival leads with stronger canthal tilt (${winMeta.canthalTiltDeg}°) and facial thirds balance (${t.right} vs ${t.left}).`;
    default:
      return `${winIsYou ? "You lead" : "Rival leads"} here (${Math.max(t.left, t.right)} vs ${Math.min(t.left, t.right)}).`;
  }
}

function renderTraitBreakdown(h2hArg = null) {
  const L = sides.left.result;
  const R = sides.right.result;
  const hasResults = Boolean(L && R);
  const h2h = hasResults ? (h2hArg || computeHeadToHead(L, R)) : null;

  metricsList.innerHTML = "";
  for (const m of METRIC_META) {
    const t = hasResults ? h2h.traits[m.key] : { left: 0, right: 0, edge: 0 };
    const leftPct = t.left;
    const rightPct = t.right;

    let edgeText = "0";
    let edgeClass = "";
    if (t.left > t.right) {
      edgeText = `+${t.edge}`;
      edgeClass = "is-left";
    } else if (t.right > t.left) {
      edgeText = `+${t.edge}`;
      edgeClass = "is-right";
    }

    const row = document.createElement("button");
    row.type = "button";
    row.role = "tab";
    row.className = `trait-row${selectedTraitKey === m.key ? " is-active" : ""}`;
    row.setAttribute("aria-selected", String(selectedTraitKey === m.key));
    row.innerHTML = `
      <div class="trait-row-top">
        <div class="trait-label-wrap">
          <span class="trait-icon" aria-hidden="true">${TRAIT_ICONS[m.key] || ""}</span>
          <span class="trait-name">${m.label}</span>
        </div>
        <span class="trait-delta-pill ${edgeClass}">${edgeText}</span>
      </div>
      <div class="trait-tug-grid">
        <span class="trait-score trait-score-left left-text">${t.left}</span>
        <div class="tug-bar" aria-hidden="true">
          <div class="tug-fill-left" style="width: ${leftPct}%"></div>
          <div class="tug-fill-right" style="width: ${rightPct}%"></div>
        </div>
        <span class="trait-score trait-score-right right-text">${t.right}</span>
      </div>
    `;

    row.addEventListener("click", () => {
      selectedTraitKey = m.key;
      renderTraitBreakdown(h2h);
    });

    metricsList.appendChild(row);
  }

  const activeMeta = METRIC_META.find((m) => m.key === selectedTraitKey) || METRIC_META[0];
  const activeT = hasResults ? h2h.traits[activeMeta.key] : { left: 0, right: 0, edge: 0 };
  const deltaClass = activeT.left > activeT.right ? "is-left" : activeT.right > activeT.left ? "is-right" : "";
  const deltaText = activeT.edge === 0 ? "0" : `+${activeT.edge}`;

  traitDetailBox.innerHTML = `
    <div>
      <span class="trait-detail-title">${activeMeta.label}:</span>
      <span class="trait-detail-copy">${getTraitBreakdownCopy(activeMeta.key, L, R, h2h)}</span>
    </div>
    <span class="trait-delta-pill ${deltaClass}">${deltaText}</span>
  `;
}
