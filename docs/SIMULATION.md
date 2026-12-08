# Electrical Simulation & Component Models

VoltBench implements an actual numerical circuit solver in `src/engine/solver.ts` rather than using hardcoded or lookup-table readings.

## 1. Breadboard Electrical Connectivity (`src/engine/breadboard.ts`)

An 840-tie-point breadboard is modeled using a Disjoint-Set Union (Union-Find) data structure:
- **Horizontal Power Rails (`top+`, `top-`, `bot+`, `bot-`):** All 50 holes along each rail belong to one electrical strip.
- **5-Hole Vertical Terminal Strips:** For each column `1..63`, rows `a..e` (0..4) form `strip:top:<col>` and rows `f..j` (5..9) form `strip:bot:<col>`.
- **Central IC Trench:** `strip:top:<col>` and `strip:bot:<col>` are strictly isolated so 8-pin DIP packages (`LM741`, `LM358`, `NE555`, `NI myRIO`) straddling rows `e` and `f` keep all 8 pins electrically separate.
- **Jumper Wires & Closed Switches:** Union their endpoint strips into canonical electrical nodes (`0` = GND, `1..N` = active nodes).

## 2. Modified Nodal Analysis (MNA) & Nonlinear Newton-Raphson

For a circuit with $N$ non-ground nodes and $M$ independent voltage sources, the solver assembles the $(N + M) \times (N + M)$ MNA system $A x = z$ and solves it with Gaussian elimination with partial pivoting inside a damped Newton-Raphson loop:

- **Resistors / Variable Resistors / Potentiometers / LDR / NTC:** Linear conductance stamps $G = 1/R$. LDR varies continuously from $100\text{ k}\Omega$ (0% dark) to $1\text{ k}\Omega$ (100% bright); NTC follows the Steinhart-Hart $\beta = 3950\text{ K}$ curve centered at $10\text{ k}\Omega$ at $25^\circ\text{C}$.
- **Silicon Diode (`BY127`), Zener (`EZ4.7`, `ECZ 5.6V`), LED:** $C^1$-smooth Shockley exponential diode model $I = I_s(e^{V/(n V_T)} - 1)$ with linear extension above 100 mA for guaranteed Newton convergence, plus strictly convex reverse Zener breakdown at $-V_Z$ with $r_z \approx 12\text{ }\Omega$.
- **NPN / PNP BJT (`SL100`, `BC547`, `SK100`, `BC557`):** Ebers-Moll model with forward/reverse junctions, $\beta_F$, and Early voltage ($V_A = 100\text{ V}$) accurately reproducing CE input knees, saturation ($V_{CE} < 0.5\text{ V}$), and gently sloped active-region curves.
- **N-Channel JFET (`BFW10`):** Shichman-Hodges model ($I_{DSS} = 10\text{ mA}$, $V_P = -4\text{ V}$, $\lambda = 0.015\text{ V}^{-1}$) covering cutoff, ohmic, and pinch-off saturation regions.
- **Operational Amplifier (`LM741`, `LM358`):** $2\text{ M}\Omega$ input impedance, $A_{OL} = 50{,}000$, $75\text{ }\Omega$ output impedance, and rail clamping at $V^+ - 1.5\text{ V}$ / $V^- + 1.5\text{ V}$ ($\pm 13.5\text{ V}$ on $\pm 15\text{ V}$ rails).

## 3. Backward Euler Transient Analysis

When an AC transformer (`9–0–9 V, 50 Hz`) or Function Generator is active, the solver steps 160 time samples (after a 64-step periodic warm-up) using Backward Euler companion models:
- **Capacitor:** $G_{eq} = C / \Delta t$, $I_{eq} = G_{eq} V_{prev}$
- **Inductor:** $G_{eq} = \Delta t / L$, $I_{eq} = I_{prev}$

This produces authentic time-domain CRO waveforms for HWR/FWR rectification, 470 µF capacitor filter ripple, RC Lissajous phase-shift ellipses, and IC 741 Integrator/Differentiator wave shaping.
