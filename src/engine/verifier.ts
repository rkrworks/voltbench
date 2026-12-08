import { COMPONENT_LIBRARY } from '../data/components';
import { buildBreadboardConnectivity, getComponentPinHoles } from './breadboard';
import {
  ChallengeDefinition,
  ExperimentRecord,
  PlacedComponent,
  SimulationDiagnostic,
  SimulationResult,
  Wire,
} from './types';

export interface VerificationReport {
  passed: boolean;
  score: number;
  summary: string;
  issues: SimulationDiagnostic[];
}

/**
 * Smart Circuit Verifier: inspects actual electrical netlist, polarity, power rails,
 * required component types, and instrument readings against the selected CBIT experiment.
 */
export function verifyExperimentCircuit(
  experiment: ExperimentRecord,
  components: PlacedComponent[],
  wires: Wire[],
  sim: SimulationResult
): VerificationReport {
  const issues: SimulationDiagnostic[] = [];
  const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);

  // 1. Check required component types (skip optional ones when alt preset used)
  const presentTypes = new Set(components.map((c) => c.type));
  const missingTypes: string[] = [];
  for (const req of experiment.requiredComponents) {
    // Allow either diode_si or diode_zener in Exp 3 depending on part
    if (experiment.id === 'exp-3' && (req === 'diode_si' || req === 'diode_zener')) {
      if (!presentTypes.has('diode_si') && !presentTypes.has('diode_zener')) {
        missingTypes.push('Silicon or Zener Diode');
      }
      continue;
    }
    // Allow capacitor_electrolytic to be optional in unfiltered rectifier Part A
    if ((experiment.id === 'exp-5' || experiment.id === 'exp-6') && req === 'capacitor_electrolytic') {
      continue;
    }
    // Allow either dc_supply_tap or func_gen_tap in Exp 10
    if (experiment.id === 'exp-10' && (req === 'dc_supply_tap' || req === 'func_gen_tap')) {
      if (!presentTypes.has('dc_supply_tap') && !presentTypes.has('func_gen_tap')) {
        missingTypes.push('Input Source (DC or Function Generator)');
      }
      continue;
    }
    if (!presentTypes.has(req)) {
      missingTypes.push(COMPONENT_LIBRARY[req]?.shortName ?? req);
    }
  }

  if (missingTypes.length > 0) {
    issues.push({
      id: 'verify-missing-comps',
      severity: 'error',
      title: 'Missing Required Components',
      message: `Add the following to your breadboard: ${Array.from(new Set(missingTypes)).join(', ')}.`,
    });
  }

  // 2. Check for floating / disconnected components (skip Exp 1 & 2 where components are isolated for inspection/DMM)
  if (experiment.id !== 'exp-1' && experiment.id !== 'exp-2') {
    for (const comp of components) {
      if (comp.type === 'ground') continue;
      const def = COMPONENT_LIBRARY[comp.type];
      if (!def) continue;
      const pins = getComponentPinHoles(comp, def);
      let connectedPins = 0;
      for (const h of Object.values(pins)) {
        const node = conn.getNodeForHole(h);
        // Count how many other pins or wires share this node
        let shared = false;
        for (const w of wires) {
          if (conn.getNodeForHole(w.from) === node || conn.getNodeForHole(w.to) === node) {
            shared = true;
            break;
          }
        }
        if (shared) connectedPins++;
      }
      if (connectedPins === 0) {
        issues.push({
          id: `verify-unwired-${comp.id}`,
          severity: 'warning',
          title: `${comp.label} is not wired`,
          message: `Component ${comp.label} has no jumper wires connected to its terminals.`,
          componentId: comp.id,
        });
      }
    }
  }

  // 3. Include electrical solver errors/warnings
  for (const d of sim.diagnostics) {
    if (d.severity === 'error' || d.severity === 'warning') {
      issues.push(d);
    }
  }

  // 4. Experiment-specific electrical checks
  if (experiment.id === 'exp-7') {
    const zener = components.find((c) => c.type === 'diode_zener');
    if (zener) {
      const res = sim.components[zener.id];
      if (res && res.pinVoltages['anode'] > res.pinVoltages['cathode'] + 0.3) {
        issues.push({
          id: 'verify-zener-fwd',
          severity: 'error',
          title: 'Zener Diode is Forward-Biased',
          message: `${zener.label} is conducting in forward bias (~0.7 V). Rotate it 180° so Cathode faces Rs for 5.6 V regulation.`,
          componentId: zener.id,
        });
      }
    }
  }

  if (experiment.id === 'exp-10' || experiment.id === 'exp-11') {
    const opamp = components.find((c) => c.type === 'opamp_741');
    if (opamp) {
      const pins = getComponentPinHoles(opamp, COMPONENT_LIBRARY.opamp_741);
      const nPin3 = conn.getNodeForHole(pins['p3']);
      if (nPin3 !== 0) {
        issues.push({
          id: 'verify-opamp-pin3',
          severity: 'error',
          title: 'IC 741 Pin 3 (+) Not Grounded',
          message: 'Connect Non-Inverting Input (Pin 3) to GND (0 V) for inverting op-amp operation.',
          componentId: opamp.id,
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warning').length;
  const score = Math.max(0, 100 - errorCount * 30 - warnCount * 10);
  const passed = errorCount === 0;

  return {
    passed,
    score,
    summary: passed
      ? warnCount === 0
        ? `Circuit verified cleanly for Exp ${experiment.number} (${score}/100). Ready to record observations.`
        : `Circuit electrically valid with ${warnCount} advisory warning(s) (${score}/100).`
      : `Found ${errorCount} connection/polarity error(s). Inspect highlighted items below.`,
    issues,
  };
}

/**
 * Interactive Practice Challenges (Phase 5.5) with real simulation-driven grading.
 */
export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'ch-opamp-gain',
    title: 'Precision −10× Inverting Amplifier',
    difficulty: 'Beginner',
    description:
      'An IC 741 Inverting Amplifier is pre-wired with Rin = 1 kΩ and Vin = 0.5 V, but Rf is currently set to 2.2 kΩ.',
    objective: 'Adjust Rf so the output voltage Vo at Pin 6 reaches −5.00 V (±0.15 V) with gain Av = −10.',
    points: 100,
    hint: 'Use Av = −Rf / Rin. With Rin = 1 kΩ, set Rf = 10 kΩ in the Inspector.',
    starterPreset: {
      components: [
        { id: 'c-vin', type: 'dc_supply_tap', label: 'Vin (Ch A)', col: 8, row: 7, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rin', type: 'resistor', label: 'Rin (1kΩ)', col: 18, row: 7, rotation: 0, props: { resistance: 1000 } },
        { id: 'c-u1', type: 'opamp_741', label: 'U1 (LM741)', col: 28, row: 4, rotation: 0, props: { partNumber: 'LM741' } },
        { id: 'c-rf', type: 'resistor', label: 'Rf', col: 36, row: 2, rotation: 0, props: { resistance: 2200 } },
        { id: 'c-vp', type: 'dc_supply_tap', label: '+15V', col: 14, row: 1, rotation: 0, props: { channel: 'pos15' } },
        { id: 'c-vn', type: 'dc_supply_tap', label: '−15V', col: 44, row: 7, rotation: 0, props: { channel: 'neg15' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 50, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r8', to: 'c18r8', color: '#eab308' },
        { id: 'w2', from: 'c22r8', to: 'c29r8', color: '#22c55e' },
        { id: 'w3', from: 'c29r9', to: 'c36r3', color: '#22c55e' },
        { id: 'w4', from: 'c40r3', to: 'c30r3', color: '#3b82f6' },
        { id: 'w5', from: 'c30r8', to: 'c50r8', color: '#1e293b' },
        { id: 'w6', from: 'c14r2', to: 'c29r2', color: '#ef4444' },
        { id: 'w7', from: 'c44r8', to: 'c31r8', color: '#f97316' },
        { id: 'w8', from: 'c10r8', to: 'c50r9', color: '#1e293b' },
        { id: 'w9', from: 'c16r2', to: 'c50r6', color: '#1e293b' },
        { id: 'w10', from: 'c46r8', to: 'c50r5', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 0.5, dualRailEnabled: true },
      dmm: { mode: 'DCV', redProbe: 'c30r1', blackProbe: 'c50r6' },
    },
    evaluate: (components, _wires, sim) => {
      const u1 = components.find((c) => c.type === 'opamp_741');
      const vo = u1 ? sim.components[u1.id]?.pinVoltages['p6'] ?? 0 : 0;
      const passed = Math.abs(vo - -5.0) <= 0.15;
      return {
        passed,
        score: passed ? 100 : Math.max(10, Math.round(100 - Math.abs(vo + 5) * 15)),
        feedback: passed
          ? `Exact match! Measured Vo = ${vo.toFixed(3)} V (Av = −10.0).`
          : `Current Vo = ${vo.toFixed(3)} V. Target is −5.00 V (adjust Rf to 10 kΩ).`,
      };
    },
  },
  {
    id: 'ch-zener-fix',
    title: 'Fix the Reversed Zener Regulator',
    difficulty: 'Beginner',
    description:
      'A student wired an ECZ 5.6 V Zener regulator, but the load voltage is stuck near 0.7 V instead of 5.6 V.',
    objective: 'Correct the Zener diode polarity so VL regulates cleanly at 5.6 V (±0.25 V) with Vs = 12 V.',
    points: 100,
    hint: 'Select Z1 (ECZ 5.6V) and rotate it 180° (press R) so Cathode connects to Rs.',
    starterPreset: {
      components: [
        { id: 'c-psu', type: 'dc_supply_tap', label: 'Vs (12V)', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-rs', type: 'resistor', label: 'Rs (1kΩ)', col: 16, row: 2, rotation: 0, props: { resistance: 1000 } },
        // Deliberately forward biased!
        { id: 'c-z1', type: 'diode_zener', label: 'Z1 (5.6V)', col: 24, row: 2, rotation: 0, props: { vz: 5.6, partNumber: 'ECZ 5.6V' } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 24, row: 7, rotation: 0, props: { resistance: 1000 } },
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
    evaluate: (components, _wires, sim) => {
      const rl = components.find((c) => c.type === 'variable_resistor');
      const vl = rl
        ? Math.abs((sim.components[rl.id]?.pinVoltages['p1'] ?? 0) - (sim.components[rl.id]?.pinVoltages['p2'] ?? 0))
        : 0;
      const passed = Math.abs(vl - 5.6) <= 0.25;
      return {
        passed,
        score: passed ? 100 : 20,
        feedback: passed
          ? `Regulated! Load voltage VL = ${vl.toFixed(2)} V (Zener properly reverse-biased).`
          : `Load voltage is ${vl.toFixed(2)} V (still forward-clamped or unregulated). Reverse Z1 polarity.`,
      };
    },
  },
  {
    id: 'ch-rectifier-filter',
    title: 'Low-Ripple Filtered Rectifier',
    difficulty: 'Intermediate',
    description:
      'An unfiltered Half-Wave Rectifier has a huge ripple factor (~1.21). Add a 470 µF filter capacitor across RL = 1 kΩ.',
    objective: 'Achieve DC output Vdc > 9.5 V and Ripple Factor r < 0.08 on CRO CH2.',
    points: 150,
    hint: 'Connect an Electrolytic Capacitor (470 µF) with (+) to D1 Cathode (col 26) and (−) to GND (col 34).',
    starterPreset: {
      components: [
        { id: 'c-tx', type: 'ac_transformer', label: 'T1 (9-0-9V)', col: 10, row: 2, rotation: 0, props: { voltage: 9 } },
        { id: 'c-d1', type: 'diode_si', label: 'D1 (BY127)', col: 18, row: 2, rotation: 0, props: { vf: 0.7 } },
        { id: 'c-rl', type: 'variable_resistor', label: 'RL (1kΩ)', col: 26, row: 2, rotation: 0, props: { resistance: 1000 } },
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
    },
    evaluate: (_components, _wires, sim) => {
      const vdc = sim.scope.ch2Vdc;
      const vac = sim.scope.ch2VacRms;
      const r = vdc > 0.1 ? vac / vdc : 99;
      const passed = vdc > 9.5 && r < 0.08;
      return {
        passed,
        score: passed ? 150 : 30,
        feedback: passed
          ? `Excellent filtering! Vdc = ${vdc.toFixed(2)} V, Ripple r = ${r.toFixed(4)}.`
          : `Current Vdc = ${vdc.toFixed(2)} V, Ripple r = ${r.toFixed(2)}. Add a 470 µF electrolytic capacitor in parallel with RL.`,
      };
    },
  },
  {
    id: 'ch-rc-45deg',
    title: 'Tune a 45° RC Phase Shifter',
    difficulty: 'Intermediate',
    description:
      'An RC phase-shift network driven by a 1 kHz sine wave (C = 0.1 µF) currently has R = 4.7 kΩ.',
    objective: 'Tune R so the CRO Lissajous phase shift φ equals 45° (±3°).',
    points: 120,
    hint: 'For φ = 45°, tan(45°) = 1 ⇒ R = 1 / (2π × 1000 × 0.1×10⁻⁶) ≈ 1592 Ω.',
    starterPreset: {
      components: [
        { id: 'c-fg', type: 'func_gen_tap', label: 'FG (1kHz)', col: 10, row: 2, rotation: 0, props: {} },
        { id: 'c-r1', type: 'variable_resistor', label: 'R', col: 18, row: 2, rotation: 0, props: { resistance: 4700, maxResistance: 10000 } },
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
    evaluate: (_components, _wires, sim) => {
      const phi = sim.scope.phaseShiftDeg;
      const passed = Math.abs(phi - 45) <= 3.5;
      return {
        passed,
        score: passed ? 120 : Math.max(15, Math.round(120 - Math.abs(phi - 45) * 3)),
        feedback: passed
          ? `Spot on! Lissajous phase shift φ = ${phi.toFixed(1)}°.`
          : `Current phase shift φ = ${phi.toFixed(1)}°. Target is 45° (tune R near 1.6 kΩ).`,
      };
    },
  },
  {
    id: 'ch-bjt-switch',
    title: 'NPN Transistor LED Switch',
    difficulty: 'Beginner',
    description:
      'Drive a Red LED using a BC547 NPN transistor switch from a 5 V supply.',
    objective: 'Turn the LED ON with safe forward current between 5 mA and 22 mA.',
    points: 100,
    hint: 'Turn ON Power Supply Ch A (5 V) and ensure the SPST switch S1 is closed.',
    starterPreset: {
      components: [
        { id: 'c-psu', type: 'dc_supply_tap', label: '5V Supply', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
        { id: 'c-sw', type: 'switch_spst', label: 'S1', col: 14, row: 7, rotation: 0, props: { closed: false } },
        { id: 'c-rb', type: 'resistor', label: 'RB (4.7kΩ)', col: 19, row: 7, rotation: 0, props: { resistance: 4700 } },
        { id: 'c-q1', type: 'bjt_npn', label: 'Q1 (BC547)', col: 26, row: 7, rotation: 0, props: { beta: 150, partNumber: 'BC547' } },
        { id: 'c-rled', type: 'resistor', label: 'Rled (220Ω)', col: 26, row: 2, rotation: 0, props: { resistance: 220 } },
        { id: 'c-led', type: 'led', label: 'LED1', col: 33, row: 2, rotation: 0, props: { ledColor: 'red' } },
        { id: 'c-gnd', type: 'ground', label: 'GND', col: 36, row: 7, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: 'c8r3', to: 'c26r3', color: '#ef4444' },
        { id: 'w2', from: 'c8r4', to: 'c14r6', color: '#ef4444' },
        { id: 'w3', from: 'c16r6', to: 'c19r6', color: '#eab308' },
        { id: 'w4', from: 'c23r6', to: 'c27r6', color: '#22c55e' }, // RB -> Base
        { id: 'w5', from: 'c30r3', to: 'c33r3', color: '#ef4444' }, // Rled -> LED Anode
        { id: 'w6', from: 'c35r3', to: 'c26r6', color: '#f97316' }, // LED Cathode -> Collector
        { id: 'w7', from: 'c28r6', to: 'c36r6', color: '#1e293b' }, // Emitter -> GND
        { id: 'w8', from: 'c10r3', to: 'c36r8', color: '#1e293b' },
      ],
      powerSupply: { enabled: true, chAVoltage: 5.0 },
    },
    evaluate: (components, _wires, sim) => {
      const led = components.find((c) => c.type === 'led');
      const iMa = led ? (sim.components[led.id]?.current ?? 0) * 1000 : 0;
      const passed = iMa >= 5 && iMa <= 22;
      return {
        passed,
        score: passed ? 100 : 25,
        feedback: passed
          ? `LED ON safely at ${iMa.toFixed(1)} mA via saturated BC547 switch!`
          : `Current LED current is ${iMa.toFixed(1)} mA (target 5–22 mA). Close switch S1 to drive the base.`,
      };
    },
  },
  {
    id: 'ch-faulty-diode',
    title: 'Identify the Faulty Diode (DMM Test)',
    difficulty: 'Intermediate',
    description:
      'Three BY127 diodes are isolated on the breadboard: one is Good, one is Open, and one is Shorted. Use the DMM in DIODE mode to probe all three.',
    objective: 'Place the DMM Red & Black probes across the SHORTED diode (reads 0.000 V).',
    points: 120,
    hint: 'Switch DMM to DIODE mode and test D1 (C10–C14), D2 (C22–C26), and D3 (C34–C38).',
    starterPreset: {
      components: [
        { id: 'c-d1', type: 'diode_si', label: 'D1', col: 10, row: 2, rotation: 0, props: { faultMode: 'normal', partNumber: 'BY127' } },
        { id: 'c-d2', type: 'diode_si', label: 'D2', col: 22, row: 2, rotation: 0, props: { faultMode: 'open', partNumber: 'BY127' } },
        { id: 'c-d3', type: 'diode_si', label: 'D3', col: 34, row: 2, rotation: 0, props: { faultMode: 'short', partNumber: 'BY127' } },
      ],
      wires: [],
      powerSupply: { enabled: false },
      dmm: { mode: 'DIODE', redProbe: 'c10r3', blackProbe: 'c14r3' },
    },
    evaluate: (_components, _wires, sim) => {
      const passed = sim.dmm.display === '0.000 V';
      return {
        passed,
        score: passed ? 120 : 20,
        feedback: passed
          ? 'Found it! D3 reads 0.000 V in both directions — internally shorted junction.'
          : `DMM currently reads "${sim.dmm.display}". Probe each diode in DIODE mode to locate the 0.000 V shorted unit.`,
      };
    },
  },
];
