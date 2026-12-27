# mogg Battle — Prove you are not mogged

Live at **[https://moggbattle.vercel.app/](https://moggbattle.vercel.app/)**

A 100% client-side 1v1 facial comparison web app. Upload two photos or snap live selfies to compare **Face Sharpness**, **Jawline**, **Health & Skin**, **Symmetry**, and **Eye Area & Harmony**, view your **1.0–8.0 PSL** score, and generate downloadable collectible stat cards with a custom dragon engraving.

## Features
- **1v1 Side-by-Side Face Battle**: Upload photos or snap live selfies for YOU vs. RIVAL.
- **478-Point 3D Blueprint Mesh**: Runs locally in the browser using MediaPipe Face Landmarker WebAssembly (with lazy living-subject fallback).
- **Head-to-Head Trait Breakdown & PSL Scale**: Scores all 5 traits side-by-side alongside a 1.0–8.0 PSL rating.
- **Get Your Stat Cards**: Convert your comparison stats into collectible trading cards with editable names, fading dragon engraving, and high-DPI PNG download.
- **100% Private & On-Device**: Photos stay inside your browser memory and are never uploaded to any server.

## Run Locally
```bash
node serve.js
```
Then open `http://127.0.0.1:8765/`.
