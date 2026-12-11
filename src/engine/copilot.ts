import { COMPONENT_LIBRARY } from '../data/components';
import { buildBreadboardConnectivity, formatHoleLabel, getComponentPinHoles } from './breadboard';
import { formatCurrent, formatVoltage } from './colorCode';
import {
  HoleId,
  PlacedComponent,
  PowerSupplyState,
  RichDiagnostic,
  SimulationResult,
  Wire,
} from './types';

export interface CopilotResponse {
  id: string;
  question: string;
  headline: string;
  reasoning: string[];
  equations: string[];
  suggestedChecks: string[];
  expectedBehavior: string;
  highlightComponentIds: string[];
  highlightHoles: HoleId[];
}

export const COPILOT_SUGGESTED_QUESTIONS = [
  'Why is my output zero?',
  'Why is the LED not glowing?',
  'Why is the transistor in cutoff?',
  'Why is the op-amp saturated?',
  'Why is my graph incorrect or flat?',
  'Where is the missing connection?',
  'How should I connect this component?',
];

export function askCircuitCopilot(params: {
  question: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  sim: SimulationResult;
  diagnostics: RichDiagnostic[];
  selectedComponentId: string | null;
}): CopilotResponse {
  const { question, components, wires, psu, sim, diagnostics, selectedComponentId } = params;
  const q = question.toLowerCase();
  const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);
  const errors = diagnostics.filter((d) => d.severity === 'error');
  const warnings = diagnostics.filter((d) => d.severity === 'warning');
  const selected = components.find((c) => c.id === selectedComponentId) ?? null;

  const highlightComponentIds = new Set<string>();
  const highlightHoles = new Set<HoleId>();

  if (q.includes('connect') && selected) {
    const def = COMPONENT_LIBRARY[selected.type];
    const pins = getComponentPinHoles(selected, def);
    highlightComponentIds.add(selected.id);
    Object.values(pins).forEach((h) => highlightHoles.add(h));
    const pinHints = def.pins.map((p) => {
      const h = pins[p.id];
      const n = conn.getNodeForHole(h);
      return `${p.label} @ ${formatHoleLabel(h)} (currently N${n}, ${formatVoltage(sim.nodeVoltages[n] ?? 0)})`;
    });
    return {
      id: `cp-${Date.now()}`,
      question,
      headline: `How to wire ${selected.label} (${def.name})`,
      reasoning: [
        def.functionInfo,
        ...pinHints,
      ],
      equations:
        selected.type === 'resistor'
          ? ['Ohm’s Law: V = I · R', 'Power: P = V² / R = I² · R']
          : selected.type === 'diode_zener'
            ? ['Reverse Regulation: VZ ≈ Vout when IS > IZ(min) and Anode is to GND']
            : selected.type === 'bjt_npn'
              ? ['IC ≈ β · IB (Active when VBE ≈ 0.7 V and VCE > 0.3 V)']
              : ['Ensure each pin sits in an electrically distinct 5-hole vertical strip (unless intentionally shorted).'],
      suggestedChecks: [
        `Double-click ${selected.label} or press R to rotate if a strip needs to span columns vs rows.`,
        'Verify at least one return path ties back to GND (Node N0).',
      ],
      expectedBehavior: def.description,
      highlightComponentIds: Array.from(highlightComponentIds),
      highlightHoles: Array.from(highlightHoles),
    };
  }

  if (q.includes('led') || q.includes('glow')) {
    const leds = components.filter((c) => c.type === 'led');
    if (leds.length === 0) {
      return {
        id: `cp-${Date.now()}`,
        question,
        headline: 'No LED Found on Breadboard',
        reasoning: ['There is currently no LED component placed in the workspace.'],
        equations: ['I_LED = (Vs − Vf) / R_series'],
        suggestedChecks: ['Drag an LED from Parts Catalogue → Semiconductors/Optoelectronics onto the board.'],
        expectedBehavior: 'With a 5 V supply and 220 Ω resistor, Red LED (~1.8 V) glows brightly at ~14.5 mA.',
        highlightComponentIds: [],
        highlightHoles: [],
      };
    }
    const led = leds[0];
    highlightComponentIds.add(led.id);
    const pins = getComponentPinHoles(led, COMPONENT_LIBRARY.led);
    Object.values(pins).forEach((h) => highlightHoles.add(h));
    const simC = sim.components[led.id];
    const va = simC?.pinVoltages['anode'] ?? 0;
    const vk = simC?.pinVoltages['cathode'] ?? 0;
    const vd = va - vk;
    const id = simC?.current ?? 0;

    return {
      id: `cp-${Date.now()}`,
      question,
      headline: id > 5e-4 ? `${led.label} Is Glowing (${formatCurrent(id)})` : `${led.label} Is OFF (Vd = ${formatVoltage(vd)})`,
      reasoning: [
        !psu.enabled ? 'Main DC Power Supply is currently OFF.' : `Measured Anode = ${formatVoltage(va)}, Cathode = ${formatVoltage(vk)} ⇒ Vd = ${formatVoltage(vd)}.`,
        vd < 0 ? 'Polarization is reversed: Cathode is higher than Anode.' : vd < 1.4 ? 'Forward bias voltage is below LED turn-on knee (~1.7–3.0 V).' : `Forward current is ${formatCurrent(id)}.`,
      ],
      equations: ['I_LED = (V_supply − V_f) / R_limit', `Active V_d = ${formatVoltage(vd)}`],
      suggestedChecks: [
        !psu.enabled ? 'Turn ON Bench Power Supply Output.' : vd < 0 ? `Rotate ${led.label} 180° (press R) so Anode (+) faces +V.` : 'Check series resistor value and GND return wire.',
      ],
      expectedBehavior: 'A healthy LED draws 5–20 mA in forward bias with Vd ≈ 1.8–3.0 V depending on colour.',
      highlightComponentIds: Array.from(highlightComponentIds),
      highlightHoles: Array.from(highlightHoles),
    };
  }

  if (q.includes('transistor') || q.includes('bjt') || q.includes('cutoff')) {
    const bjts = components.filter((c) => c.type === 'bjt_npn' || c.type === 'bjt_pnp');
    if (bjts.length === 0) {
      return {
        id: `cp-${Date.now()}`,
        question,
        headline: 'No BJT Placed in Circuit',
        reasoning: ['Add an NPN (BC547/SL100) or PNP (SK100/BC557) transistor to inspect BJT biasing.'],
        equations: ['I_C = β · I_B (Active)', 'V_BE(on) ≈ 0.65–0.75 V'],
        suggestedChecks: ['Use Parts → NPN/PNP Transistors to add Q1 onto three separate columns.'],
        expectedBehavior: 'Forward-active BJT requires VBE > 0.6 V and VCE > 0.3 V.',
        highlightComponentIds: [],
        highlightHoles: [],
      };
    }
    const q1 = bjts[0];
    highlightComponentIds.add(q1.id);
    const pins = getComponentPinHoles(q1, COMPONENT_LIBRARY[q1.type]);
    Object.values(pins).forEach((h) => highlightHoles.add(h));
    const s = sim.components[q1.id];
    const vbe = Number(s?.extra?.vbe ?? (s ? s.pinVoltages['b'] - s.pinVoltages['e'] : 0));
    const vce = Number(s?.extra?.vce ?? (s ? s.pinVoltages['c'] - s.pinVoltages['e'] : 0));
    const ib = Number(s?.extra?.ib ?? 0);
    const ic = s?.current ?? 0;

    return {
      id: `cp-${Date.now()}`,
      question,
      headline: `${q1.label} Operating Region: ${s?.region ?? 'Unknown'}`,
      reasoning: [
        `Solved voltages: VBE = ${formatVoltage(vbe)}, VCE = ${formatVoltage(vce)}.`,
        `Solved currents: IB = ${formatCurrent(ib)}, IC = ${formatCurrent(ic)}.`,
        vbe < 0.55
          ? 'Because |VBE| < 0.55 V, the Base-Emitter diode cannot turn ON, keeping collector current near 0 (Cutoff).'
          : vce < 0.35
            ? 'Base-Emitter and Base-Collector are both forward biased (VCE < 0.35 V), driving the BJT into Saturation.'
            : 'Base-Emitter is forward biased and Collector-Base is reverse biased — transistor is in Forward-Active amplification.',
      ],
      equations: ['I_C ≈ β · I_B', 'V_CE = V_CC − I_C · R_C'],
      suggestedChecks: [
        'Ensure Emitter connects to GND (NPN) and Collector connects via load resistor to +VCC.',
        'Check Base bias resistor RB and Ch A voltage (VBB > 0.7 V) so IB ≥ 10 µA.',
      ],
      expectedBehavior: 'For an active CE amplifier, bias VBE ≈ 0.65–0.75 V and VCE around VCC/2.',
      highlightComponentIds: Array.from(highlightComponentIds),
      highlightHoles: Array.from(highlightHoles),
    };
  }

  if (q.includes('op-amp') || q.includes('opamp') || q.includes('saturat')) {
    const ops = components.filter((c) => c.type === 'opamp_741' || c.type === 'opamp_358');
    if (ops.length === 0) {
      return {
        id: `cp-${Date.now()}`,
        question,
        headline: 'No Op-Amp Found on Breadboard',
        reasoning: ['Place an LM741 or LM358 across the central IC isolation trench to analyze op-amp behaviour.'],
        equations: ['V_out(inv) = −(R_f / R_in) · V_in', 'V_out(non-inv) = (1 + R_f / R_1) · V_in'],
        suggestedChecks: ['DIP-8 ICs must straddle rows E and F across the center gap.'],
        expectedBehavior: 'Output swings linearly between V− + 1.5 V and V+ − 1.5 V on LM741 when negative feedback is present.',
        highlightComponentIds: [],
        highlightHoles: [],
      };
    }
    const u1 = ops[0];
    highlightComponentIds.add(u1.id);
    const pins = getComponentPinHoles(u1, COMPONENT_LIBRARY[u1.type]);
    Object.values(pins).forEach((h) => highlightHoles.add(h));
    const s = sim.components[u1.id];
    const vp = s?.pinVoltages[u1.type === 'opamp_741' ? 'p7' : 'p8'] ?? 0;
    const vn = s?.pinVoltages['p4'] ?? 0;
    const vo = s?.pinVoltages[u1.type === 'opamp_741' ? 'p6' : 'p1'] ?? 0;
    const vInv = s?.pinVoltages['p2'] ?? 0;
    const vNonInv = s?.pinVoltages['p3'] ?? 0;

    return {
      id: `cp-${Date.now()}`,
      question,
      headline: `${u1.label} Output = ${formatVoltage(vo)} (${vp - vn <= 2 ? 'Unpowered Rails' : Math.abs(vo) > Math.abs(vp) - 1.7 ? 'Saturated at Rail' : 'Linear Active'})`,
      reasoning: [
        `Supply Rails: V+ = ${formatVoltage(vp)}, V− = ${formatVoltage(vn)}.`,
        `Inputs: V(+) = ${formatVoltage(vNonInv)}, V(−) = ${formatVoltage(vInv)} (ΔV = ${formatVoltage(vNonInv - vInv)}).`,
        vp - vn <= 2
          ? 'Supply rails are missing or disabled — op-amp cannot amplify.'
          : Math.abs(vo) > Math.abs(vp) - 1.7
            ? 'Open-loop gain A_OL × ΔV exceeded ±Vsat. Either input voltage is too large or Rf is disconnected / wired to (+) instead of (−).'
            : 'Negative feedback is locking V(−) close to V(+) inside linear swing.',
      ],
      equations: ['A_v(inv) = −R_f / R_in', '|V_out| ≤ |V_supply| − 1.5 V (LM741)'],
      suggestedChecks: [
        'Enable Dual ±15 V rails in Bench Power Supply for LM741.',
        'Verify feedback resistor connects Pin 6 (Output) to Pin 2 (Inverting −), NOT Pin 3 (+).',
      ],
      expectedBehavior: 'With ±15 V rails, Rf = 10 kΩ, Rin = 1 kΩ, and Vin = 1 V, Pin 6 reads −10.0 V.',
      highlightComponentIds: Array.from(highlightComponentIds),
      highlightHoles: Array.from(highlightHoles),
    };
  }

  if (q.includes('graph') || q.includes('flat')) {
    const diagMsgs = [...errors, ...warnings].map((d) => `${d.title}: ${d.whyMatters}`);
    return {
      id: `cp-${Date.now()}`,
      question,
      headline: diagMsgs.length > 0 ? 'Graph Affected by Active Circuit Faults' : 'Checking Probe & Sweep Configuration',
      reasoning:
        diagMsgs.length > 0
          ? diagMsgs.slice(0, 3)
          : [
              'If your V–I or transient plot looks flat, verify that DMM / CRO probes sit on active signal nodes rather than GND (N0) or floating holes.',
              'Ensure the Power Supply or Function Generator is turned ON and Auto-Sweep or Live Acquisition is running.',
            ],
      equations: ['f = 1 / T', 'V_rms = V_pk / √2 (pure sine)'],
      suggestedChecks: [
        'Open Graph Studio and confirm X/Y traces are probing non-ground active nodes.',
        'Click Auto-Scale in the CRO or adjust axis range in Graph Studio.',
      ],
      expectedBehavior: 'As PSU/FG sweeps or AC runs, non-zero node differences trace live characteristic curves.',
      highlightComponentIds: errors.map((e) => e.componentId).filter(Boolean) as string[],
      highlightHoles: errors.flatMap((e) => e.holeIds ?? []),
    };
  }

  // General answer covering missing connections, zero output, and open diagnostics
  const topIssues = [...errors, ...warnings].slice(0, 4);
  if (topIssues.length > 0) {
    topIssues.forEach((d) => {
      if (d.componentId) highlightComponentIds.add(d.componentId);
      d.holeIds?.forEach((h) => highlightHoles.add(h));
    });
    return {
      id: `cp-${Date.now()}`,
      question,
      headline: `Found ${errors.length} Error(s) & ${warnings.length} Warning(s) in Active Circuit`,
      reasoning: topIssues.map((d) => `• ${d.title}: ${d.whyMatters}${d.evidence ? ` (${d.evidence})` : ''}`),
      equations: ['KCL: Σ I_node = 0', 'KVL: Σ V_loop = 0'],
      suggestedChecks: topIssues.map((d) => d.suggestion),
      expectedBehavior: 'Resolving floating pins, missing GND returns, and supply rail settings restores expected nodal voltages.',
      highlightComponentIds: Array.from(highlightComponentIds),
      highlightHoles: Array.from(highlightHoles),
    };
  }

  return {
    id: `cp-${Date.now()}`,
    question,
    headline: components.length === 0 ? 'Breadboard Is Empty' : 'All Top-Level Circuit Checks Passed',
    reasoning: [
      components.length === 0
        ? 'No components or wires have been placed yet.'
        : `Solver converged cleanly across ${Object.keys(sim.nodeVoltages).length - 1} active node(s) with PSU Ch A = ${psu.chAVoltage.toFixed(2)} V (I = ${formatCurrent(sim.psuACurrent)}).`,
      'If a specific node still reads 0 V, click that hole or component pin to verify whether a jumper wire bridges the central IC trench or connects both sides cleanly.',
    ],
    equations: ['V = I · R', 'P = V · I'],
    suggestedChecks: [
      'Attach DMM Red (+) probe to your output hole and Black (−) probe to GND.',
      'Use Live Electrical Heatmap (Voltage / Current) to trace where potential drops across the board.',
    ],
    expectedBehavior: 'Every node connected to a closed energized branch will display non-zero voltage or return current.',
    highlightComponentIds: selected ? [selected.id] : [],
    highlightHoles: [],
  };
}
