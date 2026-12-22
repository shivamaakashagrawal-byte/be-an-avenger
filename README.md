# BE A AVENGER

A standalone, browser-based superhero interface prototype built with React, Vite and MediaPipe Hand Landmarker. It features a cinematic landing page, a 21-profile character guide, selectable visual profiles, optional synthesized interface tones, and an experimental webcam hand-landmark preview.

> **Honest project status:** This repository is an early interactive prototype. The webcam can initialize MediaPipe hand tracking and draw hand landmarks. Character-specific pose recognition, face-aligned masks, and the promised hero transformation effects are **not implemented yet**. Selecting a character currently changes its profile styling and preview symbol; it does not transform the camera feed.

## Current features

- Standalone **BE A AVENGER** React/Vite application.
- Responsive cinematic landing page and character activation guide.
- 21 selectable character profiles across Avengers, Fantastic Four, X-Men and Doom Protocol.
- Optional synthesized UI tones using the Web Audio API (not movie soundtracks).
- Optional webcam access with MediaPipe hand-landmark detection.
- GPU inference with CPU fallback where supported.
- Camera permission/error handling and cleanup when the camera is disconnected.
- Hand landmark overlay rendered in a canvas.

## Planned work (not yet implemented)

- Character-specific gesture classifiers and reliable activation/deactivation.
- Distinct pose handling for similar signs (for example, Thor and Storm).
- Cyclops visor/optic-beam and Iron Man face-mask overlays aligned to face landmarks.
- Captain America shield, Hulk, Hawkeye, and other character-specific composited effects.
- Polished per-character visual effects, calibration, debounce and conflict resolution.
- Browser/device testing and performance profiling.

## Requirements

- Node.js 20 or newer recommended.
- npm.
- A webcam for the optional tracking preview.
- A modern browser such as Chrome or Edge.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Allow camera access only if you want to use the hand-landmark preview.

## Production build

```bash
npm run build
npm run preview
```

The production output is generated in `dist/`. Deploy using a static-site host such as Vercel or Netlify with build command `npm run build` and output directory `dist`. Camera access requires HTTPS on deployed sites (localhost is also treated as a secure context by modern browsers).

## Privacy

The application requests camera access only after the user chooses to initialize the camera. The current implementation processes video in the browser and does not include an application backend or an upload feature for webcam footage. The MediaPipe WASM runtime and hand-landmarker model are downloaded from their configured CDNs.

## Technology

- React 18
- Vite 6
- MediaPipe Tasks Vision / Hand Landmarker
- Web Audio API
- CSS animations and Canvas 2D

## Project status

| Area | Status |
|---|---|
| Standalone app structure | Added in this repository |
| Landing page and character guide | Implemented in code; browser QA pending |
| Character selection/profile styling | Implemented in code; browser QA pending |
| Webcam initialization and hand landmarks | Implemented in code; device QA pending |
| Character-specific gesture activation | Pending |
| Face tracking and face-aligned hero masks | Pending |
| Full transformation VFX | Pending |
| Cross-browser and performance testing | Pending |

This project is an unofficial fan-made experiment and is not affiliated with or endorsed by Marvel.
