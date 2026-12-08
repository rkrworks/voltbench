# VoltBench Architecture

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
    │   ├── types.ts            # Domain types for breadboard, MNA solver, experiments
    │   ├── breadboard.ts       # 840-point topology & Union-Find netlist builder
    │   ├── colorCode.ts        # EIA 4-band resistor & 3-digit cap/inductor codecs
    │   ├── solver.ts           # MNA + damped Newton-Raphson + Backward Euler solver
    │   ├── verifier.ts         # Smart circuit verification & 6 graded challenges
    │   └── solver.test.ts      # 14 unit & integration tests across all 13 labs
    ├── data/
    │   ├── components.ts       # 32 electronic components with pinouts & CBIT parts
    │   └── experiments.ts      # Complete 13-experiment CBIT R-26 database
    ├── store/
    │   └── labStore.ts         # Zustand state, undo/redo, live simulation, persistence
    └── components/
        ├── layout/TopBar.tsx
        ├── breadboard/
        │   ├── BreadboardCanvas.tsx   # Interactive 2D SVG 840-point breadboard
        │   └── SchematicView.tsx      # Live netlist & branch telemetry view
        ├── three/
        │   └── Breadboard3D.tsx       # Lazy-loaded Three.js 3D view (shared store)
        ├── instruments/
        │   └── InstrumentsPanel.tsx   # DMM, CRO (X-Y), DC PSU, FG, Virtual myRIO
        ├── panels/
        │   ├── LeftSidebar.tsx        # 13 Labs, Component Library, Practice/Saved
        │   ├── RightSidebar.tsx       # Bench, Inspector, Lab Guide & Learn Mode
        │   └── BottomPanel.tsx        # Observations, Auto-Sweep, Graph Plotter, Console
        └── modals/CommandPalette.tsx  # Ctrl+K command palette
```

## Key Design Decisions

1. **Single Source of Truth:** 2D SVG Breadboard, Schematic View, and 3D Three.js View all subscribe to `useLabStore`. Any edit in one view immediately updates the electrical netlist, MNA simulation, and all other views.
2. **Performance & Code Splitting:** `Breadboard3D.tsx` and `three` (~121 kB gzipped) are lazy-loaded via `React.lazy` and split into a dedicated Vite chunk so initial 2D workspace loads stay fast (~66 kB gzipped main bundle) even on integrated-graphics student laptops.
3. **Curriculum Separation:** Source-derived CBIT instructions (`aim`, `apparatus`, `procedure`, `formulas`, `precautions`, `errataNote`) are stored cleanly separate from optional `learnNotes` explanations inside `src/data/experiments.ts`.
