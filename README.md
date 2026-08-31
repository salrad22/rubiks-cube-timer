# Cubed — Rubik's Cube Speedcubing Timer

A speedcubing timer with a realistic, physically-animated 3×3 Rubik's cube built with Three.js.

![Cubed](https://img.shields.io/badge/Rubik's-Cube%20Timer-ff7a3c)

## Features

- **Realistic 3D cube** — rounded plastic cubelets, raised sticker tiles, soft studio lighting & shadows. Drag to orbit, scroll to zoom, gentle idle drift. Standard colour scheme (white bottom, yellow top).
- **Speedcubing timer** — WCA-style flow: hold **Space** to inspect (15s countdown), release to start, tap **Space** to stop.
- **Scramble generator** — 20-move WCA-style scrambles, animated turn-by-turn on the 3D cube.
- **Session stats** — best time, Ao5, Ao12, solve count.
- **Solve history** — saved to `localStorage`, with the scramble used for each solve.
- **Beginner Solver** — switch to the *Solve* tab: scramble the cube, press **Solve**, and the app breaks it into the 8 beginner-method stages (Daisy → White Cross → White Corners → Middle Layer → Yellow Cross → Yellow Corners → Position Corners → Position Edges). Replay each step (the cube animates the moves), play all, or restart. A real layer-by-layer solver computes the exact moves for your scramble.
- **Manual turning** — a 6-face move pad lets you turn any face (incl. primes & doubles) to solve the cube yourself, following the guide.
- **No build step** — pure HTML/CSS/JS using Three.js via ES module CDN.

## Controls

| Action | Key |
|---|---|
| Inspect / start / stop | `Space` (hold to inspect, release to start, tap to stop) |
| New scramble | `New Scramble` button |
| Reset cube | `Reset Cube` button |
| Rotate view | drag on the cube |
| Zoom | scroll wheel |

## Run locally

It's a static site — just serve the folder with any static server:

```bash
npx serve .
# or
python3 -m http.server 8000
```

Then open the printed URL.

## Deploy

Deployed to GitHub Pages from the `main` branch (`/` root).
