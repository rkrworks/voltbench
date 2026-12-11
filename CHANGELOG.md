# Changelog — VoltBench (CBIT R-26 Basic Electronics Lab)

## v2.1.0 — 3D-First Workbench, Circuit Studio, Live Diagnostics, Learn To Build & Graph Studio

### 3D-First Default & Adaptive Rendering
- Switched default landing mode to **3D Breadboard (`viewMode: '3d'`)** in light theme (`index.html`, `src/store/labStore.ts`), preserving instant switching to `Schem` and `2D`.
- Added 4 quality tiers (**Low**, **Balanced** default, **High**, **Ultra**) with live FPS monitoring that automatically steps down quality if sustained frame rate drops below 22 fps, plus WebGL context-loss handling with one-click 2D/Schematic fallback.
- Added incremental Three.js scene groups (`compGroup`, `wireGroup`, `overlayGroup`), **Focus Selected**, **Fit Board**, **Top / Front / Side / Reset** camera presets, touch pinch zoom/pan, and direct 3D drag-and-drop placement preview (green/red ghost).

### Circuit Studio, Wire Editing & Validated Inspector
- Added **Free Practice** empty-board entry in `LeftSidebar`, searchable Parts Catalogue with SVG symbol previews, pinouts, polarity badges, **Favourites**, **Recently Used**, **Duplicate**, **Copy/Paste (`Ctrl+C`/`Ctrl+V`)**, and **Focused 3D Mode**.
- Expanded wire editing in both 3D and 2D: drag orange endpoint spheres to rewire holes cleanly, drag the teal midpoint handle to adjust `wire.controlPoints` visual arch without altering electrical nets, edit wire insulation colours/labels, duplicate wires, and keep connected wires & probes attached automatically when components move or rotate (`remapWiresAndProbesForMovedComponent`).
- Expanded component Inspector with tolerance %, power rating W, capacitor voltage rating & ESR Ω, diode `Vf`, MOSFET `Vth`, op-amp open-loop gain `A_OL`, and live supply channel adjustment.

### Live Diagnostics Engine, Learn To Build, Graph Studio & 5 New Features
- **General-Purpose Live Problem Checker (`src/engine/diagnostics.ts`):** Continuously detects floating IC/component pins, disabled PSU, conflicting voltage sources, reversed electrolytic capacitors/LEDs, resistor over-wattage, invalid op-amp rails, BJT cutoff, and GND shorts—with click-to-focus and confirmation-gated suggested fixes.
- **Learn To Build (`src/components/features/LearnToBuildView.tsx` & `SchematicView.tsx`):** Replaced card-only schematic with true IEC/IEEE vector symbols + orthogonal net lines, paired side-by-side with the 3D Breadboard in a 12-step interactive curriculum sequence.
- **Graphing Studio & Advanced Graph Analyzer (`src/components/features/GraphStudioView.tsx`):** Solver-backed `V–I`, `V(t)`, `I(t)`, `Vin–Vout`, and Frequency Response plots with theoretical overlays, A/B pin comparison, Pause/Resume capture, dual cursors, linear regression (`Slope`, `R²`), parameter extraction, and CSV/SVG/PNG export.
- **Circuit Copilot (`src/engine/copilot.ts`):** Deterministic Q&A assistant diagnosing zero outputs, LEDs, transistors, op-amps, graphs, and missing connections with equations and board pin highlights.
- **Circuit Quest (`src/engine/quests.ts` & `src/components/features/CircuitQuestView.tsx`):** Graded Beginner–Advanced specification challenges with live criterion feedback.
- **Live Electrical Heatmap (`Breadboard3D.tsx` & `BreadboardCanvas.tsx`):** Switchable `Voltage`, `Current`, `Power`, and `Connectivity` overlays.
- **Shareable Circuit Projects (`src/engine/shareProject.ts` & `ShareProjectModal.tsx`):** Compressed `#project=` URL encoding, schema sanitization/validation, Read-Only preview banner, and Clone Into Workspace.
- **Verification:** `npm run typecheck`, `npm test` (**63/63 passing** across 4 test suites), and `npm run build` pass cleanly.

## v2.0.0 — 3D Models, Strict GND Enforcement, Exam Replicate Mode & Hover Explanations

### Part 1 — Upgraded 3D Models & Quality Tiers
- Replaced primitive 3D placeholder boxes in `src/components/three/Breadboard3D.tsx` with a dedicated 32-component 3D model library (`src/components/three/componentModels3D.ts`):
  - **Passive:** 4-band EIA colour-coded axial resistors, blue precision trimmer/rheostat, 3-pin rotary potentiometer, EIA-coded ceramic disc capacitor, electrolytic capacitor with silver top vent, polarity stripe and `−` badge, and copper-wound ferrite inductor.
  - **Semiconductors:** DO-41 silicon diode (`BY127`) with silver cathode band, glass Zener diode (`EZ4.7`/`ECZ 5.6V`), domed transparent 5 mm LED with live `ledBrightness` glow, photodiode, TO-92 BJT (`SL100`/`BC547`/`SK100`) with `C-B-E` pin labels, JFET (`BFW10`) with `D-S-G` labels, and MOSFET (`2N7000`).
  - **ICs & Modules:** DIP-8 `LM741`, `LM358`, and `NE555` straddling the central trench with Pin 1 notch/dot and silkscreen; `NI myRIO-1900` breakout; `HC-05` blue PCB Bluetooth module with RF shield and gold PCB antenna.
  - **Sensors, Controls, Sources & Outputs:** `LM35` (`VCC/OUT/GND`), CdS `LDR`, `NTC` thermistor bead, `SPST`/`SPDT` toggle switches, tactile push button, battery cell, bench DC supply & Function Generator banana-post taps, laminated `9-0-9 V` transformer, active buzzer, glowing lamp, and 3-bar `GND` symbol block.
- Added **Three 3D Quality Tiers** (`Low`, `Standard` default, `High`) with automatic device capability detection (`detectDefaultQuality3D()`) and a live switcher in the 3D toolbar:
  - `Low`: flat-shaded Lambert materials, low polygon counts, no shadows, DPR 1.
  - `Standard`: PBR `MeshStandardMaterial`, soft `PCFSoftShadowMap` shadows, ambient occlusion contact discs, DPR up to 1.5.
  - `High`: higher-segment geometry, procedural micro-grain normal maps, anti-aliasing, subtle board reflections, rim lighting, DPR up to 2.
- Added `ModelAssetCache` for geometry, material, and canvas-texture caching with full `.dispose()` cleanup on unmount and quality switches.
- Added damped smooth camera controls (drag to orbit, Shift/right-drag to pan, wheel to zoom), **Top / Front / Side / Reset** presets, an **Exploded View** toggle lifting components vertically off the board, and live 2D ↔ 3D sync including Replicate Mode target hole rings.

### Part 2 — Ground Pins Are GND Only
- Established a single canonical `GND` net (`node 0`) in `src/engine/breadboard.ts` and `src/engine/gnd.ts` covering bench GND, negative power rails (`top-`, `bot-`), the `ground` component, and dedicated 0 V supply/IC/sensor return pins.
- Added black `"GND"` markings on negative rails and dedicated GND pins in both 2D and 3D views, plus a distinct `⏚ GND` badge on hover.
- Blocked wiring any non-ground signal, `+V` rail, or active output into a GND terminal with the exact message:
  > `"This is a GND terminal. Connect it only to 0 V. Move this wire to a signal or supply hole."`
- Enforced wire colour rules: **GND wires are always Black (`#1e293b`)**; non-ground wires cannot be Black (automatically switched to Yellow with a notice).
- Added live solver diagnostics warning when required ground-reference pins (`LM35`, `NE555`, `LM358`, `HC-05`, `NI myRIO`, `FG`, `Xfmr CT`, `IC 741` Pin 4) are ungrounded or shorted to a live supply.

### Part 3 — Exam-Ready, Easy-to-Replicate Connections
- Created `src/engine/connectionGuide.ts` generating an ordered placement + wiring Connection Guide for all 13 CBIT R-26 experiments (and alternate presets) with human-readable hole names, wire colours, and electrical reasons.
- Added **Replicate Mode** (separate from Free Build & Guided) in `TopBar.tsx`, `RightSidebar.tsx`, `BreadboardCanvas.tsx`, and `Breadboard3D.tsx`: highlights target holes in 2D and 3D, auto-checks each completed step with a green checkmark, flags wrong connections immediately with a short hint, and requires explicit `"I know what I'm doing"` confirmation to skip a step.
- Added **"Check my wiring"** (`diffCircuitAgainstPreset`) comparing the student's circuit against the reference netlist and listing exact missing components, missing connections, and extra/wrong wires.
- Added **Exam Sheet Export** (`src/engine/examSheet.ts`) generating a self-contained printable HTML / Print-to-PDF sheet containing a labelled breadboard SVG diagram, component list with values & CBIT part numbers, wire connection table, and live-simulated expected readings.

### Part 4 — Hover Explanations for Wires & Components
- Created `src/engine/explanations.ts` and `src/components/breadboard/HoverTooltip.tsx` delivering dynamic, topology- and simulation-driven hover cards (never hardcoded per experiment):
  - **Wire Tooltip:** Connection summary, Net name, voltages at both ends, live wire current, Role (`Supply`, `Ground Return`, `Signal`, `Feedback`), 2–3 sentence plain-language "How it works", and common mistake callout.
  - **Component Tooltip:** Pin voltages (with `⏚` GND markers), live current & power, operating region, and one-line live summary.
- Supported cursor-following, viewport-clamped, non-blocking rendering in both light and dark themes, plus touch press-and-hold support.
- Added an explicit **"Show current flow"** toggle button on the breadboard toolbar matching the wire animation to the explanation.

### Part 5 — Quality, Verification & Responsive Layout
- Added `src/engine/upgrades.test.ts` (11 tests; 55/55 total passing across `solver.test.ts`, `features.test.ts`, and `upgrades.test.ts`) verifying GND blocking & black-wire rules, connection guide netlist reproduction across all 13 experiments, Replicate Mode step checking, wiring diff accuracy, Exam Sheet HTML export, and dynamic wire/component explanations.
- Upgraded `src/App.tsx` and `src/store/labStore.ts` with responsive slide-over sidebars below `1024px` so desktop and mobile widths keep all panels usable.
- Verified `npm run typecheck`, `npm test`, and `npm run build` pass with zero errors.
