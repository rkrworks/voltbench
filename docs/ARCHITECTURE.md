# VoltBench Architecture (`v2.0.0`)

## Directory Structure

```text
voltbench/
├── index.html                  # SPA entry document (Inter + JetBrains Mono)
├── vercel.json                 # Vercel SPA rewrites & immutable asset caching
├── vite.config.ts              # Vite 5 + Vitest + manualChunks code splitting
├── tailwind.config.js          # Engineering Slate + Precision Teal theme tokens
├── public/
│   └── favicon.svg
└── src/
    ├── engine/
    │   ├── types.ts            # Domain types: breadboard, faults, MNA solver, 5 features
    │   ├── breadboard.ts       # 840-point Union-Find netlist, footprint occupancy, tidy & bounds
    │   ├── colorCode.ts        # EIA 4-band resistor & 3-digit cap/inductor codecs
    │   ├── solver.ts           # MNA + damped Newton-Raphson + Backward Euler + NE555 + DMM/CRO
    │   ├── verifier.ts         # Smart circuit verification & 6 graded challenges
    │   ├── notebook.ts         # Feature 1: Lab notebook aggregation & derived formulas
    │   ├── faultLab.ts         # Feature 2: 11 fault scenarios, preset builder & grading
    │   ├── explorer.ts         # Feature 3: 11 live MNA component sweep engines
    │   ├── versioning.ts       # Feature 4: Snapshot diffing + JSON circuit backup/restore
    │   ├── progress.ts         # Feature 5: Streaks, weak areas & Practical Exam simulator
    │   ├── solver.test.ts      # 14 core electrical & 13-lab verification tests
    │   └── features.test.ts    # 30 Part A–C, footprint/drag/tidy, CRUD, DMM & Feature 1–5 tests
    ├── data/
    │   ├── components.ts       # 32 electronic components with pinouts & CBIT parts
    │   ├── experiments.ts      # Complete 13-experiment CBIT R-26 database + altPresets
    │   └── quizzes.ts          # 39 post-experiment MCQs (3 per CBIT R-26 lab)
    ├── store/
    │   └── labStore.ts         # Zustand state, drag-coalesced undo/redo, persistence
    ├── styles/
    │   └── index.css           # Accessible light/dark tokens, print stylesheet, reduced-motion
    └── components/
        ├── layout/TopBar.tsx
        ├── breadboard/
        │   ├── BreadboardCanvas.tsx   # Memoized 840-pt SVG breadboard w/ pointer capture
        │   └── SchematicView.tsx      # Memoized netlist & branch telemetry view
        ├── three/
        │   └── Breadboard3D.tsx       # Lazy Three.js 3D view w/ disposal & theme sync
        ├── instruments/
        │   └── InstrumentsPanel.tsx   # DMM (DCV/ACV/DCA/ACA/OHM), CRO, PSU, FG, myRIO
        ├── panels/
        │   ├── LeftSidebar.tsx        # 13 Labs, Component Library, Practice & JSON I/O
        │   ├── RightSidebar.tsx       # Bench, Inspector (fault-safe), Lab Guide & Exam submit
        │   └── BottomPanel.tsx        # Editable Observations, Auto-Sweep, SVG Graph, Diagnostics
        ├── features/
        │   ├── LabNotebookView.tsx           # Feature 1 UI (print/PDF & CSV export)
        │   ├── FaultLabView.tsx              # Feature 2 UI (scenario bank, hints, grader)
        │   ├── CharacteristicExplorerView.tsx # Feature 3 UI (live sweeps + A/B overlay)
        │   ├── ComparisonView.tsx            # Feature 4 UI (timeline, CRO & table diff)
        │   └── ProgressDashboardView.tsx     # Feature 5 UI (mastery, quizzes, exams)
        └── modals/CommandPalette.tsx         # Ctrl+K quick command & jump palette
```

## Key Architectural Principles

1. **Single Source of Truth:** 2D SVG Breadboard (`BreadboardCanvas`), Netlist Schematic (`SchematicView`), and 3D Three.js View (`Breadboard3D`) subscribe to `useLabStore` and share the identical breadboard component/wire array and `SimulationResult`.
2. **Code-Split Feature Views & 3D Engine:** `Breadboard3D`, `three`, and all five feature modules (`LabNotebookView`, `FaultLabView`, `CharacteristicExplorerView`, `ComparisonView`, `ProgressDashboardView`) are loaded via `React.lazy` into dedicated Vite chunks so initial workspace loads remain lean (`~90 kB` gzipped core bundle + split chunks).
3. **Drag-Coalesced History & Safe Storage:** `beginComponentDrag` snapshots undo history once per pointer gesture rather than pushing per-pixel mouse movements; `safeSaveJson` handles `localStorage` quota exceptions gracefully via user-visible warning toasts, backed by full JSON circuit export/import recovery (`serializeCircuitExport` / `parseImportedCircuitJson`).
4. **Honest Fault Simulation & Educational Transparency:** During active Fault Lab sessions, Inspector controls and on-board badges mask injected `faultMode` values so students must diagnose faults electrically using DMM/CRO probes. All simulated telemetry is labeled `[SIMULATED]`.
