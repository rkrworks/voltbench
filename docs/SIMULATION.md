# Electrical Simulation & Component Models (`v2.0.0`)

VoltBench runs an explicit Modified Nodal Analysis (MNA) numerical circuit solver in `src/engine/solver.ts` for analog and mixed-signal components, paired with deterministic behavioral telemetry for virtual NI myRIO-1900 / HC-05 interfaces in Experiments 12 and 13.

## 1. Breadboard Topology, Footprint Occupancy & Fault Injection (`src/engine/breadboard.ts`)

An 840-tie-point solderless breadboard is modeled via Disjoint-Set Union (Union-Find):
- **Horizontal Power Rails (`top+`, `top-`, `bot+`, `bot-`):** Continuous 50-hole strips split cleanly from terminal columns.
- **5-Hole Vertical Terminal Strips:** Columns `1..63` form isolated `strip:top:<col>` (`A–E`) and `strip:bot:<col>` (`F–J`) groups across the central DIP IC trench.
- **Pin Rotation, Clamping & No-Overlap Footprint Index:** `getRotatedPinOffsets`, `clampComponentAnchor`, `getComponentFootprint`, and `buildOccupancyIndex` keep every placed/dragged/rotated part within `1..63 × a..j`, enforce a 1-hole clearance box around pins, reject overlaps in both 2D and 3D views, snap library drops to the nearest free hole, and power `computeTidyLayout` while preserving wires and probes.
- **Topology Faults:** Open-circuit ground components (`faultMode === 'open'`) and open switches disconnect cleanly from netlist Node `0` or tie junctions, enabling realistic floating-ground and open-switch diagnostics.

## 2. Modified Nodal Analysis (MNA) & Nonlinear Newton-Raphson

For a circuit with $N$ non-ground nodes and $M$ independent voltage sources, the solver assembles the $(N + M) \times (N + M)$ MNA system $A x = z$ with $10^{-11}\text{ }\Omega^{-1}$ (`GMIN`) regularization and solves via Gaussian elimination with partial pivoting inside a damped Newton-Raphson loop (plus source-stepping / multi-step damping fallback):

- **Resistors / Potentiometers / LDR / NTC / Fault Modes:** Linear conductance stamps $G = 1/R$ (`short` faults clamp to `0.05 Ω`, `open` faults stamp zero conductance). LDR varies from `100 kΩ` (0% dark) to `1 kΩ` (100% bright); NTC follows the Steinhart-Hart $\beta = 3950\text{ K}$ curve referenced to `10 kΩ` at `25 °C`.
- **Silicon Diode (`BY127`), Zener (`EZ4.7`, `ECZ 5.6V`), LED:** $C^1$-smooth Shockley forward exponential model $I = I_s(e^{V/(n V_T)} - 1)$ linearized smoothly above `100 mA`, plus strictly passive reverse Zener breakdown at $-V_Z$ ($r_z \approx 12\text{ }\Omega$, omitting spurious $-1$ offset near $V = 0$ so open-anode zero-bias Zeners remain strictly zero-current). Supports `reversed`, `open`, `short`, and `leaky` fault modes.
- **NPN / PNP BJT (`SL100`, `BC547`, `SK100`, `BC557`):** Shared `evalBjtEbersMoll` evaluator computes both forward and reverse junctions, Early voltage ($V_A = 100\text{ V}$), saturation limiting, and `IB > 200 µA` over-drive warnings. Supports `open_base`, `open_collector`, `open_emitter`, and `swapped_bc` faults identically in stamping and telemetry.
- **N-Channel JFET (`BFW10`) & MOSFET (`2N7000`):** Shared `evalJfetChannel` (Shichman-Hodges: $I_{DSS} = 10\text{ mA}$, $V_P = -4\text{ V}$, $\lambda = 0.015\text{ V}^{-1}$) and `evalMosfetChannel` (Level-1 square-law: $V_{th} = 2.0\text{ V}$, $k_n = 0.015\text{ A/V}^2$, $\lambda = 0.02\text{ V}^{-1}$) across cutoff, ohmic/triode, and saturation regions.
- **Operational Amplifier (`LM741`, `LM358`):** Differential $2\text{ M}\Omega$ input stage, $A_{OL} = 50{,}000$, $75\text{ }\Omega$ output stage, external connectivity verification (`nodeExternalConnections`), KCL-balanced supply rail current return, and smooth $C^1$ saturation (`V+ - 1.5 V` / `V- + 1.5 V` on `LM741`; `V- + 0.05 V` single-supply low swing on `LM358`).
- **NE555 Timer IC (`ic_555`):** Mixed-signal model with internal `5 kΩ` / `10 kΩ` reference divider (`CTRL` at $\frac{2}{3} V_{CC}$), stepped transient SR latch (`TRIG < ½ Vctrl`, `THRES ≥ Vctrl`, `RESET < 0.7 V`), push-pull `OUT`, and open-collector `DISCH` (`~12 Ω` low) supporting both astable and monostable RC oscillation.
- **Sensors & Outputs (`LM35`, `HC-05`, `Buzzer`, `Lamp`):** `LM35` outputs `10 mV/°C` strictly when `VCC - GND ≥ 4.0 V` (clamping to `0 V` and emitting an under-voltage warning otherwise). `HC-05` models a nominal `250 Ω` quiescent supply load across `VCC`/`GND` alongside virtual UART logging in Exp 13.

## 3. Backward Euler Transient Analysis & Instruments

- **Time-Domain Stepping:** Companion conductances $G_{eq} = C / \Delta t$ and $G_{eq} = \Delta t / L$ step across full integer AC cycles scaled by `cro.timePerDivMs` and source period.
- **Oscilloscope (CRO):** Supports rising-edge trigger alignment, `DC` / `AC` / `GND` coupling, `Vpp` / `Vdc` / `Vrms` / `Ripple Factor`, `0°–180°` correlation-aware phase shift (covering both RC quadrant phase and 180° center-tap transformers), and simulated NE555 frequency detection.
- **Digital Multimeter (DMM):**
  - `DCV`: Live nodal potential difference $(V_{red} - V_{black})$.
  - `ACV`: Exact AC-coupled RMS computed strictly across `redProbe` and `blackProbe` over full AC periods, completely independent of CRO settings.
  - `DCA` / `ACA`: Low-burden `0.1 Ω` shunt supporting any series element (diodes, BJTs, resistors, inductors) with explicit `not in series path` warnings when placed on same-node or unwired holes.
  - `OHM` / `CONT`: Isolated passive resistive network solver (`solveNetworkEquivalentResistance`, `potentiometer` default wiper `0.5`).
  - `DIODE`: Solves operating-point or `1 mA` junction drop dynamically via `evalDiodeIV` (`LED` per colour `LED_VF_MAP`, Si/Zener, and B–E / B–C BJT junctions).
