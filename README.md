# VoltBench — Virtual Basic Electronics Laboratory (CBIT R-26)

VoltBench (`v2.0.0`) is an interactive 2D/3D virtual electronics laboratory and real Modified Nodal Analysis (MNA) circuit simulator built specifically for the **Chaitanya Bharathi Institute of Technology (A) R-26 Basic Electronics Lab** curriculum (Department of ECE).

Students can construct circuits on an 840-tie-point solderless breadboard, wire components with colour-coded jumper leads, probe circuits with Digital Multimeter and Dual-Trace CRO controls, operate DC/AC power supplies and a Function Generator, diagnose injected faults, explore semiconductor characteristics independently, compare saved circuit revisions A/B, record simulated lab notebooks, and track personal mastery toward practical exams.

> **Educational Simulation Notice:** VoltBench is a browser-based mathematical circuit simulator designed for learning and pre-lab preparation. All calculated readings, tables, graphs, and virtual NI myRIO / HC-05 interfaces are **clearly labeled as `[SIMULATED]`** and do not substitute for physical laboratory safety procedures or hardware verification.

## Core Workbench & Curriculum

- **Complete CBIT R-26 Curriculum (All 13 Experiments):** Built directly around the 77-page *R-26 Basic Electronics Lab Observation Notes* and *External Exam Quick Reference Guide*, preserving exact part numbers (`BY127`, `EZ4.7`, `ECZ 5.6V`, `SL100`, `BC547`, `SK100`, `BC557`, `BFW10`, `2N7000`, `LM741`, `LM358`, `LM35`, `HC-05`, `NI myRIO-1900`), alternate sub-presets (`Part A` / `Zener Reverse Breakdown` / `Differential` / `Integrator` / `Differentiator`), formulas, precautions, and documented source-manual errata.
- **Modified Nodal Analysis (MNA) Electrical Simulation Engine:** Real Modified Nodal Analysis with damped Newton-Raphson nonlinear iteration and Backward Euler transient integration for resistors, capacitors, inductors, Shockley PN/Zener diodes (strictly passive reverse breakdown), per-colour LEDs, photodiodes, shared Ebers-Moll BJTs (with Early effect and symmetric reverse transport), Shichman-Hodges JFETs, MOSFETs, IC 741/358 op-amps with smooth $C^1$ rail clamping, full mixed-signal NE555 timer (3 × 5 kΩ divider, SR latch, discharge switch), LM35 ($\ge 4\text{ V}$ gated), and HC-05 quiescent supply loading. Virtual NI myRIO-1900 / HC-05 UART alerts run deterministic behavioral telemetry from the solved node voltages.
- **Authentic 840-Point Solderless Breadboard:** Horizontal power rails (`+`/`-`), 5-hole vertical terminal strips (`A–E`, `F–J`), central DIP IC isolation trench, hover node-continuity highlighting, body-offset drag-and-drop with live green/red footprint collision ghosting (`1`-hole clearance occupancy index), `Shift` temporary unsnap, `Escape` drag cancel, collision-checked rotation, `Tidy Layout` (preserving electrical connections), colour-coded jumper leads, and animated Conventional vs. Electron current flow.
- **Virtual Instruments:** Digital Multimeter (`DCV`, `ACV` true RMS, `DCA` & `ACA` with 0.1 Ω shunt, `OHM` & `CONT` isolated resistive network solver, `DIODE`, `CAP`, `IND` + Probe Swap), Dual-Trace CRO (CH1/CH2, Time/Div sweep scaling, rising-edge trigger, DC/AC/GND coupling, Hold, Auto-Scale, X–Y Lissajous, Ripple Factor), Dual DC Power Supply (fine ±0.1 V steps, ±15 V rails, 9–0–9 V 50 Hz transformer), Function Generator (Sine, Square, Triangle, Ramp + DC offset), and Virtual NI myRIO-1900 + HC-05 UART terminal.
- **Synchronized 2D / Schematic / 3D Views & Quality Tiers:** Lazy-loaded Three.js WebGL 3D breadboard with dedicated procedural models for all 32 components (EIA-banded resistors, electrolytic polarity stripes, TO-92 BJT/JFET/LM35 packages, DIP-8 notches, NI myRIO-1900, HC-05 Bluetooth PCB), **Low / Standard / High** hardware-tuned quality tiers, smooth damped **Top / Front / Side / Reset** camera presets, **Exploded View**, overlap-checked 3D dragging, GPU resource disposal, and live theme synchronization.
- **Strict GND-Only Enforcement & Replicate Mode:** Single canonical 0 V `GND` net (`Top GND`, `Bottom GND`, bench GND, dedicated 0 V IC/instrument pins) with black `GND` markings in 2D and 3D; non-GND signal/+V wires are blocked from GND terminals, GND wires auto-lock to Black, and non-GND wires cannot be black. Includes hole-highlighted **Replicate Mode** (`"I know what I'm doing"` skip confirmation), **Check my wiring** netlist diffing, printable **Exam Sheet** export, and **Dynamic Hover Explanations** (hover or touch-hold any wire/component/GND hole).
- **Accessibility, Responsive Panels & Resilience:** Resizable sidebars and bottom drawer, responsive slide-over mobile/tablet drawers on `< 1024px` viewports, keyboard navigation with `isContentEditable` shortcut guards, `prefers-reduced-motion` support, print stylesheet, safe `localStorage` persistence with quota warnings, and full JSON circuit export/import recovery.

## Five Integrated Laboratory Features

1. **Intelligent Virtual Lab Notebook (`Notebook`):** Automatically compiles Aim, Apparatus, live circuit components & simulated telemetry, connection verification score, editable observation tables, SVG graphs, dynamic/static resistance/ripple/gain/LM35 calculation summaries, precautions, and student notes. Supports multi-session local save/restore, CSV export, and printable / browser-PDF academic reports.
2. **Fault Injection & Troubleshooting Lab (`Fault Lab`):** 11 realistic electrical fault scenarios (`Beginner`, `Intermediate`, `Advanced`) including open/short resistors, reversed diodes, open BJT terminals, swapped BJT B–C pins, leaky capacitors, missing op-amp supply rails, and heavy load collapse. Hides fault metadata on the breadboard so students must probe with DMM/CRO/PSU, manage a 2-hint budget, submit diagnoses, and view scored explanations.
3. **Component Characteristic Explorer (`Explorer`):** Independent live-MNA sweep sandbox covering 11 interactive devices (Silicon Diode `BY127`, Zener `EZ`, LED, BJT Output & Input, JFET `BFW10`, MOSFET `2N7000`, Op-Amp Transfer, RC Charge/Discharge, Capacitor Reactance $X_C$, Resistor Networks) with tunable supply/resistance/capacitance/frequency/$\beta_F$/temperature, theoretical curve overlay, and Config A vs. B pinning.
4. **Circuit Versioning & A/B Comparison (`Compare`):** Save named circuit snapshots into a local experiment timeline, highlight added/removed/modified components, wires, and instrument settings, compare live simulated currents, DMM/CRO readings, and overlaid waveforms side-by-side, and restore any prior snapshot.
5. **Personal Progress & Practice System (`Progress`):** Local mastery dashboard tracking completed labs, challenges, fault accuracy, practical exam accuracy, study streak, and active bench time; surfaces weak-area revision cards; provides 39 post-experiment quiz questions (3 per lab); and runs a **Randomised Practical Examination Simulator** with graded circuit verification, readings evaluation, and observation-based viva checks.

## Quick Start

### Prerequisites
- Node.js 18+ (verified on Node.js 22) and npm 9+

### Install Dependencies
```bash
npm install
```

### Run Development Server
```bash
npm run dev
```
Open `http://localhost:5173` in your browser.

### Typecheck, Automated Tests & Production Build
```bash
npm run typecheck
npm test
npm run build
npm run preview
```

## Deploying to Vercel

VoltBench is a zero-backend static Vite + React + TypeScript SPA with `vercel.json` pre-configured for SPA rewrites and immutable asset caching:

1. Push the repository to GitHub (see Git commands in project setup).
2. Import the repository in [Vercel](https://vercel.com/new).
3. Vercel auto-detects Vite (`npm run build` → `dist/`). No environment variables or backend services are required.
4. Click **Deploy**.

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `V` | Select / Move tool |
| `W` | Wire connection tool |
| `R` | Rotate selected component 90° |
| `Delete` / `Backspace` | Delete selected component or wire (guarded when typing/focusing buttons) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo (with single-step drag coalescing) |
| `Ctrl+K` | Open Command Palette |
| `Escape` | Cancel pending wire or close modal |
| `Shift + Drag` (Component / Bg) | Disable snap temporarily while dragging / Pan breadboard |

## Documentation

- [Changelog (v2.0 Parts A–D & 1–5)](./CHANGELOG.md)
- [Architecture Overview](./docs/ARCHITECTURE.md)
- [Electrical Simulation & Component Models](./docs/SIMULATION.md)
