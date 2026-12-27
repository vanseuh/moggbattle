/**
 * motion.js — Lightweight particles, rAF-throttled 3D tilt,
 * staggered entrance animations & score counter for mogg Battle.
 */

const isCoarsePointer = window.matchMedia?.("(hover: none), (pointer: coarse)").matches;
const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* ═══════════════════════════════════════════
   BACKGROUND PARTICLES (lightweight, visibility-aware)
   ═══════════════════════════════════════════ */
const pc = document.getElementById("particleBg");
const pCtx = pc?.getContext("2d");
let W = 0;
let H = 0;
const dots = [];

function setupParticles() {
  if (!pc || prefersReducedMotion) return;
  W = pc.width = innerWidth;
  H = pc.height = innerHeight;
  if (dots.length) return;
  const count = isCoarsePointer || innerWidth < 640 ? 12 : 24;
  for (let i = 0; i < count; i++) {
    dots.push({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.22 - 0.06,
      r: Math.random() * 1.6 + 0.7,
      c: Math.random() > 0.45 ? "129,140,248" : "56,189,248",
      a: Math.random() * 0.24 + 0.08,
      ph: Math.random() * 6.283,
    });
  }
}

let resizeTimer = null;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (pc && !prefersReducedMotion) {
      W = pc.width = innerWidth;
      H = pc.height = innerHeight;
    }
  }, 150);
});

setupParticles();

let lastFrame = 0;
const FRAME_MS = 33; // Cap ambient particles to ~30fps to save CPU/GPU

function loop(t) {
  if (!prefersReducedMotion && pCtx && !document.hidden && t - lastFrame >= FRAME_MS) {
    lastFrame = t;
    pCtx.clearRect(0, 0, W, H);
    for (const d of dots) {
      d.x += d.vx + Math.sin(t * 0.0005 + d.ph) * 0.12;
      d.y += d.vy;
      if (d.x < -12) d.x += W + 24;
      if (d.x > W + 12) d.x -= W + 24;
      if (d.y < -12) d.y += H + 24;
      if (d.y > H + 12) d.y -= H + 24;
      const f = 0.65 + 0.35 * Math.sin(t * 0.0015 + d.ph);
      pCtx.beginPath();
      pCtx.arc(d.x, d.y, d.r, 0, 6.283);
      pCtx.fillStyle = `rgba(${d.c},${(d.a * f).toFixed(2)})`;
      pCtx.fill();
    }
  }
  if (!prefersReducedMotion) {
    requestAnimationFrame(loop);
  }
}

if (!prefersReducedMotion && pCtx) {
  requestAnimationFrame(loop);
}

/* ═══════════════════════════════════════════
   3D TILT ON HOVER (rAF-coalesced, desktop only)
   ═══════════════════════════════════════════ */
if (!isCoarsePointer && !prefersReducedMotion) {
  document.querySelectorAll(".fighter-card, .play-card, .verdict-banner, .play-table-card").forEach((el) => {
    const isLarge = el.classList.contains("play-table-card") || el.classList.contains("verdict-banner");
    const MAX = isLarge ? 2 : 4.5;
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    el.addEventListener("mousemove", (e) => {
      if (el.classList.contains("is-fighting")) return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const r = el.getBoundingClientRect();
        const nx = (lastX - r.left) / r.width - 0.5;
        const ny = (lastY - r.top) / r.height - 0.5;
        el.style.transition = "none";
        el.style.transform =
          `perspective(950px) rotateX(${(-ny * MAX).toFixed(2)}deg) rotateY(${(nx * MAX).toFixed(2)}deg) translateY(-2px)`;
        const foil = el.querySelector(".play-card-foil");
        if (foil) {
          foil.style.transform = `rotate(12deg) translate(${(nx * 32).toFixed(1)}px,${(ny * 32).toFixed(1)}px)`;
        }
      });
    });

    el.addEventListener("mouseleave", () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      el.style.transition = "";
      el.style.transform = "";
      const foil = el.querySelector(".play-card-foil");
      if (foil) foil.style.transform = "";
    });
  });
}

/* ═══════════════════════════════════════════
   STAGGERED PAGE-ENTRANCE ANIMATION
   ═══════════════════════════════════════════ */
export function triggerMainEntrance() {
  if (prefersReducedMotion) return;
  const revealTargets = document.querySelectorAll(
    ".hero, .fighter-card, .vs-column, .analyze-bar, .verdict-banner, .play-card, .play-table-card"
  );
  revealTargets.forEach((el, i) => {
    el.classList.remove("reveal-enter");
    void el.offsetWidth;
    el.classList.add("reveal-enter");
    el.style.animationDelay = `${(i * 0.05).toFixed(2)}s`;
    el.addEventListener("animationend", function handler(e) {
      if (e.target !== el) return;
      el.classList.remove("reveal-enter");
      el.style.animationDelay = "";
      el.removeEventListener("animationend", handler);
    });
  });
}

/* ═══════════════════════════════════════════
   ANIMATED SCORE COUNTER (count-up with ease-out)
   ═══════════════════════════════════════════ */
export function animateCounter(el, target, dur = 500, suffix = "") {
  const s = parseInt(el.textContent) || 0;
  const d = target - s;
  if (!d || prefersReducedMotion) {
    el.textContent = `${target}${suffix}`;
    return;
  }
  const t0 = performance.now();
  (function tick(now) {
    const p = Math.min((now - t0) / dur, 1);
    el.textContent = `${Math.round(s + d * (1 - Math.pow(1 - p, 3)))}${suffix}`;
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}
