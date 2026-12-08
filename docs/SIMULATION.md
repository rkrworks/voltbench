# Electrical Simulation & Component Models (`v2.0.0`)

VoltBench runs an authentic numerical circuit solver (`src/engine/solver.ts`) with zero hardcoded or lookup-table measurement results.

## 1. Breadboard Topology & Fault Injection (`src/engine/breadboard.ts`)

An 840-tie-point solderless breadboard is modeled via Disjoint-Set Union (Union-Find):
- **Horizontal Power Rails (`top+`, `top-`, `bot+`, `bot-`):** Continuous 50-hole strips split cleanly from terminal columns.
- **5-Hole Vertical Terminal Strips:** Columns `1..63` form isolated `strip:top:<col>` (`A–E`) and `strip:bot:<col>` (`F–J`) groups across the central DIP IC trench.
- **Pin Rotation & Boundary Clamping:** `getRotatedPinOffsets` computes rotated pin offsets, and `clampComponentAnchor` restricts every placed/dragged component anchor so all pins remain strictly inside valid `(col 0..62, row 0..9)` holes without collapsing onto a single column or row.
- **Topology Faults:** Open-circuit ground components (`faultMode === 'open'`) and open switches disconnect cleanly from netlist Node `0` or tie junctions, enabling realistic floating-ground and open-switch diagnostics.

## 2. Modified Nodal Analysis (MNA) & Nonlinear Newton-Raphson

For a circuit with $N$ non-ground nodes and $M$ independent voltage sources, the solver assembles the $(N + M) \times (N + M)$ MNA system $A x = z$ with $10^{-11}\text{ }\Omega^{-1}$ (`GMIN`) regularization and solves via Gaussian elimination with partial pivoting inside a damped Newton-Raphson loop (plus source-stepping / multi-step damping fallback):

- **Resistors / Potentiometers / LDR / NTC / Fault Modes:** Linear conductance stamps $G = 1/R$ (`short` faults clamp to `0.05 Ω`, `open` faults stamp zero conductance). LDR varies from `100 kΩ` (0% dark) to `1 kΩ` (100% bright); NTC follows the Steinhart-Hart $\beta = 3950\text{ K}$ curve referenced to `10 kΩ` at `25 °C`.
- **Silicon Diode (`BY127`), Zener (`EZ4.7`, `ECZ 5.6V`), LED:** $C^1$-smooth Shockley forward exponential model $I = I_s(e^{V/(n V_T)} - 1)$ linearized smoothly above `100 mA`, plus strictly passive reverse Zener breakdown at $-V_Z$ ($r_z \approx 12\text{ }\Omega$, omitting spurious $-1$ offset near $V = 0$ so open-anode zero-bias Zeners remain strictly zero-current). Supports `reversed`, `open`, `short`, and `leaky` fault modes.
- **NPN / PNP BJT (`SL100`, `BC547`, `SK100`, `BC557`):** Ebers-Moll transport equations with Early voltage ($V_A = 100\text{ V}$) and symmetric positive reverse Jacobian clamping (`gRevExtra = Math.max(0, gR - gR / betaR)`). Supports `open_base`, `open_collector`, `open_emitter`, and `swapped_bc` faults across both `solveCircuitStep` and per-component branch telemetry.
- **N-Channel JFET (`BFW10`) & MOSFET (`2N7000`):** Shichman-Hodges JFET ($I_{DSS} = 10\text{ mA}$, $V_P = -4\text{ V}$, $\lambda = 0.015\text{ V}^{-1}$) and Level-1 Enhancement MOSFET models covering cutoff, ohmic, and saturation regions.
- **Operational Amplifier (`LM741`, `LM358`):** Differential $2\text{ M}\Omega$ input stage, $A_{OL} = 50{,}000$, $75\text{ }\Omega$ output stage, external connectivity verification (`nodeExternalConnections`) to prevent floating-rail current pumping when `V+` or `V-` is disconnected, KCL-balanced supply rail current return, and smooth $C^1$ saturation (`V+ - 1.5 V` / `V- + 1.5 V` on `LM741`; `V- + 0.05 V` single-supply low swing on `LM358`).
- **Temperature Sensor (`LM35`):** Outputs `10 mV/°C` when `VCC >= 3.0 V` and `GND` is referenced; enters high-Z unpowered state otherwise.

## 3. Backward Euler Transient Analysis & Instruments

- **Time-Domain Stepping:** Companion conductances $G_{eq} = C / \Delta t$ (capacitors, including leaky fault shunt) and $G_{eq} = \Delta t / L$ (inductors) run across dynamic time steps determined by `cro.timePerDivMs` (default `5 ms/div` across 10 divisions = `50 ms`, with periodic warm-up when AC sources are active).
- **Oscilloscope (CRO):** Supports rising-edge trigger alignment, `DC` / `AC` (DC-mean-subtracted) / `GND` input coupling, `Vpp` / `Vdc` / `Vrms` / `Ripple Factor (r)` / frequency / Lissajous X–Y phase shift.
- **Digital Multimeter (DMM):**
  - `DCV`: Live nodal potential difference $(V_{red} - V_{black})$.
  - `ACV`: Exact AC-coupled RMS computed over the transient cycle ($\sqrt{\text{mean}((v(t) - \bar{v})^2)}$).
  - `DCA` / `ACA`: Low-burden `0.1 Ω` in-circuit shunt measurement when connected to valid circuit nodes, returning DC or RMS current.
  - `OHM` / `CONT`: Isolated passive resistive network solver (`solveNetworkEquivalentResistance`) using unit `1 A` test-current injection across the probed node pair with semiconductor junctions inactive so parallel/series resistor networks and potentiometers measure true $R_{eq}$.
