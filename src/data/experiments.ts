import { ExperimentRecord } from '../engine/types';

export const EXPERIMENTS: ExperimentRecord[] = [
  // =========================================================================
  // EXPERIMENT 1: Study of Electronic Components
  // =========================================================================
  {
    id: 'exp-1',
    number: '1',
    sourcePages: 'Pages 4–18',
    title: 'Study of Electronic Components',
    shortTitle: 'Study of Components',
    category: 'Foundations',
    aim: 'To identify passive and active electronic components (resistors, capacitors, inductors, diodes, transistors, switches, transducers, and measuring instruments), determine component values using standard EIA colour-coding and alphanumeric marking schemes, understand standard circuit symbols, and learn the internal terminal connections of a solderless breadboard.',
    apparatus: [
      'Carbon / metal film resistors (assorted 4-band, 1/4 W, ±5% / ±1%) — 10 Nos.',
      'Ceramic disc & aluminium electrolytic capacitors (10 pF – 1000 µF) — 6 Nos.',
      'Moulded / axial inductors (4-band & 3-digit text marked, µH – mH) — 4 Nos.',
      'Semiconductors: BY127 (Si), EZ4.7 (Zener), LED, SL100, BC547, BFW10 — 1 set',
      'Solderless Breadboard (840 tie-points, 0.1" / 2.54 mm pitch) — 1 No.',
      'Sensors & Switches: LDR, NTC Thermistor, SPST/SPDT — 1 set',
    ],
    requiredComponents: [
      'resistor',
      'capacitor_ceramic',
      'capacitor_electrolytic',
      'inductor',
      'diode_si',
      'bjt_npn',
      'opamp_741',
    ],
    procedure: [
      'Inspect the 840 tie-point breadboard: hover over any hole to verify horizontal power rail continuity, 5-hole vertical terminal strips, and central IC trench isolation.',
      'Click each resistor on the breadboard to inspect its 4-band EIA colour code (BBROYGBVGW: Black=0 to White=9) and record the decoded value.',
      'Inspect the 3-digit ceramic disc capacitor code (e.g., 104 = 10 × 10⁴ pF = 0.1 µF) and the electrolytic capacitor body value & polarity stripe.',
      'Decode the 3-digit inductor marking (e.g., 223K = 22 × 10³ µH = 22 mH ±10%).',
      'Verify DIP-8 IC placement (LM741) straddling the central isolation gap with Pin 1 notch to the left.',
    ],
    formulas: [
      { label: '4-Band Resistor', expression: 'R = (10d₁ + d₂) × 10^(d₃) ± T% (Ω)' },
      { label: '3-Digit Ceramic Cap', expression: 'C = (10d₁ + d₂) × 10^(d₃) pF' },
      { label: '3-Digit Inductor', expression: 'L = (10d₁ + d₂) × 10^(d₃) µH' },
    ],
    precautions: [
      'Always read resistor colour bands starting from the end opposite the gold/silver tolerance band.',
      'Verify the cathode (−) polarity stripe on aluminium electrolytic capacitors before powering a circuit.',
      'Insert DIP ICs straddling the central breadboard channel so opposite pins are never shorted.',
      'Do not confuse ceramic capacitor base units (pF) with inductor base units (µH).',
    ],
    expectedTrend: 'Multiplier Band ↑ ⇒ Value ↑ (×10 per step) | Base Units: R = Ω, Ceramic C = pF, L = µH',
    expectedGraphDescription: 'No plot required. Verify breadboard bus continuity and colour-code decoding.',
    resultTemplate:
      'Passive and active electronic components (resistors, capacitors, inductors, semiconductors, and breadboard buses) were successfully identified and decoded using standard EIA colour codes and IEEE/IEC symbols.',
    learnNotes: {
      whyConnections:
        'A solderless breadboard links holes in vertical groups of 5 on each side of the central channel, allowing multiple component leads and wires to share a node without soldering.',
      instrumentPlacement:
        'Use the DMM in Continuity (♪) mode across breadboard holes to verify which rails and strips are internally joined.',
      parameterSensitivity:
        'Changing Band 3 by one colour step multiplies the resistance by 10× (e.g., Red ×100 → Orange ×1k → Yellow ×10k).',
      polarityReversal:
        'Fixed resistors and ceramic capacitors are non-polarized, whereas electrolytic capacitors, diodes, LEDs, and ICs are strictly polarized.',
      graphShapeReason:
        'EIA colour coding is logarithmic (base-10 exponent in Band 3), spanning 7+ orders of magnitude with just four bands.',
    },
    observationTables: [
      {
        id: 't1-1',
        title: 'Table 1.1: Resistor Colour Code Identification',
        columns: [
          { key: 'label', label: 'Component' },
          { key: 'bands', label: 'Colour Bands' },
          { key: 'value', label: 'Decoded Value (Ω)' },
          { key: 'tolerance', label: 'Tolerance' },
        ],
      },
    ],
    guidedSteps: [
      {
        id: 'g1-1',
        title: 'Inspect Breadboard Strips',
        instruction: 'Hover over hole A10 and F10 to observe the 5-hole vertical strips separated by the central IC trench.',
        purpose: 'Confirms internal electrical topology before wiring any circuit.',
        targetHoles: ['c10r0', 'c10r5'],
      },
      {
        id: 'g1-2',
        title: 'Decode 4-Band Resistors',
        instruction: 'Click R1 (1 kΩ) and R2 (10 kΩ) to inspect their live EIA colour bands in the Inspector.',
        purpose: 'Teaches reading BBROYGBVGW bands from left to right.',
        targetComponentType: 'resistor',
      },
      {
        id: 'g1-3',
        title: 'Check DIP-8 IC Placement',
        instruction: 'Inspect U1 (LM741) straddling rows E and F so Pins 1–4 and 5–8 remain electrically isolated.',
        purpose: 'Prevents shorting opposite IC pins on a breadboard.',
        targetComponentType: 'opamp_741',
      },
    ],
    preset: {
      components: [
        { id: 'c-r1', type: 'resistor', label: 'R1', col: 8, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-r2', type: 'resistor', label: 'R2', col: 15, row: 2, rotation: 0, props: { resistance: 10000 } },
        { id: 'c-r3', type: 'resistor', label: 'R3', col: 22, row: 2, rotation: 0, props: { resistance: 4700 } },
        { id: 'c-c1', type: 'capacitor_ceramic', label: 'C1', col: 30, row: 2, rotation: 0, props: { capacitance: 1e-7 } },
        { id: 'c-c2', type: 'capacitor_electrolytic', label: 'C2', col: 36, row: 2, rotation: 0, props: { capacitance: 470e-6 } },
        { id: 'c-l1', type: 'inductor', label: 'L1', col: 42, row: 2, rotation: 0, props: { inductance: 22e-3 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1', col: 10, row: 7, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-q1', type: 'bjt_npn', label: 'Q1', col: 20, row: 7, rotation: 0, props: { beta: 110, partNumber: 'SL100' } },
        { id: 'c-u1', type: 'opamp_741', label: 'U1', col: 32, row: 4, rotation: 0, props: { partNumber: 'LM741' } },
      ],
      wires: [],
      powerSupply: { enabled: false },
      dmm: { mode: 'OHM', redProbe: 'c8r3', blackProbe: 'c12r3' },
    },
  },

  // =========================================================================
  // EXPERIMENT 2: Testing of All Electronic Components using Multimeter
  // =========================================================================
  {
    id: 'exp-2',
    number: '2',
    sourcePages: 'Pages 19–25',
    title: 'Testing of All Electronic Components using Multimeter',
    shortTitle: 'Multimeter Testing',
    category: 'Foundations',
    aim: 'To test, measure, and verify the working condition (good, open, or shorted) of resistors, capacitors, inductors, PN junction diodes, Zener diodes, and NPN/PNP bipolar junction transistors using a Digital Multimeter (DMM).',
    apparatus: [
      'Digital Multimeter (DMM) with Ω, Cx, Lx, Diode test modes — 1 No.',
      'Resistors: 220 Ω, 1 kΩ, 4.7 kΩ, 10 kΩ, 100 kΩ (1/4 W) — 5 Nos.',
      'Capacitors: 0.01 µF, 0.1 µF, 10 µF, 100 µF, 470 µF — 5 Nos.',
      'Inductors: 100 µH, 1 mH, 4.7 mH, 10 mH, 22 mH — 5 Nos.',
      'Silicon PN Diode (BY127) & Zener Diode (EZ4.7) — 1 each',
      'NPN & PNP Transistors: SL100/BC547 (NPN), SK100/BC557 (PNP) — 1 each',
    ],
    requiredComponents: ['resistor', 'capacitor_electrolytic', 'inductor', 'diode_si', 'diode_zener', 'bjt_npn', 'bjt_pnp'],
    procedure: [
      'Ensure the DC power supply is switched OFF and all devices under test (DUT) are isolated on the breadboard.',
      'Select Ω mode on the DMM and place Red & Black probes across each resistor to verify resistance against its colour code.',
      'Select CAP (Cx) and IND (Lx) modes to measure the ceramic/electrolytic capacitors and axial inductor.',
      'Select DIODE mode: probe BY127 & EZ4.7 forward (Red → Anode, Black → Cathode ≈ 0.67 V) and reverse (Red → Cathode, Black → Anode = OL).',
      'For NPN BJT (SL100), place Red probe on Base (B) and Black on Emitter (E) then Collector (C) (both ≈ 0.66 V); reverse probes and C–E should read OL.',
      'For PNP BJT (SK100), place Black probe on Base (B) and Red on E/C (both ≈ 0.66 V); all other pairs read OL.',
    ],
    formulas: [{ label: 'Percentage Error', expression: '% Error = [(X_measured − X_rated) / X_rated] × 100%' }],
    precautions: [
      'Always de-energize the circuit and isolate at least one lead before measuring Ω, Cx, Lx, or Diode drop.',
      'Discharge electrolytic capacitors before connecting to the DMM.',
      'Never measure resistance or diode drop on a live powered circuit.',
    ],
    expectedTrend: 'Good Passives → Rated ± Tolerance | Good Si/Zener Diode: Fwd ≈ 0.67 V, Rev = OL | Good BJT: B–E & B–C ≈ 0.66 V, C–E = OL',
    expectedGraphDescription: 'No graph required. Record exact DMM LCD readings and OL states.',
    resultTemplate:
      'All given electronic components (resistors, capacitors, inductors, PN diode, Zener diode, and NPN/PNP transistors) were tested using the DMM and verified.',
    errataNote:
      'Source Manual p.25 Erratum Corrected: The observation table for NPN/PNP Transistor testing mistakenly reused diode Anode/Cathode headers. Restored to proper 6-pair B–E, B–C, E–B, C–B, C–E, E–C junction tests.',
    learnNotes: {
      whyConnections: 'Testing components isolated on separate breadboard strips prevents parallel circuit paths from corrupting the DMM reading.',
      instrumentPlacement: 'In Diode mode, the DMM injects ~1 mA from Red (+) to Black (−) and displays the resulting junction voltage drop.',
      parameterSensitivity: 'In a healthy BJT, V_BE is slightly higher than V_BC by ~10–15 mV because the emitter is more heavily doped than the collector.',
      polarityReversal: 'Reversing probes on a healthy diode shows OL (open loop); 0.000 V in both directions indicates a shorted junction.',
      graphShapeReason: 'Zener EZ4.7 reads OL in reverse during DMM diode test because the meter open-circuit test voltage (~2.5 V) is below Vz = 4.7 V.',
    },
    observationTables: [
      {
        id: 't2-1',
        title: 'Table 2.1–2.5: DMM Component & Junction Test Log',
        columns: [
          { key: 'device', label: 'Device / Junction' },
          { key: 'mode', label: 'DMM Mode' },
          { key: 'reading', label: 'Observed Reading' },
          { key: 'status', label: 'Condition' },
        ],
      },
    ],
    guidedSteps: [
      {
        id: 'g2-1',
        title: 'Verify Power is OFF',
        instruction: 'Keep the DC Power Supply OFF while testing isolated components.',
        purpose: 'Protects the DMM and prevents circuit voltage from distorting Ω/Diode measurements.',
      },
      {
        id: 'g2-2',
        title: 'Test Silicon Diode BY127',
        instruction: 'Set DMM to DIODE mode. Red probe on Anode (C22), Black on Cathode (C26) → reads ~0.674 V. Swap probes → reads OL.',
        purpose: 'Verifies unidirectional PN junction conduction.',
        targetHoles: ['c22r3', 'c26r3'],
      },
      {
        id: 'g2-3',
        title: 'Test NPN BJT SL100 Junctions',
        instruction: 'Keep DIODE mode. Place Red on Base (C35) and Black on Emitter (C36) → ~0.672 V, then Black on Collector (C34) → ~0.658 V.',
        purpose: 'Confirms both internal PN junctions of an NPN transistor are intact.',
        targetHoles: ['c35r3', 'c36r3'],
      },
    ],
    preset: {
      components: [
        { id: 'c-r1', type: 'resistor', label: 'R1 (1kΩ)', col: 8, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-c1', type: 'capacitor_electrolytic', label: 'C1 (10µF)', col: 16, row: 2, rotation: 0, props: { capacitance: 10e-6 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 22, row: 2, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-z1', type: 'diode_zener', label: 'Z1 (EZ4.7)', col: 29, row: 2, rotation: 0, props: { vz: 4.7, partNumber: 'EZ4.7' } },
        { id: 'c-q1', type: 'bjt_npn', label: 'Q1 (SL100)', col: 37, row: 2, rotation: 0, props: { beta: 110, partNumber: 'SL100' } },
        { id: 'c-q2', type: 'bjt_pnp', label: 'Q2 (SK100)', col: 44, row: 2, rotation: 0, props: { beta: 100, partNumber: 'SK100' } },
        { id: 'c-l1', type: 'inductor', label: 'L1 (10mH)', col: 50, row: 2, rotation: 0, props: { inductance: 10e-3 } },
      ],
      wires: [],
      powerSupply: { enabled: false },
      dmm: { mode: 'DIODE', redProbe: 'c22r3', blackProbe: 'c26r3' },
    },
  },

  // =========================================================================
  // EXPERIMENT 3: V-I Characteristics of Silicon and Zener Diodes
  // =========================================================================
  {
    id: 'exp-3',
    number: '3',
    sourcePages: 'Pages 26–32',
    title: 'V–I Characteristics of Silicon and Zener Diodes',
    shortTitle: 'Si & Zener V–I',
    category: 'Diodes',
    aim: 'To obtain the forward and reverse V–I characteristics of a Silicon PN junction diode (BY127) and a Zener diode (EZ4.7), determine the cut-in (knee) voltage and Zener breakdown voltage, and calculate the static (DC) and dynamic (AC) resistances.',
    apparatus: [
      'Regulated DC Power Supply (0–30 V, 1 A variable) — 1 No.',
      'Current-Limiting Resistor Rs / Rd (1 kΩ, 1/2 W) — 1 No.',
      'Silicon PN Junction Diode (BY127) — 1 No.',
      'Zener Diode (EZ4.7, Vz ≈ 4.7 V) — 1 No.',
      'DC Ammeters (0–20 mA, 0–20 µA) & Voltmeters (0–1 V, 0–10 V, 0–30 V)',
      'Breadboard & Connecting Wires — 1 set',
    ],
    requiredComponents: ['dc_supply_tap', 'resistor', 'diode_si', 'diode_zener', 'ground'],
    procedure: [
      'Connect the Silicon Diode (BY127) in forward bias in series with Rs = 1 kΩ and the 0–30 V DC supply (Ch A).',
      'Set Ch A voltage starting from 0 V and increase gradually in steps (0.1 V → 0.5 V → 0.7 V → 1 V → 15 V).',
      'Record diode voltage Vf (across D1) and forward current If (mA) into the observation table at each step, or click Auto-Sweep.',
      'Switch to the Zener Reverse Breakdown preset (EZ4.7 reverse-biased with Rd = 1 kΩ) and vary Vs from 0 V to 15 V.',
      'Plot If vs Vf and Iz vs Vz, locate the cut-in knee (~0.7 V) and breakdown voltage (~4.7 V), and compute R_static and r_dynamic.',
    ],
    formulas: [
      { label: 'Static (DC) Resistance', expression: 'R_static = V / I (Ω)' },
      { label: 'Dynamic (AC) Resistance', expression: 'r_dynamic = ΔV / ΔI = (V₂ − V₁) / (I₂ − I₁) (Ω)' },
    ],
    precautions: [
      'Always include the 1 kΩ series current-limiting resistor to prevent diode burnout.',
      'Connect the voltmeter strictly in parallel with the diode and ammeter in series.',
      'Keep If and Iz ≤ 20 mA during laboratory measurements.',
    ],
    expectedTrend: 'Si Fwd: Vf ↑ ⇒ If ≈ 0 then ↑↑ sharply after ~0.65 V | Zener Rev: Vz clamps near ~4.7 V while Iz ↑↑',
    expectedGraphDescription: '1st Quadrant exponential hockey-stick knee at ~0.7 V; 3rd Quadrant sharp Zener knee at −4.7 V.',
    resultTemplate:
      'Forward and reverse V–I characteristics of BY127 and EZ4.7 were obtained. Si cut-in Vγ ≈ 0.68 V; Zener breakdown Vz ≈ 4.7 V.',
    errataNote:
      'Source Manual p.30 Erratum Corrected: Zener reverse circuit diagram showed a 0–1 V voltmeter (corrected to 0–10 V / 0–30 V). Forward procedure typo "Vf vs Ir" corrected to "Vf vs If".',
    learnNotes: {
      whyConnections: 'The 1 kΩ resistor drops excess supply voltage (Vs − Vf) so current rises safely rather than spiking destructively past 0.7 V.',
      instrumentPlacement: 'Place DMM Red on diode Anode and Black on Cathode (in DCV mode) to measure Vf directly across the junction.',
      parameterSensitivity: 'Increasing Rs from 1 kΩ to 2.2 kΩ halves the maximum current at a given Vs without changing the diode knee voltage Vγ.',
      polarityReversal: 'Reversing BY127 puts it into reverse bias (~nA–µA leakage). Reversing EZ4.7 activates Zener breakdown at 4.7 V.',
      graphShapeReason: 'Shockley’s equation I = Is(e^(V/nVt) − 1) produces flat zero current below the 0.65 V silicon barrier followed by steep exponential conduction.',
    },
    observationTables: [
      {
        id: 't3-1',
        title: 'Table 3.1: Diode V–I Characteristics (Live Simulation)',
        columns: [
          { key: 'vs', label: 'Supply Vs', unit: 'V' },
          { key: 'vd', label: 'Diode Vd', unit: 'V' },
          { key: 'id_ma', label: 'Current Id', unit: 'mA' },
          { key: 'r_static', label: 'R_static', unit: 'Ω' },
        ],
        xAxisKey: 'vd',
        yAxisKeys: ['id_ma'],
        xLabel: 'Diode Voltage V (V)',
        yLabel: 'Diode Current I (mA)',
      },
    ],
    guidedSteps: [
      {
        id: 'g3-1',
        title: 'Place 1 kΩ Current-Limiting Resistor',
        instruction: 'Connect Rs (1 kΩ) between the DC Supply (+) rail and column 22.',
        purpose: 'Limits diode current to safe levels (< 20 mA) once the diode turns ON.',
        targetComponentType: 'resistor',
        targetHoles: ['c18r2', 'c22r2'],
      },
      {
        id: 'g3-2',
        title: 'Insert BY127 Diode (Forward Bias)',
        instruction: 'Place D1 (BY127) with Anode at column 22 and Cathode at column 26, then wire Cathode to GND.',
        purpose: 'Forward biases the PN junction so current flows Anode → Cathode.',
        targetComponentType: 'diode_si',
        targetHoles: ['c22r3', 'c26r3'],
      },
      {
        id: 'g3-3',
        title: 'Sweep DC Supply Ch A & Record',
        instruction: 'Turn Power ON, step Ch A from 0 V to 10 V, and click Record Reading (or Auto-Sweep) to plot the curve.',
        purpose: 'Captures the exponential knee around 0.65–0.72 V.',
      },
    ],
    preset: {
      components: [
        { id: 'c-psu', type: 'dc_supply_tap', label: 'Vs (Ch A)', col: 10, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rs', type: 'resistor', label: 'Rs (1kΩ)', col: 18, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 25, row: 2, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 33, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#ef4444' },
        { id: 'w2', from: 'c22r3', to: 'c25r3', color: '#eab308' },
        { id: 'w3', from: 'c29r3', to: 'c33r3', color: '#1e293b' },
        { id: 'w4', from: 'c12r3', to: 'c33r4', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 5.0 },
      dmm: { mode: 'DCV', redProbe: 'c25r4', blackProbe: 'c29r4' },
      scope: { enabled: false },
    },
    altPresetName: 'Zener Reverse Breakdown (EZ4.7)',
    altPreset: {
      components: [
        { id: 'c-psu', type: 'dc_supply_tap', label: 'Vs (Ch A)', col: 10, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rd', type: 'resistor', label: 'Rd (1kΩ)', col: 18, row: 2, rotation: 0, props: { resistance: 1000 } },
        // Rotated 180 deg so Cathode is on left (col 29-4=25) -> Wait: rotation 180 of dx=0,4 around col=29 puts anode at 29, cathode at 25!
        { id: 'c-z1', type: 'diode_zener', label: 'Z1 (EZ4.7)', col: 29, row: 2, rotation: 180, props: { vz: 4.7, partNumber: 'EZ4.7' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 33, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#ef4444' },
        { id: 'w2', from: 'c22r3', to: 'c25r3', color: '#eab308' },
        { id: 'w3', from: 'c29r3', to: 'c33r3', color: '#1e293b' },
        { id: 'w4', from: 'c12r3', to: 'c33r4', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 10.0 },
      dmm: { mode: 'DCV', redProbe: 'c25r4', blackProbe: 'c29r4' },
    },
  },

  // =========================================================================
  // EXPERIMENT 4*: CRO Applications & Lissajous Phase Shift
  // =========================================================================
  {
    id: 'exp-4',
    number: '4*',
    sourcePages: 'Pages 33–40',
    title: 'CRO Applications — Waveforms & Lissajous Phase Shift',
    shortTitle: 'CRO & Lissajous',
    category: 'Instruments & AC',
    aim: 'To observe standard periodic waveforms (sine, square, triangular, and ramp waves) on a Cathode Ray Oscilloscope (CRO), measure peak-to-peak amplitude, time period, and frequency, and determine phase shift of an RC network using Lissajous figures in X–Y mode.',
    apparatus: [
      'Dual-Trace Cathode Ray Oscilloscope (CRO, 20 MHz, with X–Y mode) — 1 No.',
      'Function Generator (0.1 Hz – 1 MHz: Sine, Square, Triangular, Ramp) — 1 No.',
      'Variable Resistor Box R (100 Ω – 10 kΩ) — 1 No.',
      'Ceramic Capacitor C (0.1 µF / 104) — 1 No.',
      'BNC-to-Crocodile CRO Probes & Breadboard — 1 set',
    ],
    requiredComponents: ['func_gen_tap', 'variable_resistor', 'capacitor_ceramic', 'ground'],
    procedure: [
      'Connect the Function Generator (1 kHz, 10 Vpp Sine) across the series RC circuit (R = 1.6 kΩ, C = 0.1 µF).',
      'Connect CRO CH1 to input Vi (before R) and CRO CH2 to output Vo (across C).',
      'Switch between Sine, Square, Triangular, and Ramp waveforms on the Function Generator and measure Vpp, T, and f = 1/T.',
      'Enable X–Y Mode on the CRO to view the Lissajous ellipse, then vary R from 500 Ω to 10 kΩ.',
      'Compare practical phase shift φ = sin⁻¹(y₁/y₂) against theoretical φ = tan⁻¹(2πfRC).',
    ],
    formulas: [
      { label: 'Amplitude & Period', expression: 'V_pp = a × b,  T = c × d,  f = 1 / T' },
      { label: 'Lissajous Phase Shift', expression: 'φ_prac = sin⁻¹(y₁ / y₂)' },
      { label: 'Theoretical RC Phase', expression: 'φ_th = tan⁻¹(2π f R C)' },
    ],
    precautions: [
      'Connect both CH1 and CH2 probe ground clips to the same circuit ground node.',
      'Keep CRO Volts/Div and Time/Div calibrated before reading divisions.',
      'Center the trace in GND mode before measuring Lissajous intercepts y₁ and y₂.',
    ],
    expectedTrend: 'R or C ↑ ⇒ Lissajous Ellipse opens wider ⇒ Phase Shift φ ↑ (0° → 90°). At R ≈ 1.59 kΩ (1 kHz, 0.1 µF), φ ≈ 45°.',
    expectedGraphDescription: 'Time-domain CH1/CH2 shifted sinusoids; X–Y mode tilted ellipse opening toward a circle as R increases.',
    resultTemplate:
      'Standard waveforms were measured on the CRO and RC phase shift was verified via X–Y Lissajous figures matching tan⁻¹(ωRC).',
    errataNote: 'Indexed as Exp. 4* because the source manual accidentally numbered CRO Applications as a duplicate "Experiment No 3" before Exp. 5.',
    learnNotes: {
      whyConnections: 'The resistor and capacitor form a first-order low-pass phase-lag network where Vo lags Vi by tan⁻¹(ωRC).',
      instrumentPlacement: 'CH1 drives the X-axis (Vi) and CH2 drives the Y-axis (Vo) in X–Y mode to trace a Bowditch/Lissajous ellipse.',
      parameterSensitivity: 'When R = 1/(2πfC) ≈ 1.59 kΩ at 1 kHz & 0.1 µF, phase shift is exactly 45° and y₁/y₂ = 0.707.',
      polarityReversal: 'Swapping R and C turns the circuit into a high-pass phase-lead network (Vo leads Vi).',
      graphShapeReason: 'Two perpendicular sinusoids of identical frequency with phase offset φ trace an ellipse whose Y-intercept ratio equals sin(φ).',
    },
    observationTables: [
      {
        id: 't4-1',
        title: 'Table 4.2: RC Phase Shift Measurement using Lissajous Figures',
        columns: [
          { key: 'r_ohm', label: 'R', unit: 'Ω' },
          { key: 'freq', label: 'Freq', unit: 'Hz' },
          { key: 'phi_prac', label: 'Practical φ', unit: '°' },
          { key: 'phi_th', label: 'Theoretical φ', unit: '°' },
          { key: 'err', label: '% Error', unit: '%' },
        ],
        xAxisKey: 'r_ohm',
        yAxisKeys: ['phi_prac', 'phi_th'],
        xLabel: 'Resistance R (Ω)',
        yLabel: 'Phase Shift φ (deg)',
      },
    ],
    guidedSteps: [
      {
        id: 'g4-1',
        title: 'Wire RC Phase-Shift Network',
        instruction: 'Connect Function Generator (+) → Variable Resistor R (1.6 kΩ) → Ceramic Cap C (0.1 µF) → GND.',
        purpose: 'Creates a frequency-dependent phase lag across capacitor C.',
        targetHoles: ['c18r2', 'c22r2', 'c26r2'],
      },
      {
        id: 'g4-2',
        title: 'Enable CRO X–Y Mode',
        instruction: 'Open the Oscilloscope in the Instruments panel and toggle X–Y Mode to inspect the Lissajous ellipse.',
        purpose: 'Plots Vo (CH2) against Vi (CH1) directly to reveal phase angle φ.',
      },
    ],
    preset: {
      components: [
        { id: 'c-fg', type: 'func_gen_tap', label: 'FG (1kHz)', col: 10, row: 2, rotation: 0, props: {} },
        { id: 'c-r1', type: 'variable_resistor', label: 'R (1.6kΩ)', col: 18, row: 2, rotation: 0, props: { resistance: 1600, maxResistance: 10000 } },
        { id: 'c-c1', type: 'capacitor_ceramic', label: 'C (0.1µF)', col: 26, row: 2, rotation: 0, props: { capacitance: 1e-7 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 32, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#eab308' },
        { id: 'w2', from: 'c22r3', to: 'c26r3', color: '#22c55e' },
        { id: 'w3', from: 'c28r3', to: 'c32r3', color: '#1e293b' },
        { id: 'w4', from: 'c12r3', to: 'c32r4', color: '#1e293b' },
      ],
      powerSupply: { enabled: false },
      funcGen: { enabled: true, waveform: 'sine', frequency: 1000, amplitudeVpp: 10, dcOffset: 0 },
      scope: { enabled: true, ch1Probe: 'c18r4', ch2Probe: 'c26r4', xyMode: true, ch1VoltsPerDiv: 2, ch2VoltsPerDiv: 2, timePerDivMs: 0.5 },
    },
  },

  // =========================================================================
  // EXPERIMENT 5: Half-Wave Rectifier Without & With Capacitor Filter
  // =========================================================================
  {
    id: 'exp-5',
    number: '5',
    sourcePages: 'Pages 41–43',
    title: 'Half-Wave Rectifier Without Filter and With Capacitor Filter',
    shortTitle: 'Half-Wave Rectifier',
    category: 'Rectifiers',
    aim: 'To construct a Half-Wave Rectifier (HWR) using a silicon PN junction diode (BY127), observe input and output waveforms on a CRO, measure Vdc and Vac across varying RL, and determine the ripple factor (r) without and with a 470 µF shunt capacitor filter.',
    apparatus: [
      'Step-Down Center-Tapped Transformer (230 V / 9–0–9 V AC, 50 Hz) — 1 No.',
      'Silicon Rectifier Diode (BY127) — 1 No.',
      'Variable Load Resistor Box RL (100 Ω – 10 kΩ) — 1 No.',
      'Electrolytic Filter Capacitor C (470 µF, 25 V) — 1 No.',
      'DC & AC Voltmeters / Multimeters & Dual-Trace CRO — 1 set',
    ],
    requiredComponents: ['ac_transformer', 'diode_si', 'variable_resistor', 'capacitor_electrolytic', 'ground'],
    procedure: [
      'Connect the 9 Vrms (50 Hz) secondary of the transformer to the Anode of BY127, and connect RL (1 kΩ) from Cathode to Center Tap (GND).',
      'Observe the positive half-sine pulses on CRO CH2 (50 Hz) alongside input AC on CH1.',
      'Vary RL from 100 Ω to 5 kΩ and record Vdc, Vac, and ripple factor r = Vac/Vdc (expected ≈ 1.21 without filter).',
      'Switch to the With 470 µF Filter preset (shunt C in parallel with RL, + to Cathode, − to GND).',
      'Re-measure Vdc, Vac, and r across RL to verify dramatic ripple reduction (r ∝ 1/RL).',
    ],
    formulas: [
      { label: 'Unfiltered HWR', expression: 'V_dc = V_m / π,  V_rms = V_m / 2,  r = 1.21' },
      { label: 'With Capacitor Filter', expression: 'r_HWR,filt ≈ 1 / (2√3 · f · R_L · C)' },
    ],
    precautions: [
      'Verify electrolytic capacitor polarity (+ to diode cathode, − to ground) before energizing.',
      'Keep RL ≥ 100 Ω to avoid excessive surge current through BY127.',
      'Discharge the 470 µF capacitor before modifying circuit connections.',
    ],
    expectedTrend: 'No Filter: r ≈ 1.21 constant | With 470 µF Filter: RL ↑ ⇒ Vdc ↑ (~11–12 V), Vac ↓, r ↓↓',
    expectedGraphDescription: 'Unfiltered: 50 Hz half-sine bumps with zero dead intervals. Filtered: high DC level with small 50 Hz sawtooth ripple.',
    resultTemplate:
      'Half-Wave Rectifier was evaluated without filter (r ≈ 1.21) and with 470 µF shunt capacitor filter (r << 0.1), confirming effective ripple reduction.',
    learnNotes: {
      whyConnections: 'The single diode conducts only during positive half-cycles; adding a shunt 470 µF capacitor stores peak charge and supplies RL during the negative half-cycle.',
      instrumentPlacement: 'CH1 monitors transformer AC secondary; CH2 monitors load voltage across RL.',
      parameterSensitivity: 'Larger RL increases the discharge time constant τ = RL·C, shrinking peak-to-peak ripple voltage.',
      polarityReversal: 'Reversing BY127 outputs negative half-cycles; reversing the electrolytic capacitor triggers a polarity error warning.',
      graphShapeReason: 'Because the capacitor discharges for almost a full 20 ms period (50 Hz), HWR filtered ripple is twice as large as FWR for the same RL and C.',
    },
    observationTables: [
      {
        id: 't5-1',
        title: 'Table 5.1: Half-Wave Rectifier Observations',
        columns: [
          { key: 'rl', label: 'RL', unit: 'Ω' },
          { key: 'vdc', label: 'Vdc', unit: 'V' },
          { key: 'vac', label: 'Vac (rms)', unit: 'V' },
          { key: 'ripple', label: 'Ripple r = Vac/Vdc' },
        ],
        xAxisKey: 'rl',
        yAxisKeys: ['ripple'],
        xLabel: 'Load Resistance RL (Ω)',
        yLabel: 'Ripple Factor r',
      },
    ],
    guidedSteps: [
      {
        id: 'g5-1',
        title: 'Connect Transformer & Diode D1',
        instruction: 'Wire 9V AC1 to BY127 Anode and CT (0 V) to Ground.',
        purpose: 'Feeds 9 Vrms (12.73 V peak) 50 Hz AC into the rectifier.',
      },
      {
        id: 'g5-2',
        title: 'Attach Load RL & Observe Waveform',
        instruction: 'Connect RL between D1 Cathode and Ground, then inspect CRO CH2.',
        purpose: 'Displays unfiltered 50 Hz half-wave rectified pulses (r ≈ 1.21).',
      },
    ],
    preset: {
      components: [
        { id: 'c-tx', type: 'ac_transformer', label: 'T1 (9-0-9V)', col: 10, row: 2, rotation: 0, props: { voltage: 9 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 18, row: 2, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 26, row: 2, rotation: 0, props: { resistance: 1000, maxResistance: 10000 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 34, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#eab308' },
        { id: 'w2', from: 'c22r3', to: 'c26r3', color: '#ef4444' },
        { id: 'w3', from: 'c30r3', to: 'c34r3', color: '#1e293b' },
        { id: 'w4', from: 'c12r3', to: 'c34r4', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, acTransformerEnabled: true, acRmsVoltage: 9, acFrequency: 50 },
      scope: { enabled: true, ch1Probe: 'c10r4', ch2Probe: 'c26r4', xyMode: false, ch1VoltsPerDiv: 5, ch2VoltsPerDiv: 5, timePerDivMs: 5 },
      dmm: { mode: 'DCV', redProbe: 'c26r1', blackProbe: 'c34r1' },
    },
    altPresetName: 'HWR With 470 µF Filter',
    altPreset: {
      components: [
        { id: 'c-tx', type: 'ac_transformer', label: 'T1 (9-0-9V)', col: 10, row: 2, rotation: 0, props: { voltage: 9 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 18, row: 2, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-cf', type: 'capacitor_electrolytic', label: 'C (470µF)', col: 25, row: 7, rotation: 0, props: { capacitance: 470e-6 } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 26, row: 2, rotation: 0, props: { resistance: 1000, maxResistance: 10000 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 34, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#eab308' },
        { id: 'w2', from: 'c22r3', to: 'c26r3', color: '#ef4444' },
        { id: 'w3', from: 'c30r3', to: 'c34r3', color: '#1e293b' },
        { id: 'w4', from: 'c12r3', to: 'c34r4', color: '#1e293b' },
        { id: 'w5', from: 'c26r4', to: 'c25r6', color: '#ef4444' },
        { id: 'w6', from: 'c27r6', to: 'c34r1', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, acTransformerEnabled: true, acRmsVoltage: 9, acFrequency: 50 },
      scope: { enabled: true, ch1Probe: 'c10r4', ch2Probe: 'c26r4', xyMode: false, ch1VoltsPerDiv: 5, ch2VoltsPerDiv: 5, timePerDivMs: 5 },
      dmm: { mode: 'DCV', redProbe: 'c26r1', blackProbe: 'c34r1' },
    },
  },

  // =========================================================================
  // EXPERIMENT 6: Full-Wave Rectifier Without & With Capacitor Filter
  // =========================================================================
  {
    id: 'exp-6',
    number: '6',
    sourcePages: 'Pages 44–46',
    title: 'Full-Wave Rectifier Without Filter and With Capacitor Filter',
    shortTitle: 'Full-Wave Rectifier',
    category: 'Rectifiers',
    aim: 'To construct a center-tapped Full-Wave Rectifier (FWR) using two silicon diodes (BY127), observe its input and output waveforms on a CRO, measure Vdc and Vac across varying RL, and evaluate the ripple factor (r) without and with a 470 µF capacitor filter.',
    apparatus: [
      'Step-Down Center-Tapped Transformer (230 V / 9–0–9 V AC, 50 Hz) — 1 No.',
      'Silicon Rectifier Diodes (BY127) — 2 Nos.',
      'Variable Load Resistor Box RL (100 Ω – 10 kΩ) — 1 No.',
      'Electrolytic Filter Capacitor C (470 µF, 25 V) — 1 No.',
      'DC & AC Voltmeters / Multimeters & Dual-Trace CRO — 1 set',
    ],
    requiredComponents: ['ac_transformer', 'diode_si', 'variable_resistor', 'capacitor_electrolytic', 'ground'],
    procedure: [
      'Connect both 9 V secondary terminals (AC1 & AC2) to the Anodes of D1 and D2 (BY127), and tie both Cathodes together to RL.',
      'Ground the Center Tap (0 V) and the bottom end of RL.',
      'Observe continuous 100 Hz rectified bumps on CRO CH2 and record Vdc, Vac, and r ≈ 0.482 across varying RL.',
      'Switch to the With 470 µF Filter preset and compare the dramatically lower ripple factor against HWR.',
    ],
    formulas: [
      { label: 'Unfiltered FWR', expression: 'V_dc = 2V_m / π,  V_rms = V_m / √2,  r = 0.482' },
      { label: 'With Capacitor Filter', expression: 'r_FWR,filt ≈ 1 / (4√3 · f · R_L · C),  f_ripple = 100 Hz' },
    ],
    precautions: [
      'Join both diode cathodes cleanly together; reversing one diode shorts the transformer secondary.',
      'Connect the 0 V center tap cleanly to the common ground rail.',
      'Verify 470 µF electrolytic polarity (+ to joined cathodes, − to GND).',
    ],
    expectedTrend: 'No Filter: Vdc ≈ 2× HWR, r ≈ 0.482 | With 470 µF Filter: r is half of HWR filtered ripple!',
    expectedGraphDescription: 'Unfiltered: continuous 100 Hz positive humps. Filtered: nearly flat DC with tight 100 Hz sawtooth ripple.',
    resultTemplate:
      'Center-Tapped Full-Wave Rectifier was evaluated without filter (r ≈ 0.482) and with 470 µF filter, confirming lower ripple than HWR.',
    errataNote:
      'Source Manual p.45 Erratum Corrected: The observation notes accidentally copied HWR formulas (Vm/2, Vm/π) and printed 0.486 instead of 0.482. Corrected to Vdc = 2Vm/π, Vrms = Vm/√2, and r = 0.482.',
    learnNotes: {
      whyConnections: 'D1 conducts on positive half-cycles and D2 conducts on negative half-cycles, doubling output DC and ripple frequency to 100 Hz.',
      instrumentPlacement: 'Measure across RL with CH2 to see 100 Hz pulses; use AC coupling to zoom into millivolt filtered ripple.',
      parameterSensitivity: 'Because ripple frequency doubles to 100 Hz, the filter capacitor only discharges for 10 ms instead of 20 ms.',
      polarityReversal: 'If one diode is open or reversed, the output reverts to 50 Hz half-wave pulses with r ≈ 1.21.',
      graphShapeReason: 'Continuous conduction eliminates the flat zero dead-zones seen in HWR, cutting unfiltered ripple factor from 1.21 to 0.482.',
    },
    observationTables: [
      {
        id: 't6-1',
        title: 'Table 6.1: Full-Wave Rectifier Observations',
        columns: [
          { key: 'rl', label: 'RL', unit: 'Ω' },
          { key: 'vdc', label: 'Vdc', unit: 'V' },
          { key: 'vac', label: 'Vac (rms)', unit: 'V' },
          { key: 'ripple', label: 'Ripple r = Vac/Vdc' },
        ],
        xAxisKey: 'rl',
        yAxisKeys: ['ripple'],
        xLabel: 'Load Resistance RL (Ω)',
        yLabel: 'Ripple Factor r',
      },
    ],
    guidedSteps: [
      {
        id: 'g6-1',
        title: 'Wire Dual Diodes D1 & D2',
        instruction: 'Connect AC1 → D1 Anode and AC2 → D2 Anode; join both Cathodes at column 28.',
        purpose: 'Rectifies both positive and negative half-cycles into unidirectional load current.',
      },
      {
        id: 'g6-2',
        title: 'Compare Unfiltered vs Filtered FWR',
        instruction: 'Record r without filter (~0.482), then load the 470 µF Filter preset to observe 100 Hz smoothed DC.',
        purpose: 'Demonstrates 2× ripple reduction compared to HWR.',
      },
    ],
    preset: {
      components: [
        { id: 'c-tx', type: 'ac_transformer', label: 'T1 (9-0-9V)', col: 8, row: 2, rotation: 0, props: { voltage: 9 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 18, row: 2, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-d2', type: 'diode_si', label: 'D2 (BY127)', col: 18, row: 7, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 28, row: 2, rotation: 0, props: { resistance: 1000, maxResistance: 10000 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 36, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r3', to: 'c18r3', color: '#eab308' },
        { id: 'w2', from: 'c12r3', to: 'c18r6', color: '#3b82f6' },
        { id: 'w3', from: 'c22r3', to: 'c28r3', color: '#ef4444' },
        { id: 'w4', from: 'c22r6', to: 'c28r4', color: '#ef4444' },
        { id: 'w5', from: 'c32r3', to: 'c36r3', color: '#1e293b' },
        { id: 'w6', from: 'c10r3', to: 'c36r4', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, acTransformerEnabled: true, acRmsVoltage: 9, acFrequency: 50 },
      scope: { enabled: true, ch1Probe: 'c8r4', ch2Probe: 'c28r1', xyMode: false, ch1VoltsPerDiv: 5, ch2VoltsPerDiv: 5, timePerDivMs: 5 },
      dmm: { mode: 'DCV', redProbe: 'c28r0', blackProbe: 'c36r0' },
    },
    altPresetName: 'FWR With 470 µF Filter',
    altPreset: {
      components: [
        { id: 'c-tx', type: 'ac_transformer', label: 'T1 (9-0-9V)', col: 8, row: 2, rotation: 0, props: { voltage: 9 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 18, row: 2, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-d2', type: 'diode_si', label: 'D2 (BY127)', col: 18, row: 7, rotation: 0, props: { vf: 0.7, partNumber: 'BY127' } },
        { id: 'c-cf', type: 'capacitor_electrolytic', label: 'C (470µF)', col: 28, row: 7, rotation: 0, props: { capacitance: 470e-6 } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 28, row: 2, rotation: 0, props: { resistance: 1000, maxResistance: 10000 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 36, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r3', to: 'c18r3', color: '#eab308' },
        { id: 'w2', from: 'c12r3', to: 'c18r6', color: '#3b82f6' },
        { id: 'w3', from: 'c22r3', to: 'c28r3', color: '#ef4444' },
        { id: 'w4', from: 'c22r6', to: 'c28r4', color: '#ef4444' },
        { id: 'w5', from: 'c32r3', to: 'c36r3', color: '#1e293b' },
        { id: 'w6', from: 'c10r3', to: 'c36r4', color: '#1e293b' },
        { id: 'w7', from: 'c28r1', to: 'c28r6', color: '#ef4444' },
        { id: 'w8', from: 'c30r6', to: 'c36r1', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, acTransformerEnabled: true, acRmsVoltage: 9, acFrequency: 50 },
      scope: { enabled: true, ch1Probe: 'c8r4', ch2Probe: 'c28r0', xyMode: false, ch1VoltsPerDiv: 5, ch2VoltsPerDiv: 5, timePerDivMs: 5 },
      dmm: { mode: 'DCV', redProbe: 'c28r0', blackProbe: 'c36r0' },
    },
  },

  // =========================================================================
  // EXPERIMENT 7: Zener Voltage Regulator (Line & Load Regulation)
  // =========================================================================
  {
    id: 'exp-7',
    number: '7',
    sourcePages: 'Pages 47–49',
    title: 'Zener Diode Voltage Regulator (Line & Load Regulation)',
    shortTitle: 'Zener Regulator',
    category: 'Diodes',
    aim: 'To construct a Zener diode shunt voltage regulator using an ECZ 5.6 V Zener diode, obtain its line regulation (VL vs Vs at constant RL) and load regulation (VL vs RL at constant Vs) characteristics, and calculate percentage line and load regulation.',
    apparatus: [
      'Zener Diode ECZ 5.6 V (Vz = 5.6 V, 0.5 W) — 1 No.',
      'Regulated DC Power Supply (0–30 V, 1 A) — 1 No.',
      'Fixed Series Resistor Rs (1 kΩ, 1/2 W) — 1 No.',
      'Variable Resistance Box RL (100 Ω – 10 kΩ) — 1 No.',
      'DC Ammeter (0–20 mA) & DC Voltmeter (0–10 V) — 1 each',
    ],
    requiredComponents: ['dc_supply_tap', 'resistor', 'diode_zener', 'variable_resistor', 'ground'],
    procedure: [
      'Connect Rs (1 kΩ) in series with the DC supply, then shunt ECZ 5.6 V Zener (reverse-biased: Cathode to Rs, Anode to GND) in parallel with RL (1 kΩ).',
      'Line Regulation: Hold RL = 1 kΩ constant and vary Vs from 0 V to 15 V in steps; record VL and IL.',
      'Load Regulation: Fix Vs = 12 V constant and vary RL from 100 Ω to 10 kΩ; record VL and IL.',
      'Plot VL vs Vs and VL vs RL; compute % Line Regulation and % Load Regulation.',
    ],
    formulas: [
      { label: '% Line Regulation', expression: '% Line Reg = (ΔV_L / ΔV_S) × 100%' },
      { label: '% Load Regulation', expression: '% Load Reg = [(V_NL − V_FL) / V_FL] × 100%' },
      { label: 'Minimum RL / Vs', expression: 'R_L,min = R_S·V_Z / (V_S − V_Z),  V_S,min = V_Z(1 + R_S/R_L)' },
    ],
    precautions: [
      'Connect the Zener diode strictly in reverse bias (Cathode to +Vs via Rs, Anode to GND).',
      'Never omit Rs = 1 kΩ and keep Vs ≤ 15 V so Zener power stays below 0.5 W.',
    ],
    expectedTrend: 'Line Reg: VL rises linearly until Vs,min ≈ 11.2 V then clamps flat at ~5.6 V | Load Reg: VL clamps flat at ~5.6 V for RL ≥ 1 kΩ.',
    expectedGraphDescription: 'Both VL vs Vs and VL vs RL climb linearly from 0 V, bend at the knee, and stay horizontally flat at ~5.6 V.',
    resultTemplate:
      'Line and load regulation characteristics of the ECZ 5.6 V Zener voltage regulator were verified with output clamped near 5.6 V.',
    errataNote:
      'Source Manual p.48 Erratum Corrected: Load Regulation table column mistakenly read "Vs(volts)" instead of "Load Resistance RL (Ω)".',
    learnNotes: {
      whyConnections: 'In reverse breakdown, the shunt Zener absorbs excess current (Iz = Is − IL) so the voltage across RL remains clamped at Vz ≈ 5.6 V.',
      instrumentPlacement: 'Measure VL in parallel across RL using DMM DCV mode.',
      parameterSensitivity: 'Below RL,min = 875 Ω (at Vs = 12 V), the voltage divider drops below 5.6 V and the Zener drops out of regulation.',
      polarityReversal: 'Inserting the Zener forward-biased clamps VL at ~0.7 V instead of 5.6 V.',
      graphShapeReason: 'Once breakdown begins, the low dynamic resistance rz (~12 Ω) keeps ΔVL tiny even as Vs or RL varies widely.',
    },
    observationTables: [
      {
        id: 't7-1',
        title: 'Table 7.1: Zener Line & Load Regulation',
        columns: [
          { key: 'vs', label: 'Supply Vs', unit: 'V' },
          { key: 'rl', label: 'Load RL', unit: 'Ω' },
          { key: 'il_ma', label: 'Load IL', unit: 'mA' },
          { key: 'vl', label: 'Load VL', unit: 'V' },
        ],
        xAxisKey: 'vs',
        yAxisKeys: ['vl'],
        xLabel: 'Supply Voltage Vs (V)',
        yLabel: 'Load Voltage VL (V)',
      },
    ],
    guidedSteps: [
      {
        id: 'g7-1',
        title: 'Reverse-Bias ECZ 5.6 V Zener',
        instruction: 'Ensure Zener Cathode connects to the Rs/RL junction and Anode connects to GND.',
        purpose: 'Enables reverse Zener breakdown regulation at 5.6 V.',
      },
      {
        id: 'g7-2',
        title: 'Test Line Regulation',
        instruction: 'Sweep Ch A from 2 V to 15 V (RL = 1 kΩ) and observe VL clamping at ~5.6 V above 11.2 V.',
        purpose: 'Verifies voltage stability against input supply fluctuations.',
      },
    ],
    preset: {
      components: [
        { id: 'c-psu', type: 'dc_supply_tap', label: 'Vs (Ch A)', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rs', type: 'resistor', label: 'Rs (1kΩ)', col: 16, row: 2, rotation: 0, props: { resistance: 1000 } },
        // Zener rotated 180: cathode at col 24, anode at col 28
        { id: 'c-z1', type: 'diode_zener', label: 'ECZ 5.6V', col: 28, row: 2, rotation: 180, props: { vz: 5.6, partNumber: 'ECZ 5.6V' } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 24, row: 7, rotation: 0, props: { resistance: 1000, maxResistance: 10000 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 34, row: 2, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r3', to: 'c16r3', color: '#ef4444' },
        { id: 'w2', from: 'c20r3', to: 'c24r3', color: '#eab308' },
        { id: 'w3', from: 'c24r4', to: 'c24r6', color: '#22c55e' },
        { id: 'w4', from: 'c28r3', to: 'c34r3', color: '#1e293b' },
        { id: 'w5', from: 'c28r6', to: 'c34r4', color: '#1e293b' },
        { id: 'w6', from: 'c10r3', to: 'c34r1', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 12.0 },
      dmm: { mode: 'DCV', redProbe: 'c24r8', blackProbe: 'c28r8' },
    },
  },

  // =========================================================================
  // EXPERIMENT 8: BJT Common-Emitter Characteristics & h-Parameters
  // =========================================================================
  {
    id: 'exp-8',
    number: '8',
    sourcePages: 'Pages 50–52',
    title: 'BJT Common-Emitter Characteristics & h-Parameters',
    shortTitle: 'BJT CE & h-Params',
    category: 'Transistors',
    aim: 'To obtain the input characteristics (IB vs VBE at constant VCE) and output characteristics (IC vs VCE at constant IB) of an NPN Bipolar Junction Transistor (SL100) in Common-Emitter configuration, and determine its hybrid (h) parameters: hie, hre, hfe, and hoe.',
    apparatus: [
      'Dual Regulated DC Power Supplies (VBB, VCC: 0–30 V) — 2 Nos.',
      'NPN Bipolar Junction Transistor (SL100) — 1 No.',
      'Base Current-Limiting Resistor RB (100 kΩ, 1/4 W) — 1 No.',
      'DC Microammeter (0–200 µA) & Milliammeter (0–100 mA) — 1 each',
      'DC Voltmeters (VBE 0–1 V, VCE 0–20 V) — 1 each',
    ],
    requiredComponents: ['dc_supply_tap', 'resistor', 'bjt_npn', 'ground'],
    procedure: [
      'Connect SL100 in Common-Emitter mode: Emitter to GND, VBB (Ch A) through RB = 100 kΩ to Base, and VCC (Ch B) to Collector.',
      'Input Characteristics: Fix VCE = 1 V (or 2 V), vary VBB to sweep VBE (0–0.8 V) and record IB (µA).',
      'Output Characteristics: Set VBB so IB = 20 µA (then 40 µA, 60 µA), sweep VCE (0–10 V) via Ch B, and record IC (mA).',
      'Compute active-region h-parameters: hie = ΔVBE/ΔIB, hre = ΔVBE/ΔVCE, hfe = ΔIC/ΔIB, hoe = ΔIC/ΔVCE.',
    ],
    formulas: [
      { label: 'Input Impedance', expression: 'h_ie = ΔV_BE / ΔI_B |_(V_CE const) (Ω)' },
      { label: 'Current Gain', expression: 'h_fe = β = ΔI_C / ΔI_B |_(V_CE const)' },
      { label: 'Output Admittance', expression: 'h_oe = ΔI_C / ΔV_CE |_(I_B const) (S)' },
      { label: 'Reverse Voltage Ratio', expression: 'h_re = ΔV_BE / ΔV_CE |_(I_B const)' },
    ],
    precautions: [
      'Always keep RB = 100 kΩ in series with Base so IB never exceeds 200 µA.',
      'Do not exceed VCE = 10 V or IC = 20 mA during lab measurements.',
      'Identify SL100 Collector, Base, and Emitter pins accurately.',
    ],
    expectedTrend: 'Input: diode-like knee at ~0.6 V | Output: steep Saturation (<0.5 V) then flat Active region with IC ≈ β·IB (~2.2, 4.4, 6.6 mA).',
    expectedGraphDescription: 'Output family of horizontal curves for IB = 20, 40, 60 µA with gentle upward Early-effect slope.',
    resultTemplate:
      'Common-Emitter input and output characteristics of SL100 NPN BJT were obtained and active-region h-parameters (hie, hre, hfe, hoe) were extracted.',
    learnNotes: {
      whyConnections: 'Emitter is shared between input (Base–Emitter) and output (Collector–Emitter) loops, providing both voltage and current gain.',
      instrumentPlacement: 'Inspect Q1 in the Inspector or probe VBE (Base–GND) and VCE (Collector–GND) with the DMM.',
      parameterSensitivity: 'Changing β (hfe) directly scales the spacing between output curves IC = β·IB.',
      polarityReversal: 'Reversing VBB reverse-biases the B–E junction, putting the transistor into Cutoff (IC = 0 mA).',
      graphShapeReason: 'Early effect (base-width modulation as VCE increases) gives the active-region curves a small positive slope hoe.',
    },
    observationTables: [
      {
        id: 't8-1',
        title: 'Table 8.2: BJT (SL100) CE Output Characteristics',
        columns: [
          { key: 'vce', label: 'VCE', unit: 'V' },
          { key: 'ib_ua', label: 'IB', unit: 'µA' },
          { key: 'ic_ma', label: 'IC', unit: 'mA' },
          { key: 'vbe', label: 'VBE', unit: 'V' },
        ],
        xAxisKey: 'vce',
        yAxisKeys: ['ic_ma'],
        xLabel: 'Collector-Emitter Voltage VCE (V)',
        yLabel: 'Collector Current IC (mA)',
      },
    ],
    guidedSteps: [
      {
        id: 'g8-1',
        title: 'Verify Base Resistor RB (100 kΩ)',
        instruction: 'Connect VBB (Ch A) through RB = 100 kΩ to SL100 Base (column 27).',
        purpose: 'Sets microampere base current safely (e.g. VBB = 4.7 V → IB ≈ 40 µA).',
      },
      {
        id: 'g8-2',
        title: 'Sweep VCC (Ch B) for Output Curve',
        instruction: 'Hold Ch A at 4.7 V (IB ≈ 40 µA) and sweep Ch B from 0 V to 10 V to trace IC vs VCE.',
        purpose: 'Captures Saturation knee (<0.5 V) and Active region plateau.',
      },
    ],
    preset: {
      components: [
        { id: 'c-vbb', type: 'dc_supply_tap', label: 'VBB (Ch A)', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rb', type: 'resistor', label: 'RB (100kΩ)', col: 16, row: 2, rotation: 0, props: { resistance: 100000 } },
        { id: 'c-q1', type: 'bjt_npn', label: 'Q1 (SL100)', col: 26, row: 2, rotation: 0, props: { beta: 110, partNumber: 'SL100' } },
        { id: 'c-vcc', type: 'dc_supply_tap', label: 'VCC (Ch B)', col: 36, row: 2, rotation: 0, props: { channel: 'B' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 32, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r3', to: 'c16r3', color: '#ef4444' },
        { id: 'w2', from: 'c20r3', to: 'c27r3', color: '#eab308' }, // RB -> Base (col 27)
        { id: 'w3', from: 'c36r3', to: 'c26r3', color: '#3b82f6' }, // VCC -> Collector (col 26)
        { id: 'w4', from: 'c28r3', to: 'c32r6', color: '#1e293b' }, // Emitter (col 28) -> GND
        { id: 'w5', from: 'c10r3', to: 'c32r8', color: '#1e293b' },
        { id: 'w6', from: 'c38r3', to: 'c32r9', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 4.7, chBVoltage: 5.0 },
      dmm: { mode: 'DCV', redProbe: 'c26r4', blackProbe: 'c28r4' },
    },
  },

  // =========================================================================
  // EXPERIMENT 9: JFET Drain & Transfer Characteristics (BFW10)
  // =========================================================================
  {
    id: 'exp-9',
    number: '9',
    sourcePages: 'Pages 53–55',
    title: 'JFET Drain & Transfer Characteristics (CS Configuration)',
    shortTitle: 'JFET Characteristics',
    category: 'Transistors',
    aim: 'To obtain the drain characteristics (ID vs VDS at constant VGS) and transfer characteristics (ID vs VGS at constant VDS) of an N-channel JFET (BFW10) in Common-Source configuration, and calculate rd, gm, and amplification factor µ.',
    apparatus: [
      'Dual Regulated DC Power Supplies (VGG 0–20 V, VDD 0–30 V) — 2 Nos.',
      'N-Channel JFET (BFW10) — 1 No.',
      'Drain Resistor RD (1 kΩ, 1/2 W) & BY127 Gate Protection Diode — 1 each',
      'DC Milliammeter (0–20 mA) & DC Voltmeters (0–10 V, 2 Nos.)',
    ],
    requiredComponents: ['dc_supply_tap', 'resistor', 'jfet_n', 'ground'],
    procedure: [
      'Connect BFW10 in Common-Source mode: Source to GND, negative VGG (Ch A reversed: + to GND, − to Gate) to Gate, and VDD (Ch B) through RD = 1 kΩ to Drain.',
      'Drain Characteristics: Set VGS = 0 V (then −1 V, −2 V), sweep VDD so VDS goes from 0 V to 8 V, and record ID (mA).',
      'Transfer Characteristics: Keep VDS constant (e.g., 4 V), vary VGS from 0 V to −4 V, and record ID.',
      'Calculate drain resistance rd = ΔVDS/ΔID, transconductance gm = ΔID/ΔVGS, and µ = rd × gm.',
    ],
    formulas: [
      { label: 'Shockley JFET Law', expression: 'I_D = I_DSS · (1 − V_GS / V_P)²' },
      { label: 'JFET Parameters', expression: 'r_d = ΔV_DS / ΔI_D,  g_m = ΔI_D / ΔV_GS,  µ = r_d × g_m' },
    ],
    precautions: [
      'Ensure VGG applies strictly NEGATIVE voltage to the Gate (positive terminal of VGG tied to GND).',
      'Do not exceed VDS = 8 V during laboratory measurements.',
    ],
    expectedTrend: 'Drain: VDS ↑ ⇒ ID rises linearly (Ohmic) then saturates flat at IDSS (~10 mA for VGS=0). More negative VGS ⇒ ID ↓↓ to 0 mA at VP (−4 V).',
    expectedGraphDescription: '1st Quadrant Drain family with knee and flat pinch-off saturation; 2nd Quadrant parabolic Transfer curve hitting VP.',
    resultTemplate:
      'Drain and Transfer characteristics of BFW10 N-channel JFET were obtained (IDSS ≈ 10 mA, VP ≈ −4 V) and rd, gm, µ were computed.',
    learnNotes: {
      whyConnections: 'Connecting VGG(+) to GND makes the Gate negative relative to Source, reverse-biasing the gate-channel junction so the depletion region modulates channel width.',
      instrumentPlacement: 'Check live VGS, VDS, and ID in the Inspector when clicking Q1 (BFW10), or probe Drain–GND with DMM.',
      parameterSensitivity: 'Increasing |VGS| quadratically reduces ID until channel pinch-off at VGS = VP = −4 V.',
      polarityReversal: 'Applying positive VGS forward-biases the gate junction and breaks normal FET pinch-off control.',
      graphShapeReason: 'Shockley’s parabolic law ID = IDSS(1 − VGS/VP)² creates progressively tighter curve spacing as VGS approaches VP.',
    },
    observationTables: [
      {
        id: 't9-1',
        title: 'Table 9.1: JFET (BFW10) Drain & Transfer Characteristics',
        columns: [
          { key: 'vgs', label: 'VGS', unit: 'V' },
          { key: 'vds', label: 'VDS', unit: 'V' },
          { key: 'id_ma', label: 'ID', unit: 'mA' },
          { key: 'region', label: 'Operating Region' },
        ],
        xAxisKey: 'vds',
        yAxisKeys: ['id_ma'],
        xLabel: 'Drain-Source Voltage VDS (V)',
        yLabel: 'Drain Current ID (mA)',
      },
    ],
    guidedSteps: [
      {
        id: 'g9-1',
        title: 'Check Negative Gate Bias',
        instruction: 'Verify VGG (Ch A) has its (+) pin wired to GND and (−) pin wired to Gate (column 28).',
        purpose: 'N-channel JFETs require VGS ≤ 0 V for normal depletion-mode control.',
      },
      {
        id: 'g9-2',
        title: 'Sweep VDD (Ch B) at VGS = 0, −1, −2 V',
        instruction: 'Set Ch A = 1.0 V (VGS = −1 V), sweep Ch B from 0 V to 12 V, and record ID vs VDS.',
        purpose: 'Traces Ohmic and Pinch-Off saturation curves.',
      },
    ],
    preset: {
      components: [
        { id: 'c-vgg', type: 'dc_supply_tap', label: 'VGG (Ch A)', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-jfet', type: 'jfet_n', label: 'Q1 (BFW10)', col: 26, row: 2, rotation: 0, props: { idss: 0.01, vp: -4.0, partNumber: 'BFW10' } },
        { id: 'c-rd', type: 'resistor', label: 'RD (1kΩ)', col: 32, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-vdd', type: 'dc_supply_tap', label: 'VDD (Ch B)', col: 40, row: 2, rotation: 0, props: { channel: 'B' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 27, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        // VGG (+) at c8r2 -> GND, VGG (-) at c10r2 -> Gate (c28r2) for NEGATIVE Vgs!
        { id: 'w1', from: 'c8r3', to: 'c27r6', color: '#1e293b' },
        { id: 'w2', from: 'c10r3', to: 'c28r3', color: '#eab308' },
        { id: 'w3', from: 'c27r3', to: 'c27r8', color: '#1e293b' }, // Source -> GND
        { id: 'w4', from: 'c26r3', to: 'c32r3', color: '#22c55e' }, // Drain -> RD
        { id: 'w5', from: 'c36r3', to: 'c40r3', color: '#ef4444' }, // RD -> VDD(+)
        { id: 'w6', from: 'c42r3', to: 'c27r9', color: '#1e293b' }, // VDD(-) -> GND
      ],
      powerSupply: { enabled: true, chAVoltage: 1.0, chBVoltage: 8.0 },
      dmm: { mode: 'DCV', redProbe: 'c26r4', blackProbe: 'c27r4' },
    },
  },

  // =========================================================================
  // EXPERIMENT 10: Op-Amp Inverting Amplifier & Adder (IC 741)
  // =========================================================================
  {
    id: 'exp-10',
    number: '10',
    sourcePages: 'Pages 56–58',
    title: 'Op-Amp Inverting Amplifier & Summing Adder (IC 741)',
    shortTitle: 'Op-Amp Amp & Adder',
    category: 'Op-Amps (IC 741)',
    aim: 'To design, assemble, and analyze the performance of an Inverting Amplifier (Av = −10) and a two-input Inverting Summing Amplifier (Adder) using Operational Amplifier IC 741, and verify practical outputs against theory.',
    apparatus: [
      'Operational Amplifier IC µA741 / LM741 (8-pin DIP) — 1 No.',
      'Dual Regulated DC Power Supply (±15 V DC) — 1 No.',
      'Resistors: 1 kΩ (3 Nos.), 10 kΩ (2 Nos.), 100 kΩ (2 Nos.)',
      'Function Generator & DC Input Sources + Dual-Trace CRO & DMM',
    ],
    requiredComponents: ['opamp_741', 'resistor', 'dc_supply_tap', 'func_gen_tap', 'ground'],
    procedure: [
      'Mount IC 741 straddling the central breadboard trench. Connect Pin 7 to +15 V, Pin 4 to −15 V, and Pin 3 (+) to GND.',
      'Inverting Amplifier: Connect Rin = 1 kΩ to Pin 2 (−) and Rf = 10 kΩ between Pin 2 (−) and Pin 6 (Out).',
      'Apply DC input Vin (0.2 V to 1.2 V) or 1 kHz Sine (1 Vpp) and measure Vo at Pin 6 (expected Av = −Rf/Rin = −10, 180° inverted).',
      'Switch to the Two-Input Inverting Summer preset (R1 = R2 = Rf = 1 kΩ) and verify Vo = −(V1 + V2).',
    ],
    formulas: [
      { label: 'Inverting Amplifier', expression: 'V_o = −(R_f / R_in) · V_in' },
      { label: 'Inverting Summer', expression: 'V_o = −R_f · (V₁/R₁ + V₂/R₂)' },
    ],
    precautions: [
      'Double-check IC 741 power rails (Pin 7 = +15 V, Pin 4 = −15 V) before turning power ON.',
      'Keep |Vo| < 13 V to avoid ±13.5 V output saturation clipping.',
      'Tie all grounds (±15 V supply, input source, and CRO) together.',
    ],
    expectedTrend: 'Inverting Amp: Vin ↑ (+) ⇒ Vo ↓ (−) linearly with slope −10 until ±13.5 V saturation | AC output is 180° out of phase.',
    expectedGraphDescription: 'DC transfer plot: straight line in 4th quadrant with slope −10, clipping at −13.5 V. AC CRO: two 180° inverted sine waves.',
    resultTemplate:
      'IC 741 Inverting Amplifier (Av ≈ −10, 180° phase shift) and Two-Input Inverting Summing Amplifier (Vo = −(V1 + V2)) were constructed and verified.',
    learnNotes: {
      whyConnections: 'Negative feedback via Rf holds Pin 2 at Virtual Ground (0 V), forcing I_in = I_f so gain depends solely on −Rf/Rin.',
      instrumentPlacement: 'Place CRO CH1 on Vin and CH2 on Pin 6 (Vo) to see 10× amplification and 180° phase inversion.',
      parameterSensitivity: 'Increasing Rf from 10 kΩ to 20 kΩ doubles the gain to −20 (saturating earlier at |Vin| ≈ 0.67 V).',
      polarityReversal: 'Missing Pin 4 or Pin 7 rail causes Vo to collapse or lock to a rail; missing Rf drives open-loop saturation.',
      graphShapeReason: 'Linear closed-loop gain holds strictly until the output stage hits its ±13.5 V supply headroom.',
    },
    observationTables: [
      {
        id: 't10-1',
        title: 'Table 10.1: Inverting Amplifier (Rin = 1 kΩ, Rf = 10 kΩ)',
        columns: [
          { key: 'vin', label: 'Vin', unit: 'V' },
          { key: 'vout_th', label: 'Vo Theoretical', unit: 'V' },
          { key: 'vout_prac', label: 'Vo Simulated', unit: 'V' },
          { key: 'err', label: '% Error', unit: '%' },
        ],
        xAxisKey: 'vin',
        yAxisKeys: ['vout_prac', 'vout_th'],
        xLabel: 'Input Voltage Vin (V)',
        yLabel: 'Output Voltage Vo (V)',
      },
    ],
    guidedSteps: [
      {
        id: 'g10-1',
        title: 'Power IC 741 (±15 V)',
        instruction: 'Verify Pin 7 (C29, row E) is wired to +15 V and Pin 4 (C31, row F) is wired to −15 V.',
        purpose: 'Provides dual-rail headroom for bipolar ±13.5 V output swing.',
      },
      {
        id: 'g10-2',
        title: 'Verify Gain Av = −10',
        instruction: 'Observe DMM DCV at Pin 6 (Vo) as Ch A Vin is adjusted from 0.2 V to 1.2 V.',
        purpose: 'Confirms Vo = −10 × Vin with Virtual Ground at Pin 2.',
      },
    ],
    preset: {
      components: [
        { id: 'c-vin', type: 'dc_supply_tap', label: 'Vin (Ch A)', col: 8, row: 7, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rin', type: 'resistor', label: 'Rin (1kΩ)', col: 18, row: 7, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-u1', type: 'opamp_741', label: 'U1 (LM741)', col: 28, row: 4, rotation: 0, props: { partNumber: 'LM741' } },
        { id: 'c-rf', type: 'resistor', label: 'Rf (10kΩ)', col: 36, row: 2, rotation: 0, props: { resistance: 10000 } },
        { id: 'c-vp', type: 'dc_supply_tap', label: '+15V Rail', col: 14, row: 1, rotation: 0, props: { channel: 'pos15' } },
        { id: 'c-vn', type: 'dc_supply_tap', label: '−15V Rail', col: 44, row: 7, rotation: 0, props: { channel: 'neg15' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 50, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r8', to: 'c18r8', color: '#eab308' }, // Vin -> Rin
        { id: 'w2', from: 'c22r8', to: 'c29r8', color: '#22c55e' }, // Rin -> Pin 2 (c29, bot)
        { id: 'w3', from: 'c29r9', to: 'c36r3', color: '#22c55e' }, // Pin 2 -> Rf left
        { id: 'w4', from: 'c40r3', to: 'c30r3', color: '#3b82f6' }, // Rf right -> Pin 6 (c30, top)
        { id: 'w5', from: 'c30r8', to: 'c50r8', color: '#1e293b' }, // Pin 3 (c30, bot) -> GND
        { id: 'w6', from: 'c14r2', to: 'c29r2', color: '#ef4444' }, // +15V -> Pin 7 (c29, top)
        { id: 'w7', from: 'c44r8', to: 'c31r8', color: '#f97316' }, // -15V -> Pin 4 (c31, bot)
        { id: 'w8', from: 'c10r8', to: 'c50r9', color: '#1e293b' }, // Vin- -> GND
        { id: 'w9', from: 'c16r2', to: 'c50r6', color: '#1e293b' }, // +15V return -> GND
        { id: 'w10', from: 'c46r8', to: 'c50r5', color: '#1e293b' }, // -15V return -> GND
      ],
      powerSupply: { enabled: true, chAVoltage: 0.5, dualRailEnabled: true },
      dmm: { mode: 'DCV', redProbe: 'c30r1', blackProbe: 'c50r6' },
    },
    altPresetName: 'Two-Input Inverting Summer (Adder)',
    altPreset: {
      components: [
        { id: 'c-v1', type: 'dc_supply_tap', label: 'V1 (Ch A)', col: 6, row: 7, rotation: 0, props: { channel: 'A' } },
        { id: 'c-v2', type: 'dc_supply_tap', label: 'V2 (Ch B)', col: 6, row: 2, rotation: 0, props: { channel: 'B' } },
        { id: 'c-r1', type: 'resistor', label: 'R1 (1kΩ)', col: 16, row: 7, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-r2', type: 'resistor', label: 'R2 (1kΩ)', col: 16, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-u1', type: 'opamp_741', label: 'U1 (LM741)', col: 28, row: 4, rotation: 0, props: { partNumber: 'LM741' } },
        { id: 'c-rf', type: 'resistor', label: 'Rf (1kΩ)', col: 36, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-vp', type: 'dc_supply_tap', label: '+15V Rail', col: 44, row: 2, rotation: 0, props: { channel: 'pos15' } },
        { id: 'c-vn', type: 'dc_supply_tap', label: '−15V Rail', col: 44, row: 7, rotation: 0, props: { channel: 'neg15' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 52, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c6r8', to: 'c16r8', color: '#eab308' },
        { id: 'w2', from: 'c6r3', to: 'c16r3', color: '#06b6d4' },
        { id: 'w3', from: 'c20r8', to: 'c29r8', color: '#22c55e' },
        { id: 'w4', from: 'c20r3', to: 'c29r7', color: '#22c55e' },
        { id: 'w5', from: 'c29r9', to: 'c36r3', color: '#22c55e' },
        { id: 'w6', from: 'c40r3', to: 'c30r3', color: '#3b82f6' },
        { id: 'w7', from: 'c30r8', to: 'c52r8', color: '#1e293b' },
        { id: 'w8', from: 'c44r3', to: 'c29r2', color: '#ef4444' },
        { id: 'w9', from: 'c44r8', to: 'c31r8', color: '#f97316' },
        { id: 'w10', from: 'c8r8', to: 'c52r9', color: '#1e293b' },
        { id: 'w11', from: 'c8r3', to: 'c52r6', color: '#1e293b' },
        { id: 'w12', from: 'c46r3', to: 'c52r5', color: '#1e293b' },
        { id: 'w13', from: 'c46r8', to: 'c52r5', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 2.0, chBVoltage: 3.0, dualRailEnabled: true },
      dmm: { mode: 'DCV', redProbe: 'c30r1', blackProbe: 'c52r6' },
    },
  },

  // =========================================================================
  // EXPERIMENT 11: Op-Amp Integrator & Differentiator (IC 741)
  // =========================================================================
  {
    id: 'exp-11',
    number: '11',
    sourcePages: 'Pages 59–62',
    title: 'Op-Amp Integrator and Differentiator (IC 741)',
    shortTitle: 'Op-Amp Int & Diff',
    category: 'Op-Amps (IC 741)',
    aim: 'To construct and analyze practical Op-Amp Differentiator and Integrator circuits using IC 741, apply a 1 kHz square-wave input, and observe and verify the differentiated (edge spike) and integrated (triangular) waveforms on a CRO.',
    apparatus: [
      'Operational Amplifier IC µA741 / LM741 (8-pin DIP) — 1 No.',
      'Dual Regulated DC Power Supply (±15 V DC) — 1 No.',
      'Resistors: 1 kΩ, 10 kΩ, 100 kΩ (2 each)',
      'Capacitors: 0.01 µF (103K) & 0.001 µF (102K) (2 each)',
      'Function Generator (1 kHz Square/Sine) & Dual-Trace CRO',
    ],
    requiredComponents: ['opamp_741', 'resistor', 'capacitor_ceramic', 'func_gen_tap', 'dc_supply_tap', 'ground'],
    procedure: [
      'Practical Integrator: Connect R1 = 10 kΩ to Pin 2, and place Cf = 0.01 µF in parallel with Rf = 100 kΩ between Pin 2 and Pin 6.',
      'Apply a 1 kHz, 2 Vpp symmetrical Square Wave (0 V offset) and observe the inverted Triangular Wave on CRO CH2.',
      'Switch to the Practical Differentiator preset (R1 = 1 kΩ, C1 = 0.01 µF at input; Rf = 10 kΩ, Cf = 0.001 µF in feedback).',
      'Observe sharp alternating exponential edge spikes on CRO CH2 aligned with every rising and falling edge of the square wave.',
    ],
    formulas: [
      { label: 'Differentiator', expression: 'V_o(t) = −R_f·C₁ · (dv_in / dt),  f_a = 1 / (2π R_f C₁)' },
      { label: 'Integrator', expression: 'V_o(t) = −(1 / R₁C_f) ∫ v_in dt,  V_o(pp) = V_m·(T/2) / (R₁C_f)' },
    ],
    precautions: [
      'Always include parallel Rf = 100 kΩ in the integrator to prevent DC offset saturation.',
      'Always include series R1 = 1 kΩ in the differentiator to suppress high-frequency oscillation.',
      'Keep input square wave symmetrical (0 V DC offset).',
    ],
    expectedTrend: 'Square In → Integrator = Inverted Triangular Wave (amplitude ∝ 1/f) | Square In → Differentiator = Inverted Edge Spikes.',
    expectedGraphDescription: 'CH1 Square Wave aligned vertically with CH2 Inverted Triangle (Integrator) or Alternating Spikes (Differentiator).',
    resultTemplate:
      'Practical IC 741 Integrator (square → inverted triangular wave) and Differentiator (square → inverted edge spikes) were verified on the CRO.',
    learnNotes: {
      whyConnections: 'Capacitor current i_C = C(dv/dt) makes the op-amp integrate when C is in feedback (low-pass) and differentiate when C is at the input (high-pass).',
      instrumentPlacement: 'Display CH1 (Square input) and CH2 (Pin 6 output) simultaneously in Dual-Trace CRO mode.',
      parameterSensitivity: 'Doubling the square-wave frequency halves the Integrator triangular peak-to-peak amplitude.',
      polarityReversal: 'Removing Rf = 100 kΩ from the integrator causes any tiny DC offset to ramp Vo straight to ±13.5 V saturation.',
      graphShapeReason: 'Integrating a constant positive voltage produces a negative-sloping ramp; differentiating a sharp rising edge produces a negative spike.',
    },
    observationTables: [
      {
        id: 't11-1',
        title: 'Table 11.1: Op-Amp Integrator & Differentiator Waveforms',
        columns: [
          { key: 'circuit', label: 'Circuit' },
          { key: 'freq', label: 'Freq', unit: 'Hz' },
          { key: 'vin_pp', label: 'Vin(pp)', unit: 'V' },
          { key: 'vout_pp', label: 'Vout(pp)', unit: 'V' },
          { key: 'shape', label: 'Observed Shape' },
        ],
      },
    ],
    guidedSteps: [
      {
        id: 'g11-1',
        title: 'Observe Integrator Triangular Wave',
        instruction: 'Open the Oscilloscope with 1 kHz Square Wave enabled to see CH2 trace an inverted triangle.',
        purpose: 'Verifies mathematical integration of a square wave into linear ramps.',
      },
      {
        id: 'g11-2',
        title: 'Switch to Differentiator Preset',
        instruction: 'Load the Practical Differentiator alternate preset to inspect exponential edge spikes.',
        purpose: 'Demonstrates high-pass differentiation of square-wave transitions.',
      },
    ],
    preset: {
      components: [
        { id: 'c-fg', type: 'func_gen_tap', label: 'FG (1kHz Sq)', col: 8, row: 7, rotation: 0, props: {} },
        { id: 'c-r1', type: 'resistor', label: 'R1 (10kΩ)', col: 18, row: 7, rotation: 0, props: { resistance: 10000 } },
        { id: 'c-u1', type: 'opamp_741', label: 'U1 (LM741)', col: 28, row: 4, rotation: 0, props: { partNumber: 'LM741' } },
        { id: 'c-cf', type: 'capacitor_ceramic', label: 'Cf (0.01µF)', col: 36, row: 1, rotation: 0, props: { capacitance: 1e-8 } },
        { id: 'c-rf', type: 'resistor', label: 'Rf (100kΩ)', col: 36, row: 3, rotation: 0, props: { resistance: 100000 } },
        { id: 'c-vp', type: 'dc_supply_tap', label: '+15V Rail', col: 14, row: 1, rotation: 0, props: { channel: 'pos15' } },
        { id: 'c-vn', type: 'dc_supply_tap', label: '−15V Rail', col: 44, row: 7, rotation: 0, props: { channel: 'neg15' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 50, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r8', to: 'c18r8', color: '#eab308' },
        { id: 'w2', from: 'c22r8', to: 'c29r8', color: '#22c55e' },
        { id: 'w3', from: 'c29r9', to: 'c36r4', color: '#22c55e' },
        { id: 'w4', from: 'c38r2', to: 'c40r2', color: '#3b82f6' }, // Cf right -> Rf right
        { id: 'w5', from: 'c40r4', to: 'c30r3', color: '#3b82f6' }, // Feedback -> Pin 6
        { id: 'w6', from: 'c30r8', to: 'c50r8', color: '#1e293b' }, // Pin 3 -> GND
        { id: 'w7', from: 'c14r2', to: 'c29r2', color: '#ef4444' }, // +15V -> Pin 7
        { id: 'w8', from: 'c44r8', to: 'c31r8', color: '#f97316' }, // -15V -> Pin 4
        { id: 'w9', from: 'c10r8', to: 'c50r9', color: '#1e293b' },
        { id: 'w10', from: 'c16r2', to: 'c50r6', color: '#1e293b' },
        { id: 'w11', from: 'c46r8', to: 'c50r5', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, dualRailEnabled: true },
      funcGen: { enabled: true, waveform: 'square', frequency: 1000, amplitudeVpp: 2.0, dcOffset: 0 },
      scope: { enabled: true, ch1Probe: 'c8r9', ch2Probe: 'c30r1', xyMode: false, ch1VoltsPerDiv: 2, ch2VoltsPerDiv: 2, timePerDivMs: 0.5 },
    },
    altPresetName: 'Practical Op-Amp Differentiator',
    altPreset: {
      components: [
        { id: 'c-fg', type: 'func_gen_tap', label: 'FG (1kHz Sq)', col: 6, row: 7, rotation: 0, props: {} },
        { id: 'c-r1', type: 'resistor', label: 'R1 (1kΩ)', col: 14, row: 7, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-c1', type: 'capacitor_ceramic', label: 'C1 (0.01µF)', col: 21, row: 7, rotation: 0, props: { capacitance: 1e-8 } },
        { id: 'c-u1', type: 'opamp_741', label: 'U1 (LM741)', col: 28, row: 4, rotation: 0, props: { partNumber: 'LM741' } },
        { id: 'c-cf', type: 'capacitor_ceramic', label: 'Cf (0.001µF)', col: 36, row: 1, rotation: 0, props: { capacitance: 1e-9 } },
        { id: 'c-rf', type: 'resistor', label: 'Rf (10kΩ)', col: 36, row: 3, rotation: 0, props: { resistance: 10000 } },
        { id: 'c-vp', type: 'dc_supply_tap', label: '+15V Rail', col: 14, row: 1, rotation: 0, props: { channel: 'pos15' } },
        { id: 'c-vn', type: 'dc_supply_tap', label: '−15V Rail', col: 44, row: 7, rotation: 0, props: { channel: 'neg15' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 50, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c6r8', to: 'c14r8', color: '#eab308' },
        { id: 'w2', from: 'c18r8', to: 'c21r8', color: '#eab308' },
        { id: 'w3', from: 'c23r8', to: 'c29r8', color: '#22c55e' },
        { id: 'w4', from: 'c29r9', to: 'c36r4', color: '#22c55e' },
        { id: 'w5', from: 'c38r2', to: 'c40r2', color: '#3b82f6' },
        { id: 'w6', from: 'c40r4', to: 'c30r3', color: '#3b82f6' },
        { id: 'w7', from: 'c30r8', to: 'c50r8', color: '#1e293b' },
        { id: 'w8', from: 'c14r2', to: 'c29r2', color: '#ef4444' },
        { id: 'w9', from: 'c44r8', to: 'c31r8', color: '#f97316' },
        { id: 'w10', from: 'c8r8', to: 'c50r9', color: '#1e293b' },
        { id: 'w11', from: 'c16r2', to: 'c50r6', color: '#1e293b' },
        { id: 'w12', from: 'c46r8', to: 'c50r5', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, dualRailEnabled: true },
      funcGen: { enabled: true, waveform: 'square', frequency: 1000, amplitudeVpp: 2.0, dcOffset: 0 },
      scope: { enabled: true, ch1Probe: 'c6r9', ch2Probe: 'c30r1', xyMode: false, ch1VoltsPerDiv: 2, ch2VoltsPerDiv: 5, timePerDivMs: 0.5 },
    },
  },

  // =========================================================================
  // EXPERIMENT 12: Interfacing LDR & LED with NI myRIO (PWM Intensity)
  // =========================================================================
  {
    id: 'exp-12',
    number: '12',
    sourcePages: 'Pages 63–70',
    title: 'Interfacing LDR & LED with NI myRIO (PWM Intensity Control)',
    shortTitle: 'myRIO LDR & LED',
    category: 'Embedded & Sensors',
    aim: 'To interface a Light Dependent Resistor (LDR) and LED with NI myRIO-1900 using LabVIEW, acquire ambient illumination via 12-bit analog input (AI0), and automatically control LED brightness inversely via PWM on DIO0/PWM0.',
    apparatus: [
      'NI myRIO-1900 Embedded Controller (Virtual Simulation Module) — 1 No.',
      'CdS Light Dependent Resistor (LDR, ~100 kΩ dark to ~1 kΩ bright) — 1 No.',
      '5 mm LED, BC547 NPN Transistor, 10 kΩ divider resistor, 2 × 220 Ω resistors',
    ],
    requiredComponents: ['myrio', 'ldr', 'resistor', 'bjt_npn', 'led', 'ground'],
    procedure: [
      'Connect the LDR (top, +5 V to AI0+) and 10 kΩ pull-down resistor (bottom, AI0+ to GND) as a voltage divider feeding myRIO AI0+ (Pin 33).',
      'Connect myRIO DIO0/PWM0 (Pin 17) through RB = 220 Ω to BC547 Base; wire Emitter to GND and Collector to LED Cathode.',
      'Connect LED Anode through Rled = 220 Ω to +5 V.',
      'Select the LDR component and vary Illumination from 0% (Dark) to 100% (Very Bright) in the Inspector.',
      'Record RLDR, AI0 voltage Vout, 12-bit ADC count (0–4095), inverse PWM duty cycle (%), and LED brightness.',
    ],
    formulas: [
      { label: 'LDR Voltage Divider', expression: 'V_out = V_cc × R_fixed / (R_LDR + R_fixed)' },
      { label: '12-bit ADC Count', expression: 'ADC = (V_out / 5 V) × 4095' },
      { label: 'PWM Duty Cycle', expression: 'Duty (%) = (T_ON / T) × 100%' },
    ],
    precautions: [
      'Always use 220 Ω resistors at both the LED anode and BC547 base.',
      'Verify LDR is on TOP (+5 V) and 10 kΩ is on BOTTOM (GND) so Vout rises with light.',
      'Note: NI myRIO-1900 is represented as a virtual software module simulating real ADC/PWM behavior.',
    ],
    expectedTrend: 'Ambient Light ↑ ⇒ RLDR ↓ (100k→1k) ⇒ AI0 Voltage ↑ (0.45→4.55 V) & ADC ↑ ⇒ PWM Duty ↓ (90→10%) ⇒ LED Dims.',
    expectedGraphDescription: 'Vout vs Illumination rises monotonically (0.45 V → 4.55 V) while PWM Duty Cycle falls inversely (90% → 10%).',
    resultTemplate:
      'The LDR sensor and LED were interfaced with the virtual NI myRIO-1900, achieving inverse automatic LED brightness control via PWM.',
    learnNotes: {
      whyConnections: 'Photoconductivity lowers LDR resistance in bright light; the voltage divider converts ΔR to ΔV for the 12-bit ADC, and BC547 buffers high LED current.',
      instrumentPlacement: 'Inspect live AI0 Voltage, 12-bit ADC, and PWM Duty Cycle in the Virtual NI myRIO panel.',
      parameterSensitivity: 'Swapping LDR and 10 kΩ reverses the Vout slope with respect to illumination.',
      polarityReversal: 'Reversing the LED prevents it from lighting even when PWM duty is 90%.',
      graphShapeReason: 'Because RLDR drops exponentially with illumination, Vout = 5·10k/(RLDR+10k) forms a smooth S-curve from 0.45 V to 4.55 V.',
    },
    observationTables: [
      {
        id: 't12-1',
        title: 'Table 12.1 & 12.2: LDR AI0 Acquisition & PWM LED Control',
        columns: [
          { key: 'illum', label: 'Illumination', unit: '%' },
          { key: 'r_ldr', label: 'RLDR', unit: 'kΩ' },
          { key: 'v_ai0', label: 'AI0 Vout', unit: 'V' },
          { key: 'adc', label: '12-bit ADC' },
          { key: 'pwm', label: 'PWM Duty', unit: '%' },
        ],
        xAxisKey: 'illum',
        yAxisKeys: ['v_ai0', 'pwm'],
        xLabel: 'Ambient Illumination (%)',
        yLabel: 'Vout (V) / PWM Duty (%)',
      },
    ],
    guidedSteps: [
      {
        id: 'g12-1',
        title: 'Vary LDR Illumination',
        instruction: 'Click the LDR component on the breadboard and drag the Illumination slider from Dark (0%) to Very Bright (100%).',
        purpose: 'Observes live AI0 ADC rise and inverse PWM LED dimming on the breadboard.',
      },
    ],
    preset: {
      components: [
        { id: 'c-ldr', type: 'ldr', label: 'LDR (CdS)', col: 10, row: 2, rotation: 0, props: { illumination: 20 } },
        { id: 'c-rfx', type: 'resistor', label: 'Rfixed (10kΩ)', col: 16, row: 2, rotation: 0, props: { resistance: 10000 } },
        { id: 'c-rio', type: 'myrio', label: 'NI myRIO', col: 26, row: 4, rotation: 0, props: { partNumber: 'NI myRIO-1900' } },
        { id: 'c-rb', type: 'resistor', label: 'RB (220Ω)', col: 34, row: 2, rotation: 0, props: { resistance: 220 } },
        { id: 'c-q1', type: 'bjt_npn', label: 'Q1 (BC547)', col: 41, row: 7, rotation: 0, props: { beta: 150, partNumber: 'BC547' } },
        { id: 'c-rled', type: 'resistor', label: 'Rled (220Ω)', col: 46, row: 2, rotation: 0, props: { resistance: 220 } },
        { id: 'c-led', type: 'led', label: 'LED1', col: 46, row: 7, rotation: 0, props: { ledColor: 'red' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 27, row: 8, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c26r6', to: 'c10r3', color: '#ef4444' }, // +5V (myRIO c26 bot) -> LDR p1
        { id: 'w2', from: 'c12r3', to: 'c16r3', color: '#eab308' }, // LDR p2 -> Rfixed p1
        { id: 'w3', from: 'c16r4', to: 'c28r6', color: '#22c55e' }, // Divider -> myRIO AI0+ (c28 bot)
        { id: 'w4', from: 'c20r3', to: 'c27r7', color: '#1e293b' }, // Rfixed p2 -> GND
        { id: 'w5', from: 'c29r3', to: 'c34r3', color: '#3b82f6' }, // myRIO DIO0 (c29 top) -> RB
        { id: 'w6', from: 'c38r3', to: 'c42r6', color: '#3b82f6' }, // RB -> BC547 Base (c42 bot)
        { id: 'w7', from: 'c43r6', to: 'c27r9', color: '#1e293b' }, // BC547 Emitter -> GND
        { id: 'w8', from: 'c26r7', to: 'c46r3', color: '#ef4444' }, // +5V -> Rled
        { id: 'w9', from: 'c50r3', to: 'c46r6', color: '#ef4444' }, // Rled -> LED Anode (c46 bot)
        { id: 'w10', from: 'c48r6', to: 'c41r6', color: '#f97316' }, // LED Cathode -> BC547 Collector (c41 bot)
      ],
      powerSupply: { enabled: true },
      myrio: { enabled: true, mode: 'ldr_pwm', thresholdTempC: 35, baudRate: 9600 },
      dmm: { mode: 'DCV', redProbe: 'c28r8', blackProbe: 'c27r8' },
    },
  },

  // =========================================================================
  // EXPERIMENT 13: Bluetooth (HC-05) & LM35 Temperature Thresholding (myRIO)
  // =========================================================================
  {
    id: 'exp-13',
    number: '13',
    sourcePages: 'Pages 71–77',
    title: 'Bluetooth (HC-05) & LM35 Temperature Thresholding (myRIO)',
    shortTitle: 'myRIO LM35 & BT',
    category: 'Embedded & Sensors',
    aim: 'To interface an LM35 precision temperature sensor (and NTC thermistor reference), an HC-05 Bluetooth UART module, and an active 5 V buzzer with NI myRIO-1900 for wireless temperature monitoring and automated alarm generation at T ≥ 35 °C.',
    apparatus: [
      'NI myRIO-1900 Embedded Controller (Virtual Simulation Module) — 1 No.',
      'HC-05 Bluetooth UART Module (2.4 GHz, 9600 bps) — 1 No.',
      'LM35 Precision Temperature Sensor (10 mV/°C) & NTC Thermistor (10 kΩ)',
      '5 V Active Buzzer + BC547 NPN Driver + 1 kΩ Base Resistor',
    ],
    requiredComponents: ['myrio', 'lm35', 'hc05', 'bjt_npn', 'resistor', 'buzzer', 'ground'],
    procedure: [
      'Connect LM35 Pin 1 (+5 V), Pin 2 (Vout → myRIO AI0+), and Pin 3 (GND).',
      'Cross-connect HC-05 UART lines: HC-05 TXD ↔ myRIO UART RX, HC-05 RXD ↔ myRIO UART TX (9600 bps).',
      'Connect myRIO DIO0 through 1 kΩ to BC547 Base to drive the 5 V Active Buzzer.',
      'Click the LM35 sensor and vary Temperature from 25 °C past the 35 °C threshold up to 48 °C.',
      'Observe the live Bluetooth Terminal switch from "Temperature Normal" to "HIGH TEMPERATURE ALERT" and the buzzer activate.',
    ],
    formulas: [
      { label: 'LM35 Conversion', expression: 'T (°C) = V_out / (10 mV/°C) = V_out (V) × 100' },
      { label: 'Threshold Logic', expression: 'If T ≥ 35 °C ⇒ DIO0 = HIGH (Buzzer ON) & BT Alert' },
    ],
    precautions: [
      'Always cross UART data lines (HC-05 TXD → myRIO RX, RXD → myRIO TX) and match 9600 bps baud rate.',
      'Verify LM35 pinout (Left = +5 V, Center = Vout, Right = GND) before powering ON.',
      'Use a BC547 transistor driver with a 1 kΩ base resistor for the active buzzer.',
    ],
    expectedTrend: 'Temp T ↑ ⇒ LM35 Vout ↑ (+10 mV/°C) | T < 35 °C ⇒ Buzzer OFF & Normal | T ≥ 35 °C ⇒ Buzzer ON & HIGH TEMPERATURE ALERT.',
    expectedGraphDescription: 'Temperature ramp crossing 35 °C threshold triggers a digital HIGH step on DIO0 and Bluetooth alert packets.',
    resultTemplate:
      'LM35 temperature sensor, HC-05 Bluetooth module, and 5 V buzzer were interfaced with virtual NI myRIO-1900, triggering alarm and alerts at T ≥ 35 °C.',
    learnNotes: {
      whyConnections: 'LM35 provides a linear 10 mV/°C voltage requiring no external calibration; BC547 isolates buzzer current from myRIO DIO0.',
      instrumentPlacement: 'Monitor live temperature, buzzer status, and 9600 bps Bluetooth terminal packets in the Virtual NI myRIO panel.',
      parameterSensitivity: 'You can adjust the threshold temperature (default 35 °C) in the NI myRIO panel and observe immediate comparator switching.',
      polarityReversal: 'Not crossing TXD/RXD prevents Bluetooth packets from reaching the mobile terminal.',
      graphShapeReason: 'Bandgap-referenced LM35 output is strictly linear (0.25 V at 25 °C → 0.35 V at 35 °C → 0.45 V at 45 °C).',
    },
    observationTables: [
      {
        id: 't13-1',
        title: 'Table 13.1: LM35 Temperature Thresholding & HC-05 Alert',
        columns: [
          { key: 'vout', label: 'LM35 Vout', unit: 'V' },
          { key: 'temp', label: 'Temp T', unit: '°C' },
          { key: 'buzzer', label: 'Buzzer State' },
          { key: 'bt', label: 'Bluetooth Message' },
        ],
        xAxisKey: 'temp',
        yAxisKeys: ['vout'],
        xLabel: 'Temperature T (°C)',
        yLabel: 'LM35 Output Vout (V)',
      },
    ],
    guidedSteps: [
      {
        id: 'g13-1',
        title: 'Heat LM35 Past 35 °C',
        instruction: 'Click LM35 on the breadboard and slide Temperature from 28 °C to 42 °C in the Inspector.',
        purpose: 'Triggers DIO0 HIGH, activates the 5 V buzzer, and transmits HIGH TEMPERATURE ALERT over virtual HC-05.',
      },
    ],
    preset: {
      components: [
        { id: 'c-lm35', type: 'lm35', label: 'LM35 Sensor', col: 10, row: 2, rotation: 0, props: { temperature: 28, partNumber: 'LM35' } },
        { id: 'c-rio', type: 'myrio', label: 'NI myRIO', col: 24, row: 4, rotation: 0, props: { partNumber: 'NI myRIO-1900' } },
        { id: 'c-hc05', type: 'hc05', label: 'HC-05 BT', col: 14, row: 7, rotation: 0, props: { partNumber: 'HC-05' } },
        { id: 'c-rb', type: 'resistor', label: 'RB (1kΩ)', col: 33, row: 2, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-q1', type: 'bjt_npn', label: 'Q1 (BC547)', col: 40, row: 7, rotation: 0, props: { beta: 150, partNumber: 'BC547' } },
        { id: 'c-buz', type: 'buzzer', label: '5V Buzzer', col: 45, row: 2, rotation: 0, props: { resistance: 250 } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 25, row: 8, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c24r6', to: 'c10r3', color: '#ef4444' }, // +5V -> LM35 VCC
        { id: 'w2', from: 'c11r3', to: 'c26r6', color: '#eab308' }, // LM35 Vout -> myRIO AI0+ (c26 bot)
        { id: 'w3', from: 'c12r3', to: 'c25r7', color: '#1e293b' }, // LM35 GND -> GND
        { id: 'w4', from: 'c24r7', to: 'c14r8', color: '#ef4444' }, // +5V -> HC-05 VCC
        { id: 'w5', from: 'c15r8', to: 'c25r9', color: '#1e293b' }, // HC-05 GND -> GND
        { id: 'w6', from: 'c16r8', to: 'c25r3', color: '#22c55e' }, // HC-05 TXD -> myRIO RX (c25 top)
        { id: 'w7', from: 'c17r8', to: 'c26r3', color: '#3b82f6' }, // HC-05 RXD -> myRIO TX (c26 top)
        { id: 'w8', from: 'c27r3', to: 'c33r3', color: '#f97316' }, // myRIO DIO0 (c27 top) -> RB
        { id: 'w9', from: 'c37r3', to: 'c41r6', color: '#f97316' }, // RB -> BC547 Base
        { id: 'w10', from: 'c42r6', to: 'c25r8', color: '#1e293b' }, // BC547 Emitter -> GND
        { id: 'w11', from: 'c24r8', to: 'c45r3', color: '#ef4444' }, // +5V -> Buzzer (+)
        { id: 'w12', from: 'c47r3', to: 'c40r6', color: '#06b6d4' }, // Buzzer (-) -> BC547 Collector
      ],
      powerSupply: { enabled: true },
      myrio: { enabled: true, mode: 'temp_bt', thresholdTempC: 35, baudRate: 9600 },
      dmm: { mode: 'DCV', redProbe: 'c26r8', blackProbe: 'c25r8' },
    },
  },
];
