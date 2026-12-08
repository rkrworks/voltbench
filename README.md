# VoltBench — Virtual Basic Electronics Laboratory (CBIT R-26)

VoltBench is an interactive 2D/3D virtual electronics laboratory and real Modified Nodal Analysis (MNA) circuit simulator built specifically for the **Chaitanya Bharathi Institute of Technology (A) R-26 Basic Electronics Lab** curriculum (Department of ECE).

Students can construct circuits on an 840-tie-point solderless breadboard, wire components with colour-coded jumper leads, attach Digital Multimeter and Dual-Trace Oscilloscope probes, operate DC/AC power supplies and a Function Generator, record live simulated observations, plot characteristic curves, and verify circuits without physical hardware.

> **Educational Simulation Notice:** VoltBench is a browser-based mathematical circuit simulator designed for learning and pre-lab preparation. Virtual instruments and virtual NI myRIO interfaces do not substitute for physical laboratory safety procedures or hardware-verified testing.

## Highlights

- **Complete CBIT R-26 Curriculum (All 13 Experiments):** Extracted directly from the 77-page *R-26 Basic Electronics Lab Observation Notes* and *External Exam Quick Reference Guide*, preserving exact part numbers (`BY127`, `EZ4.7`, `ECZ 5.6V`, `SL100`, `BC547`, `SK100`, `BFW10`, `LM741`, `LM35`, `HC-05`, `NI myRIO-1900`), component values, observation tables, formulas, precautions, and documented source-manual errata.
- **Real Electrical Simulation Engine (Zero Hardcoded Readings):** Modified Nodal Analysis (MNA) with damped Newton-Raphson nonlinear iteration and Backward Euler transient integration for resistors, capacitors, inductors, Shockley PN/Zener diodes, LEDs, Ebers-Moll BJTs (with Early effect), Shichman-Hodges JFETs, MOSFETs, and IC 741 op-amps with $\pm 13.5\text{ V}$ rail clamping.
- **Authentic 840-Point Solderless Breadboard:** Horizontal power rails (`+`/`−`), 5-hole vertical terminal strips (`A–E`, `F–J`), central DIP IC isolation trench, hover node-continuity highlighting, drag-and-drop component placement, rotate/delete, colour-coded wiring, and animated Conventional vs. Electron current flow.
- **Functional Virtual Instruments:** Digital Multimeter (DCV, ACV, DCA, Ω, Diode Test, Continuity, Capacitance, Inductance), Dual-Trace CRO with X–Y Lissajous mode, Dual DC Power Supply (Ch A/B, $\pm 15\text{ V}$ dual rail, 9–0–9 V 50 Hz center-tapped transformer), Function Generator (Sine, Square, Triangle, Ramp), and Virtual NI myRIO-1900 + HC-05 Bluetooth UART terminal.
- **Smart Circuit Verification, Auto-Sweep & Challenges:** Click **Check Circuit** for actionable electrical diagnostics, run **Auto-Sweep** to capture live simulated curves into the observation table and interactive SVG graph plotter, and complete 6 simulation-graded engineering challenges.
- **Optional Synchronized 3D View:** Lazy-loaded Three.js WebGL 3D breadboard sharing the exact same circuit store as the 2D workspace.
- **Light, Dark & System Themes + Vercel Ready:** Clean SPA configuration (`vercel.json`) with zero backend dependencies.

## Quick Start

### Prerequisites
- Node.js 18+ and npm 9+

### Install Dependencies
```bash
npm install
```

### Run Development Server
```bash
npm run dev
```
Open `http://localhost:5173` in your browser.

### Run Unit & Integration Tests
```bash
npm test
```

### Production Build & Local Preview
```bash
npm run build
npm run preview
```

## Deploying to Vercel

VoltBench is a zero-backend static Vite + React + TypeScript SPA with `vercel.json` pre-configured for SPA rewrites and immutable asset caching:

1. Initialize Git and push to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: VoltBench Virtual Basic Electronics Lab"
   git branch -M main
   git remote add origin <your-repo-url>
   git push -u origin main
   ```
2. Import the repository in [Vercel](https://vercel.com/new).
3. Vercel auto-detects Vite (`npm run build` → `dist/`). No environment variables are required.
4. Click **Deploy**.

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `V` | Select / Move tool |
| `W` | Wire connection tool |
| `R` | Rotate selected component 90° |
| `Delete` / `Backspace` | Delete selected component or wire |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+K` | Open Command Palette |
| `Escape` | Cancel pending wire or close modal |
| `Shift + Drag` / `Wheel` | Pan / Zoom breadboard |

## Documentation

- [Architecture Overview](./docs/ARCHITECTURE.md)
- [Electrical Simulation & Component Models](./docs/SIMULATION.md)
