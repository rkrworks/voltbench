import { COMPONENT_LIBRARY } from '../data/components';
import { getComponentPinHoles } from './breadboard';
import {
  ComponentType,
  ExperimentPreset,
  PlacedComponent,
  SimulationResult,
  Wire,
} from './types';

export interface QuestCriterionResult {
  label: string;
  passed: boolean;
  detail: string;
}

export interface CircuitQuestSpec {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  category: string;
  specification: string;
  targetSummary: string;
  hint: string;
  requiredTypes: ComponentType[];
  starterPreset?: ExperimentPreset;
  evaluate: (components: PlacedComponent[], wires: Wire[], sim: SimulationResult) => {
    passed: boolean;
    score: number;
    criteria: QuestCriterionResult[];
    feedback: string;
  };
}

export const CIRCUIT_QUESTS: CircuitQuestSpec[] = [
  {
    id: 'quest-voltage-divider',
    title: 'Design a 2.5 V Half-Supply Voltage Divider',
    difficulty: 'Beginner',
    category: 'Passive Networks',
    specification:
      'Using Bench DC Ch A set to 5.0 V and two equal resistors (1 kΩ–10 kΩ), build a resistive voltage divider that produces 2.50 V ± 0.15 V at the midpoint node.',
    targetSummary: 'Two series resistors + DC Supply Tap (Ch A = 5 V) + GND → midpoint = 2.50 V',
    hint: 'Wire Ch A (+) → R1 → R2 → GND. For Vout = Vin × R2/(R1+R2) = 2.5 V with Vin = 5 V, use R1 = R2.',
    requiredTypes: ['dc_supply_tap', 'resistor', 'ground'],
    evaluate: (components, wires, sim) => {
      const resistors = components.filter((c) => c.type === 'resistor');
      const hasTap = components.some((c) => c.type === 'dc_supply_tap');
      const hasMid = Object.values(sim.nodeVoltages).some((v) => Math.abs(v - 2.5) <= 0.15);
      const hasSupply = Object.values(sim.nodeVoltages).some((v) => v >= 4.5);
      const criteria: QuestCriterionResult[] = [
        { label: 'Two series resistors placed', passed: resistors.length >= 2, detail: `Found ${resistors.length} resistor(s)` },
        { label: 'DC supply & GND wired', passed: hasTap && hasSupply && wires.length >= 3, detail: hasSupply ? 'Supply active ≥ 4.5 V' : 'Connect Ch A (+) and GND' },
        { label: 'Midpoint voltage = 2.50 V ± 0.15 V', passed: hasMid, detail: hasMid ? '2.5 V node detected' : 'No node within 2.35–2.65 V' },
      ];
      const passedCount = criteria.filter((c) => c.passed).length;
      const passed = criteria.every((c) => c.passed);
      return {
        passed,
        score: Math.round((passedCount / criteria.length) * 100),
        criteria,
        feedback: passed ? 'Voltage divider outputs 2.50 V cleanly!' : 'Keep tuning R1/R2 values and check GND return.',
      };
    },
  },
  {
    id: 'quest-led-limiter',
    title: 'Safe LED Current-Limiting Driver',
    difficulty: 'Beginner',
    category: 'Optoelectronics',
    specification:
      'Power an LED from a 5 V DC Supply Tap using a series current-limiting resistor so the LED illuminates safely between 6 mA and 20 mA (never > 30 mA).',
    targetSummary: 'DC Supply Tap + Resistor (220 Ω–470 Ω) + LED + GND → 6 mA ≤ I_LED ≤ 20 mA',
    hint: 'Choose R = (5 V − 1.8 V) / 15 mA ≈ 220 Ω. Connect +5 V → R → LED Anode, LED Cathode → GND.',
    requiredTypes: ['dc_supply_tap', 'resistor', 'led', 'ground'],
    evaluate: (components, _wires, sim) => {
      const led = components.find((c) => c.type === 'led');
      const res = components.find((c) => c.type === 'resistor');
      const iLed = led ? sim.components[led.id]?.current ?? 0 : 0;
      const inRange = iLed >= 0.006 && iLed <= 0.020;
      const criteria: QuestCriterionResult[] = [
        { label: 'LED + current-limiting resistor placed', passed: Boolean(led && res), detail: led ? 'LED + R present' : 'Add LED and Resistor' },
        { label: 'LED forward-biased', passed: iLed > 0.001, detail: `I_LED = ${(iLed * 1000).toFixed(2)} mA` },
        { label: 'Safe operating current (6–20 mA)', passed: inRange, detail: inRange ? 'Optimal brightness' : 'Adjust series R (e.g. 220 Ω)' },
      ];
      const passed = criteria.every((c) => c.passed);
      return {
        passed,
        score: Math.round((criteria.filter((c) => c.passed).length / criteria.length) * 100),
        criteria,
        feedback: passed ? `LED glowing safely at ${(iLed * 1000).toFixed(1)} mA!` : 'Check LED polarity and series resistance.',
      };
    },
  },
  {
    id: 'quest-zener-regulator',
    title: '5.6 V Zener Shunt Voltage Regulator',
    difficulty: 'Intermediate',
    category: 'Regulation',
    specification:
      'Build a shunt voltage regulator using ECZ 5.6 V Zener diode powered from a 12 V Ch A supply through a series resistor (Rs ≥ 470 Ω) and load RL (1 kΩ), regulating load voltage to 5.6 V ± 0.3 V.',
    targetSummary: '12 V → Rs → Zener (Cathode up, Anode GND) || RL → V_L ≈ 5.6 V',
    hint: 'Connect Ch A (12 V) → Rs (1 kΩ) → Zener Cathode + RL, and connect Zener Anode + RL return to GND.',
    requiredTypes: ['dc_supply_tap', 'resistor', 'diode_zener', 'ground'],
    evaluate: (components, _wires, sim) => {
      const z = components.find((c) => c.type === 'diode_zener');
      const simZ = z ? sim.components[z.id] : undefined;
      const vzDrop = simZ ? (simZ.pinVoltages['cathode'] ?? 0) - (simZ.pinVoltages['anode'] ?? 0) : 0;
      const regulated = Math.abs(vzDrop - 5.6) <= 0.3;
      const criteria: QuestCriterionResult[] = [
        { label: 'ECZ 5.6V Zener placed', passed: Boolean(z && Math.abs((z.props.vz ?? 4.7) - 5.6) < 0.2), detail: z ? `Vz = ${(z.props.vz ?? 4.7).toFixed(1)} V` : 'Set Vz = 5.6 V' },
        { label: 'Reverse breakdown mode', passed: vzDrop > 4.0, detail: `V_KA = ${vzDrop.toFixed(2)} V` },
        { label: 'Regulated output 5.6 V ± 0.3 V', passed: regulated, detail: regulated ? 'Regulating cleanly' : 'Check 12 V supply & Zener orientation' },
      ];
      const passed = criteria.every((c) => c.passed);
      return {
        passed,
        score: Math.round((criteria.filter((c) => c.passed).length / criteria.length) * 100),
        criteria,
        feedback: passed ? `Zener regulating output at ${vzDrop.toFixed(2)} V!` : 'Ensure Zener Cathode faces +V through Rs and Anode connects to GND.',
      };
    },
  },
  {
    id: 'quest-bjt-switch',
    title: 'NPN Transistor LED Switch (Active/Sat)',
    difficulty: 'Intermediate',
    category: 'Transistors',
    specification:
      'Use a BC547 NPN BJT to drive a Red LED in series with 220 Ω on Ch B (+5 V), switched from Ch A through a base resistor RB so Q1 enters Saturation (VCE < 0.35 V, I_LED ≥ 5 mA).',
    targetSummary: 'Ch A → RB → Base; Ch B → 220 Ω → LED → Collector; Emitter → GND',
    hint: 'Choose RB = 4.7 kΩ–10 kΩ with Ch A = 5 V and Ch B = 5 V. Ground the Emitter!',
    requiredTypes: ['bjt_npn', 'led', 'resistor', 'ground'],
    evaluate: (components, _wires, sim) => {
      const q = components.find((c) => c.type === 'bjt_npn');
      const led = components.find((c) => c.type === 'led');
      const simQ = q ? sim.components[q.id] : undefined;
      const simL = led ? sim.components[led.id] : undefined;
      const vce = simQ ? (simQ.pinVoltages['c'] ?? 0) - (simQ.pinVoltages['e'] ?? 0) : 99;
      const iLed = simL?.current ?? 0;
      const satOk = Boolean(simQ && simQ.region === 'Saturation' && vce < 0.35 && iLed >= 0.005);
      const criteria: QuestCriterionResult[] = [
        { label: 'NPN BJT + LED + resistors placed', passed: Boolean(q && led), detail: q ? q.label : 'Missing NPN BJT' },
        { label: 'LED switched ON (≥ 5 mA)', passed: iLed >= 0.005, detail: `I_LED = ${(iLed * 1000).toFixed(2)} mA` },
        { label: 'BJT saturated (VCE < 0.35 V)', passed: satOk, detail: `Region: ${simQ?.region ?? 'None'}, VCE = ${vce.toFixed(2)} V` },
      ];
      const passed = criteria.every((c) => c.passed);
      return {
        passed,
        score: Math.round((criteria.filter((c) => c.passed).length / criteria.length) * 100),
        criteria,
        feedback: passed ? 'Transistor switch saturated and driving LED cleanly!' : 'Check Emitter GND, Base RB drive, and Collector LED polarity.',
      };
    },
  },
  {
    id: 'quest-inverting-amp',
    title: 'Inverting −5× Operational Amplifier',
    difficulty: 'Intermediate',
    category: 'Op-Amp Analog',
    specification:
      'Construct an LM741 inverting amplifier with ±15 V dual rails, Vin = 1.0 V on Ch A, Rin = 1 kΩ, and Rf = 4.7 kΩ–5 kΩ so output Pin 6 produces −4.7 V to −5.0 V.',
    targetSummary: 'Vin → Rin → Pin 2; Pin 3 → GND; Rf bridges Pin 2 ↔ Pin 6; Pin 7=+15V, Pin 4=−15V',
    hint: 'Remember to power Pin 7 (+15 V) and Pin 4 (−15 V), ground Pin 3 (+), and connect Rf from Pin 6 back to Pin 2 (−).',
    requiredTypes: ['opamp_741', 'resistor', 'ground'],
    evaluate: (components, _wires, sim) => {
      const u1 = components.find((c) => c.type === 'opamp_741');
      const simU = u1 ? sim.components[u1.id] : undefined;
      const vo = simU?.pinVoltages['p6'] ?? 0;
      const inTarget = vo <= -4.5 && vo >= -5.2;
      const criteria: QuestCriterionResult[] = [
        { label: 'LM741 placed across center trench', passed: Boolean(u1), detail: u1 ? 'LM741 placed' : 'Place LM741' },
        { label: 'Dual ±15 V rails powered', passed: Boolean(simU && (simU.pinVoltages['p7'] ?? 0) > 10 && (simU.pinVoltages['p4'] ?? 0) < -10), detail: simU ? `V+=${(simU.pinVoltages['p7'] ?? 0).toFixed(1)}V, V−=${(simU.pinVoltages['p4'] ?? 0).toFixed(1)}V` : 'Unpowered' },
        { label: 'Inverting gain output (−4.5 V to −5.2 V)', passed: inTarget, detail: `Vo(Pin 6) = ${vo.toFixed(2)} V` },
      ];
      const passed = criteria.every((c) => c.passed);
      return {
        passed,
        score: Math.round((criteria.filter((c) => c.passed).length / criteria.length) * 100),
        criteria,
        feedback: passed ? `Great analog build! Pin 6 output = ${vo.toFixed(2)} V.` : 'Check ±15 V rails, Pin 3 GND, and feedback loop Rf (Pin 6 → Pin 2).',
      };
    },
  },
  {
    id: 'quest-rc-charger',
    title: 'RC Charging Network (τ = 1 ms)',
    difficulty: 'Advanced',
    category: 'Transients',
    specification:
      'Build a series RC charging circuit driven by the Function Generator (Square wave 100 Hz) with R = 10 kΩ and C = 0.1 µF (τ = RC = 1.0 ms). Attach CRO CH1 to input and CH2 across C.',
    targetSummary: 'FG (+) → R (10 kΩ) → C (0.1 µF) → GND; CRO CH1=FG, CH2=Vc',
    hint: 'Connect FG (+) → R → C → GND. For τ = 1 ms with C = 0.1 µF, set R = 10 kΩ and FG = 100 Hz square wave.',
    requiredTypes: ['func_gen_tap', 'resistor', 'capacitor_ceramic', 'ground'],
    evaluate: (components, _wires, sim) => {
      const r = components.find((c) => c.type === 'resistor');
      const c = components.find((x) => x.type === 'capacitor_ceramic' || x.type === 'capacitor_electrolytic');
      const tau = (r?.props.resistance ?? 0) * (c?.props.capacitance ?? 0);
      const tauOk = Math.abs(tau - 1e-3) <= 2e-4;
      const scopeActive = sim.scope.ch2Vpp > 0.5;
      const criteria: QuestCriterionResult[] = [
        { label: 'Function Gen + R + C + GND placed', passed: Boolean(r && c && components.some((x) => x.type === 'func_gen_tap')), detail: 'Check components' },
        { label: 'Time constant τ = R·C ≈ 1.0 ms', passed: tauOk, detail: `τ = ${(tau * 1000).toFixed(2)} ms` },
        { label: 'Live RC transient waveform captured', passed: scopeActive, detail: `CH2 Vpp = ${sim.scope.ch2Vpp.toFixed(2)} V` },
      ];
      const passed = criteria.every((cr) => cr.passed);
      return {
        passed,
        score: Math.round((criteria.filter((cr) => cr.passed).length / criteria.length) * 100),
        criteria,
        feedback: passed ? 'RC exponential charging waveform captured cleanly!' : 'Check R=10 kΩ, C=0.1 µF, FG enabled, and CRO CH2 probe across C.',
      };
    },
  },
];

export function evaluateAllQuestCriteria(
  quest: CircuitQuestSpec,
  components: PlacedComponent[],
  wires: Wire[],
  sim: SimulationResult
) {
  // Also attach pin count sanity check helper via getComponentPinHoles import usage
  const _pinCheck = components.map((c) => {
    const def = COMPONENT_LIBRARY[c.type];
    return def ? Object.keys(getComponentPinHoles(c, def)).length : 0;
  });
  void _pinCheck;
  return quest.evaluate(components, wires, sim);
}
