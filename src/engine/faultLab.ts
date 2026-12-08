import { EXPERIMENTS } from '../data/experiments';
import { ExperimentPreset, PlacedComponent } from './types';

export type FaultDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type FaultCategoryId =
  | 'open_resistor'
  | 'short_resistor'
  | 'reversed_diode'
  | 'faulty_zener'
  | 'open_bjt_terminal'
  | 'swapped_bjt_pins'
  | 'faulty_capacitor'
  | 'reversed_supply'
  | 'disconnected_ground'
  | 'missing_opamp_rail'
  | 'excessive_load';

export const FAULT_CATEGORY_LABELS: Record<FaultCategoryId, string> = {
  open_resistor: 'Open-Circuit Resistor',
  short_resistor: 'Short-Circuit Resistor',
  reversed_diode: 'Reversed Diode Polarity',
  faulty_zener: 'Faulty / Open / Shorted Zener Diode',
  open_bjt_terminal: 'Open Transistor Terminal (B / C / E)',
  swapped_bjt_pins: 'Incorrect Transistor Pin Connection (B↔C)',
  faulty_capacitor: 'Faulty Filter / Coupling Capacitor (Open / Short)',
  reversed_supply: 'Incorrect Power Supply Polarity',
  disconnected_ground: 'Disconnected Ground Reference',
  missing_opamp_rail: 'Missing / Incorrect Op-Amp Supply Rail',
  excessive_load: 'Excessive Load Resistance / Overload (RL too low)',
};

export interface FaultScenarioDefinition {
  id: string;
  title: string;
  experimentId: string;
  difficulty: FaultDifficulty;
  symptomBrief: string;
  targetComponentId: string;
  targetComponentLabel: string;
  faultCategory: FaultCategoryId;
  hints: [string, string];
  explanation: string;
  applyFault: (preset: ExperimentPreset) => ExperimentPreset;
}

function clonePreset(p: ExperimentPreset): ExperimentPreset {
  return JSON.parse(JSON.stringify(p));
}

function patchComp(
  preset: ExperimentPreset,
  compId: string,
  updater: (c: PlacedComponent) => PlacedComponent
): ExperimentPreset {
  const next = clonePreset(preset);
  next.components = next.components.map((c) => (c.id === compId ? updater(c) : c));
  return next;
}

export const FAULT_SCENARIOS: FaultScenarioDefinition[] = [
  {
    id: 'flt-open-rs-diode',
    title: 'Zero Diode Current Despite 5 V Supply',
    experimentId: 'exp-3',
    difficulty: 'Beginner',
    symptomBrief:
      'In the Silicon Diode V–I circuit (Exp 3), Ch A is set to 5.0 V, yet the diode forward drop across D1 reads ~0.00 V and branch current is 0 mA.',
    targetComponentId: 'c-rs',
    targetComponentLabel: 'Rs (1kΩ)',
    faultCategory: 'open_resistor',
    hints: [
      'Measure the DC voltage before and after Rs (C18 and C22) relative to GND.',
      'Vs = 5.0 V appears at C18, while C22 sits at 0.0 V — Rs is open-circuited internally.',
    ],
    explanation:
      'An open-circuit series resistor Rs blocks all current from reaching D1 Anode, leaving the diode at 0 V with 0 mA forward current.',
    applyFault: (p) => patchComp(p, 'c-rs', (c) => ({ ...c, props: { ...c.props, faultMode: 'open' } })),
  },
  {
    id: 'flt-reversed-diode-hwr',
    title: 'Inverted Half-Wave Rectifier Output',
    experimentId: 'exp-5',
    difficulty: 'Beginner',
    symptomBrief:
      'The Half-Wave Rectifier (Exp 5) is powered by the 9-0-9 V 50 Hz transformer, but CRO CH2 shows negative half-cycles (Vdc ≈ −3.8 V) instead of positive pulses.',
    targetComponentId: 'c-d1',
    targetComponentLabel: 'D1 (BY127)',
    faultCategory: 'reversed_diode',
    hints: [
      'Check CRO CH2 waveform polarity or measure DCV across RL (C26 to GND).',
      'Negative rectified pulses indicate D1 (BY127) was inserted with Anode and Cathode reversed.',
    ],
    explanation:
      'Reversing BY127 causes conduction only during the negative transformer half-cycle, inverting the output DC polarity across RL.',
    applyFault: (p) => patchComp(p, 'c-d1', (c) => ({ ...c, props: { ...c.props, faultMode: 'reversed' } })),
  },
  {
    id: 'flt-reversed-psu-exp3',
    title: 'Negative Bias on Forward Diode Bench',
    experimentId: 'exp-3',
    difficulty: 'Beginner',
    symptomBrief:
      'Students expect ~0.7 V forward drop across BY127 (Exp 3), but DMM DCV across D1 reads −5.000 V and no current flows.',
    targetComponentId: 'c-psu',
    targetComponentLabel: 'Vs (Ch A)',
    faultCategory: 'reversed_supply',
    hints: [
      'Probe the Ch A Supply Tap (C10 relative to GND) with the DMM in DCV mode.',
      'The supply tap outputs −5.0 V instead of +5.0 V, reverse-biasing the diode.',
    ],
    explanation:
      'Incorrect power supply polarity applies −5 V to Rs and D1 Anode, putting BY127 deep into reverse bias with negligible leakage current.',
    applyFault: (p) => patchComp(p, 'c-psu', (c) => ({ ...c, props: { ...c.props, faultMode: 'reversed' } })),
  },
  {
    id: 'flt-faulty-zener-open',
    title: 'Unregulated 6.0 V+ Output on Zener Regulator',
    experimentId: 'exp-7',
    difficulty: 'Intermediate',
    symptomBrief:
      'With Vs = 14 V and Rs = RL = 1 kΩ (Exp 7), load voltage VL is supposed to clamp at 5.6 V, but instead it follows the resistor divider up to ~7.00 V.',
    targetComponentId: 'c-z1',
    targetComponentLabel: 'ECZ 5.6V',
    faultCategory: 'faulty_zener',
    hints: [
      'Compare VL = 7.0 V against the unloaded Rs/RL divider formula: 14 V × 1k/(1k+1k) = 7.0 V.',
      'Turn PSU OFF and test Z1 in DIODE mode — it reads OL in both directions (open Zener junction).',
    ],
    explanation:
      'When ECZ 5.6 V fails open-circuit, no Zener current flows to clamp the node, so VL rises linearly as Vs × RL/(Rs + RL).',
    applyFault: (p) => patchComp(p, 'c-z1', (c) => ({ ...c, props: { ...c.props, faultMode: 'open' } })),
  },
  {
    id: 'flt-short-rs-zener',
    title: 'Overloaded Zener Regulator Supply',
    experimentId: 'exp-7',
    difficulty: 'Intermediate',
    symptomBrief:
      'In the Zener Regulator (Exp 7, Vs = 12 V), Ch A current has spiked above 400 mA and VL exceeds 10 V.',
    targetComponentId: 'c-rs',
    targetComponentLabel: 'Rs (1kΩ)',
    faultCategory: 'short_resistor',
    hints: [
      'Measure the voltage drop across Rs (C16 to C20) — there is almost 0 V across Rs!',
      'Power OFF and measure Rs in OHM mode: it reads ~0.01–0.2 Ω (shorted resistor).',
    ],
    explanation:
      'A shorted series limiting resistor Rs places the full 12 V source directly across the 5.6 V Zener diode, causing massive overcurrent.',
    applyFault: (p) => patchComp(p, 'c-rs', (c) => ({ ...c, props: { ...c.props, faultMode: 'short' } })),
  },
  {
    id: 'flt-excessive-load-zener',
    title: 'Zener Drops Out of Regulation Under Heavy Load',
    experimentId: 'exp-7',
    difficulty: 'Intermediate',
    symptomBrief:
      'With Vs = 12 V and ECZ 5.6 V healthy (Exp 7), load voltage VL has collapsed to ~1.09 V instead of 5.6 V.',
    targetComponentId: 'c-rl',
    targetComponentLabel: 'RL (1kΩ)',
    faultCategory: 'excessive_load',
    hints: [
      'Remember RL,min = Rs·Vz / (Vs − Vz) = 875 Ω. Check the voltage and resistance across RL.',
      'Power OFF and measure RL in OHM mode — RL is set far too low (~100 Ω), loading down the divider below 5.6 V.',
    ],
    explanation:
      'With RL = 100 Ω and Rs = 1 kΩ, the Thevenin voltage 12 × 100/1100 = 1.09 V never reaches Vz = 5.6 V, dropping the Zener out of breakdown.',
    applyFault: (p) => patchComp(p, 'c-rl', (c) => ({ ...c, props: { ...c.props, resistance: 100 } })),
  },
  {
    id: 'flt-open-bjt-base',
    title: 'SL100 BJT Stuck in Cutoff (IC = 0 mA)',
    experimentId: 'exp-8',
    difficulty: 'Intermediate',
    symptomBrief:
      'In the BJT CE circuit (Exp 8, VBB = 4.7 V, VCC = 5.0 V), Collector-Emitter VCE sits at 5.00 V with zero collector current.',
    targetComponentId: 'c-q1',
    targetComponentLabel: 'Q1 (SL100)',
    faultCategory: 'open_bjt_terminal',
    hints: [
      'Measure DCV at Q1 Base (C27) vs Emitter (C28): V_B is floating near 4.7 V instead of ~0.68 V!',
      'Power OFF and test Q1 B–E in DMM DIODE mode — it reads OL, revealing an open Base bond.',
    ],
    explanation:
      'An open Base terminal prevents base current IB from entering the B–E junction, leaving V_B pulled up to VBB and IC = 0 mA.',
    applyFault: (p) => patchComp(p, 'c-q1', (c) => ({ ...c, props: { ...c.props, faultMode: 'open_base' } })),
  },
  {
    id: 'flt-swapped-bjt-pins',
    title: 'Abnormal Collector Current & Low Base Voltage',
    experimentId: 'exp-8',
    difficulty: 'Advanced',
    symptomBrief:
      'In Exp 8 (VBB = 4.7 V, VCC = 5.0 V), Collector is drawing huge current (> 100 mA) while VCE is stuck near 0.7 V and Base voltage is 5.0 V.',
    targetComponentId: 'c-q1',
    targetComponentLabel: 'Q1 (SL100)',
    faultCategory: 'swapped_bjt_pins',
    hints: [
      'Measure DCV at Collector (C26) and Base (C27): C26 is at ~0.7 V and C27 is at 5.0 V!',
      'VCC (5.0 V) is hitting the Base junction directly while RB limits Collector — Base and Collector pins are swapped.',
    ],
    explanation:
      'Swapping Collector and Base connects the 5 V VCC rail straight across the B–E diode (pulling huge forward current) while RB sits on the Collector.',
    applyFault: (p) => patchComp(p, 'c-q1', (c) => ({ ...c, props: { ...c.props, faultMode: 'swapped_bc' } })),
  },
  {
    id: 'flt-open-cap-hwr',
    title: 'Filtered HWR Shows Massive 12 Vpp Ripple',
    experimentId: 'exp-5',
    difficulty: 'Intermediate',
    symptomBrief:
      'This HWR circuit includes a 470 µF filter capacitor (Exp 5 Part B), yet CRO CH2 still shows unfiltered 50 Hz half-sine pulses with ripple r > 1.0.',
    targetComponentId: 'c-cf',
    targetComponentLabel: 'C (470µF)',
    faultCategory: 'faulty_capacitor',
    hints: [
      'Inspect CRO CH2 waveform: Vdc is ~3.8 V instead of ~11 V, meaning no peak hold is occurring.',
      'Turn OFF AC & PSU and test C (470 µF) in DMM CAP mode — it reads 0 pF (dried-out / open electrolytic).',
    ],
    explanation:
      'An open-circuited 470 µF filter capacitor provides zero charge storage during negative half-cycles, reverting the circuit to unfiltered HWR output.',
    applyFault: (p) => patchComp(p, 'c-cf', (c) => ({ ...c, props: { ...c.props, faultMode: 'open' } })),
  },
  {
    id: 'flt-missing-opamp-rail',
    title: 'IC 741 Inverting Amplifier Output Collapsed to 0 V',
    experimentId: 'exp-10',
    difficulty: 'Beginner',
    symptomBrief:
      'With Vin = 0.5 V (Exp 10), Vo at IC 741 Pin 6 should be −5.00 V, but it reads ~0.00 V and Virtual Ground at Pin 2 is lost.',
    targetComponentId: 'c-vp',
    targetComponentLabel: '+15V Rail',
    faultCategory: 'missing_opamp_rail',
    hints: [
      'Measure DCV at IC 741 Pin 7 (C29, row E) and Pin 4 (C31, row F) relative to GND.',
      'Pin 4 reads −15 V, but Pin 7 reads 0 V — the +15 V supply rail tap is open/disconnected.',
    ],
    explanation:
      'Without the +15 V rail at Pin 7, the LM741 internal bias stages cannot power up, leaving Pin 6 high-impedance near 0 V.',
    applyFault: (p) => patchComp(p, 'c-vp', (c) => ({ ...c, props: { ...c.props, faultMode: 'open' } })),
  },
  {
    id: 'flt-disconnected-gnd-opamp',
    title: 'Floating Ground Reference Corrupts Amplifier Output',
    experimentId: 'exp-10',
    difficulty: 'Advanced',
    symptomBrief:
      'All power rails and resistors look nominal on the IC 741 Inverting Amplifier (Exp 10), yet Pin 3 (+) is no longer at 0 V and Vo has drifted wildly.',
    targetComponentId: 'c-gnd',
    targetComponentLabel: 'GND',
    faultCategory: 'disconnected_ground',
    hints: [
      'Measure DCV on IC 741 Pin 3 (C30, row F) relative to the bench GND terminal.',
      'Pin 3 and the GND tie-point are floating away from 0 V — the circuit GND reference terminal is open!',
    ],
    explanation:
      'When the breadboard ground terminal disconnects, Pin 3 (+) and return paths float relative to the ±15 V bench reference, destroying the virtual ground.',
    applyFault: (p) => patchComp(p, 'c-gnd', (c) => ({ ...c, props: { ...c.props, faultMode: 'open' } })),
  },
];

export interface ActiveFaultSession {
  scenario: FaultScenarioDefinition;
  startedAt: number;
  measurementsUsed: number;
  hintsUsed: number;
  submitted: boolean;
  chosenComponentId: string | null;
  chosenCategory: FaultCategoryId | null;
  score: number | null;
  passed: boolean | null;
  feedback: string | null;
}

export function buildFaultPreset(scenario: FaultScenarioDefinition): ExperimentPreset {
  const exp = EXPERIMENTS.find((e) => e.id === scenario.experimentId);
  if (!exp) {
    throw new Error(`Experiment ${scenario.experimentId} not found for fault scenario ${scenario.id}`);
  }
  const base =
    scenario.id === 'flt-open-cap-hwr' && exp.altPreset ? exp.altPreset : exp.preset;
  return scenario.applyFault(base);
}

export function pickRandomFaultScenario(
  difficulty?: FaultDifficulty,
  excludeId?: string | null
): FaultScenarioDefinition {
  const pool = FAULT_SCENARIOS.filter(
    (s) => (!difficulty || s.difficulty === difficulty) && s.id !== excludeId
  );
  const candidates = pool.length > 0 ? pool : FAULT_SCENARIOS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function gradeFaultDiagnosis(params: {
  scenario: FaultScenarioDefinition;
  chosenComponentId: string;
  chosenCategory: FaultCategoryId;
  measurementsUsed: number;
  hintsUsed: number;
  elapsedSeconds: number;
}): { passed: boolean; score: number; feedback: string } {
  const { scenario, chosenComponentId, chosenCategory, measurementsUsed, hintsUsed, elapsedSeconds } = params;
  const compMatch = chosenComponentId === scenario.targetComponentId;
  const catMatch = chosenCategory === scenario.faultCategory;
  const passed = compMatch && catMatch;

  if (!passed) {
    const partial = compMatch || catMatch ? 25 : 0;
    const msg = compMatch
      ? `You identified the faulty component (${scenario.targetComponentLabel}), but the fault type was "${FAULT_CATEGORY_LABELS[scenario.faultCategory]}".`
      : catMatch
        ? `Right fault category (${FAULT_CATEGORY_LABELS[scenario.faultCategory]}), but it occurred on ${scenario.targetComponentLabel}.`
        : `Incorrect diagnosis. The actual fault was "${FAULT_CATEGORY_LABELS[scenario.faultCategory]}" on ${scenario.targetComponentLabel}.`;
    return { passed: false, score: partial, feedback: msg };
  }

  // Score out of 100: penalize excessive hints (-15 each), extra measurements (>6 -> -2 each), slow time (>180s -> -1 per 15s)
  const hintPenalty = hintsUsed * 15;
  const measPenalty = Math.max(0, measurementsUsed - 6) * 2;
  const timePenalty = Math.min(15, Math.floor(Math.max(0, elapsedSeconds - 120) / 15));
  const score = Math.max(40, 100 - hintPenalty - measPenalty - timePenalty);

  return {
    passed: true,
    score,
    feedback: `Exact diagnosis! Located "${FAULT_CATEGORY_LABELS[scenario.faultCategory]}" on ${scenario.targetComponentLabel} using ${measurementsUsed} measurement(s) and ${hintsUsed} hint(s).`,
  };
}
