import { COMPONENT_LIBRARY } from '../data/components';
import {
  buildBreadboardConnectivity,
  formatHoleLabel,
  getComponentPinHoles,
  getIntrinsicStripKey,
  parseMainHoleId,
  parseRailHoleId,
  ROW_LETTERS,
} from './breadboard';
import { formatCapacitance, formatInductance, formatResistance } from './colorCode';
import { GND_WIRE_COLOR, isGroundTerminalHole } from './gnd';
import {
  ConnectionStep,
  ExperimentPreset,
  ExperimentRecord,
  HoleId,
  NetlistDiff,
  PlacedComponent,
  Wire,
  WireColor,
} from './types';

export function getWireColorName(color: WireColor | string): string {
  const map: Record<string, string> = {
    '#ef4444': 'Red',
    '#1e293b': 'Black (GND)',
    '#eab308': 'Yellow',
    '#22c55e': 'Green',
    '#3b82f6': 'Blue',
    '#f97316': 'Orange',
    '#06b6d4': 'Cyan',
    '#e2e8f0': 'White',
  };
  return map[color] ?? 'Jumper';
}

export function formatHoleReadable(holeId: HoleId): string {
  const main = parseMainHoleId(holeId);
  if (main) {
    const letter = ROW_LETTERS[main.row] ?? '?';
    return `Col ${main.col}, Row ${letter} (${letter.toUpperCase()}${main.col})`;
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    const names: Record<string, string> = {
      'top+': 'Top +V Rail',
      'top-': 'Top GND (−) Rail',
      'bot+': 'Bottom +V Rail',
      'bot-': 'Bottom GND (−) Rail',
    };
    return `${names[rail.rail]} #${rail.col}`;
  }
  return formatHoleLabel(holeId);
}

export function formatComponentValue(comp: PlacedComponent): string {
  const p = comp.props;
  if (comp.type === 'resistor' || comp.type === 'variable_resistor' || comp.type === 'potentiometer') {
    return formatResistance(p.resistance ?? 1000);
  }
  if (comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic') {
    return formatCapacitance(p.capacitance ?? 1e-7);
  }
  if (comp.type === 'inductor') {
    return formatInductance(p.inductance ?? 10e-3);
  }
  if (comp.type === 'diode_zener') {
    return `${p.partNumber ?? 'Zener'} (${(p.vz ?? 4.7).toFixed(1)} V)`;
  }
  if (comp.type === 'diode_si') {
    return p.partNumber ?? 'BY127';
  }
  if (comp.type === 'led') {
    return `${(p.ledColor ?? 'red').toUpperCase()} LED`;
  }
  if (comp.type === 'dc_supply_tap') {
    const ch = p.channel ?? 'A';
    if (ch === 'pos15') return '+15 V Rail';
    if (ch === 'neg15') return '−15 V Rail';
    return `Bench Ch ${ch}`;
  }
  if (comp.type === 'battery') {
    return `${p.voltage ?? 9} V DC`;
  }
  if (comp.type === 'ac_transformer') {
    return `${p.voltage ?? 9}-0-${p.voltage ?? 9} V AC`;
  }
  if (comp.type === 'func_gen_tap') {
    return 'Function Gen';
  }
  if (comp.type === 'ground') {
    return '0 V GND';
  }
  if (p.partNumber) return p.partNumber;
  return COMPONENT_LIBRARY[comp.type]?.shortName ?? comp.type;
}

/**
 * Describes what component pin(s) share the same 5-hole vertical strip as `holeId`.
 */
export function describeHoleEndpoint(holeId: HoleId, components: PlacedComponent[]): string {
  const targetStrip = getIntrinsicStripKey(holeId);
  const matches: string[] = [];
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pinHoles = getComponentPinHoles(comp, def);
    for (const pin of def.pins) {
      if (getIntrinsicStripKey(pinHoles[pin.id]) === targetStrip) {
        matches.push(`${comp.label} ${pin.label}`);
      }
    }
  }
  const holeTxt = formatHoleReadable(holeId);
  if (matches.length === 0) return holeTxt;
  return `${matches.slice(0, 2).join(' / ')} at ${holeTxt}`;
}

function getPlacementReason(comp: PlacedComponent): string {
  switch (comp.type) {
    case 'ground':
      return 'Establishes the 0 V common ground reference for all return paths and instruments.';
    case 'dc_supply_tap':
    case 'battery':
      return 'Supplies regulated DC bias voltage to power the circuit.';
    case 'ac_transformer':
      return 'Provides 9-0-9 V AC (50 Hz) step-down secondary voltage for rectification.';
    case 'func_gen_tap':
      return 'Injects periodic AC test waveforms into the network.';
    case 'opamp_741':
    case 'opamp_358':
    case 'ic_555':
    case 'myrio':
      return 'Straddles the central DIP isolation trench so top and bottom pins remain electrically separate.';
    case 'diode_si':
      return 'Rectifies or tests silicon PN junction forward/reverse conduction (cathode band oriented correctly).';
    case 'diode_zener':
      return 'Provides reverse-breakdown voltage reference / shunt clamping at Vz.';
    case 'bjt_npn':
    case 'bjt_pnp':
      return 'Active bipolar transistor under test (Collector, Base, Emitter on separate 5-hole strips).';
    case 'jfet_n':
    case 'mosfet_n':
      return 'Voltage-controlled field-effect transistor under test with isolated Drain, Source, and Gate strips.';
    case 'resistor':
    case 'variable_resistor':
      return 'Limits current, sets bias point, or acts as load/feedback resistance.';
    case 'capacitor_electrolytic':
      return 'Shunt filter capacitor to smooth DC output ripple (observe + and − polarity).';
    case 'capacitor_ceramic':
      return 'Provides AC coupling, phase shift, or RC time constant.';
    case 'ldr':
    case 'lm35':
    case 'thermistor_ntc':
      return 'Converts physical light or temperature into an electrical signal for measurement.';
    case 'hc05':
      return 'Bluetooth UART transceiver for wireless threshold alert reporting.';
    default:
      return COMPONENT_LIBRARY[comp.type]?.description ?? 'Required circuit component.';
  }
}

function getWireReason(w: Wire, components: PlacedComponent[], wires: Wire[]): string {
  const fromGnd = isGroundTerminalHole(w.from, components, wires);
  const toGnd = isGroundTerminalHole(w.to, components, wires);
  if (w.color === GND_WIRE_COLOR || fromGnd || toGnd) {
    return 'Completes the 0 V ground return path (GND wires are always black).';
  }
  if (w.color === '#ef4444') {
    return 'Delivers positive supply voltage (+V) into the circuit branch.';
  }
  const fromTxt = describeHoleEndpoint(w.from, components);
  const toTxt = describeHoleEndpoint(w.to, components);
  if (/Output|Inv|Feedback/i.test(fromTxt) || /Output|Inv|Feedback/i.test(toTxt)) {
    return 'Routes signal or feedback between the op-amp/amplifier terminals.';
  }
  return 'Connects the two component terminals on the same electrical node.';
}

/**
 * Generates an ordered, exam-ready Connection Guide (Placements + Wires) for any experiment preset.
 */
export function buildConnectionGuide(
  exp: ExperimentRecord,
  useAlt = false
): ConnectionStep[] {
  const preset: ExperimentPreset = useAlt && exp.altPreset ? exp.altPreset : exp.preset;
  const steps: ConnectionStep[] = [];
  let idx = 1;

  // 1. Order components logically: ground -> sources -> ICs -> semiconductors -> passives/sensors/outputs
  const priority = (t: PlacedComponent['type']): number => {
    if (t === 'ground') return 0;
    if (t === 'dc_supply_tap' || t === 'battery' || t === 'ac_transformer' || t === 'func_gen_tap') return 1;
    if (t === 'opamp_741' || t === 'opamp_358' || t === 'ic_555' || t === 'myrio') return 2;
    if (['diode_si', 'diode_zener', 'led', 'bjt_npn', 'bjt_pnp', 'jfet_n', 'mosfet_n'].includes(t)) return 3;
    return 4;
  };

  const orderedComps = [...preset.components].sort((a, b) => priority(a.type) - priority(b.type));

  for (const comp of orderedComps) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pinHoles = getComponentPinHoles(comp, def);
    const holeList = Object.values(pinHoles);
    const val = formatComponentValue(comp);
    const pinSummary = def.pins
      .map((p) => `${p.label} → ${formatHoleLabel(pinHoles[p.id])}`)
      .join(', ');

    steps.push({
      id: `place-${comp.id}`,
      index: idx++,
      kind: 'place',
      title: `Place ${comp.label} (${val})`,
      instruction: `Place ${def.shortName} ${comp.label} [${val}] at ${formatHoleReadable(
        holeList[0]
      )} (${pinSummary}).`,
      reason: getPlacementReason(comp),
      targetHoles: holeList,
      componentType: comp.type,
      componentLabel: comp.label,
      componentValue: val,
      col: comp.col,
      row: comp.row,
      rotation: comp.rotation,
    });
  }

  // 2. Order wires logically: +V supply (red) -> GND return (black) -> signal/feedback
  const wirePriority = (w: Wire): number => {
    if (w.color === '#ef4444') return 0;
    if (w.color === GND_WIRE_COLOR) return 1;
    return 2;
  };
  const orderedWires = [...preset.wires].sort((a, b) => wirePriority(a) - wirePriority(b));

  for (const w of orderedWires) {
    const fromDesc = describeHoleEndpoint(w.from, preset.components);
    const toDesc = describeHoleEndpoint(w.to, preset.components);
    const colorName = getWireColorName(w.color);

    steps.push({
      id: `wire-${w.id}`,
      index: idx++,
      kind: 'wire',
      title: `Wire: ${formatHoleLabel(w.from)} → ${formatHoleLabel(w.to)} (${colorName})`,
      instruction: `Connect ${colorName} wire from ${fromDesc} to ${toDesc}.`,
      reason: getWireReason(w, preset.components, preset.wires),
      targetHoles: [w.from, w.to],
      fromHole: w.from,
      toHole: w.to,
      fromDesc,
      toDesc,
      wireColor: w.color,
      wireColorName: colorName,
    });
  }

  return steps;
}

/**
 * Evaluates whether a single Replicate Mode step is completed in the student's current circuit,
 * and returns a short hint if the student made a wrong placement or miswired a target hole.
 */
export function evaluateReplicateStep(
  step: ConnectionStep,
  components: PlacedComponent[],
  wires: Wire[]
): { done: boolean; wrongHint?: string } {
  if (step.kind === 'place' && step.componentType) {
    const targetStrips = new Set(step.targetHoles.map(getIntrinsicStripKey));
    const sameType = components.filter((c) => c.type === step.componentType);
    for (const c of sameType) {
      const def = COMPONENT_LIBRARY[c.type];
      if (!def) continue;
      const cStrips = new Set(Object.values(getComponentPinHoles(c, def)).map(getIntrinsicStripKey));
      if (
        cStrips.size === targetStrips.size &&
        Array.from(targetStrips).every((s) => cStrips.has(s))
      ) {
        return { done: true };
      }
    }
    if (sameType.length > 0 && step.targetHoles[0]) {
      const latest = sameType[sameType.length - 1];
      const def = COMPONENT_LIBRARY[latest.type];
      const h0 = Object.values(getComponentPinHoles(latest, def))[0];
      return {
        done: false,
        wrongHint: `${latest.label} is at ${formatHoleLabel(h0)}, expected ${formatHoleLabel(
          step.targetHoles[0]
        )}. Drag it onto the highlighted holes.`,
      };
    }
    return { done: false };
  }

  if (step.kind === 'wire' && step.fromHole && step.toHole) {
    const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);
    const sFrom = getIntrinsicStripKey(step.fromHole);
    const sTo = getIntrinsicStripKey(step.toHole);
    if (conn.uf.connected(sFrom, sTo)) {
      return { done: true };
    }

    // Check if the most recent wire touched one target strip but went to the wrong destination
    if (wires.length > 0) {
      const last = wires[wires.length - 1];
      const l1 = getIntrinsicStripKey(last.from);
      const l2 = getIntrinsicStripKey(last.to);
      if (l1 === sFrom && l2 !== sTo) {
        return {
          done: false,
          wrongHint: `Last wire went from ${formatHoleLabel(last.from)} to ${formatHoleLabel(
            last.to
          )}, but should go to ${formatHoleLabel(step.toHole)}.`,
        };
      }
      if (l2 === sFrom && l1 !== sTo) {
        return {
          done: false,
          wrongHint: `Last wire went to ${formatHoleLabel(last.from)} instead of ${formatHoleLabel(
            step.toHole
          )}.`,
        };
      }
      if (l1 === sTo && l2 !== sFrom) {
        return {
          done: false,
          wrongHint: `Last wire went from ${formatHoleLabel(last.from)} to ${formatHoleLabel(
            last.to
          )}, but should connect to ${formatHoleLabel(step.fromHole)}.`,
        };
      }
    }
    return { done: false };
  }

  return { done: false };
}

/**
 * Compares the student's circuit against the reference experiment preset netlist ("Check my wiring").
 * Reports exact missing components, missing connections, and extra/wrong connections.
 */
export function diffCircuitAgainstPreset(
  components: PlacedComponent[],
  wires: Wire[],
  preset: ExperimentPreset
): NetlistDiff {
  const refConn = buildBreadboardConnectivity(preset.components, preset.wires, COMPONENT_LIBRARY);
  const studentConn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);

  // 1. Check missing components (match by type and strip footprint)
  const usedStudentIds = new Set<string>();
  const missingComponents: NetlistDiff['missingComponents'] = [];

  for (const rc of preset.components) {
    const def = COMPONENT_LIBRARY[rc.type];
    if (!def) continue;
    const refStrips = new Set(Object.values(getComponentPinHoles(rc, def)).map(getIntrinsicStripKey));
    const match = components.find((sc) => {
      if (usedStudentIds.has(sc.id) || sc.type !== rc.type) return false;
      const scStrips = new Set(Object.values(getComponentPinHoles(sc, def)).map(getIntrinsicStripKey));
      return (
        scStrips.size === refStrips.size &&
        Array.from(refStrips).every((s) => scStrips.has(s))
      );
    });
    if (match) {
      usedStudentIds.add(match.id);
    } else {
      const h0 = Object.values(getComponentPinHoles(rc, def))[0] ?? `c${rc.col}r${rc.row}`;
      missingComponents.push({
        label: rc.label,
        type: rc.type,
        value: formatComponentValue(rc),
        hole: h0,
      });
    }
  }

  // 2. Check missing wire connections against reference netlist
  const missingConnections: NetlistDiff['missingConnections'] = [];
  let matchedWires = 0;

  for (const rw of preset.wires) {
    const s1 = getIntrinsicStripKey(rw.from);
    const s2 = getIntrinsicStripKey(rw.to);
    if (studentConn.uf.connected(s1, s2)) {
      matchedWires++;
    } else {
      missingConnections.push({
        from: rw.from,
        to: rw.to,
        description: `${describeHoleEndpoint(rw.from, preset.components)} → ${describeHoleEndpoint(
          rw.to,
          preset.components
        )}`,
        colorName: getWireColorName(rw.color),
      });
    }
  }

  // 3. Check extra/wrong wires not belonging to any connected pair in the reference netlist
  const extraConnections: NetlistDiff['extraConnections'] = [];
  for (const sw of wires) {
    const s1 = getIntrinsicStripKey(sw.from);
    const s2 = getIntrinsicStripKey(sw.to);
    if (!refConn.uf.connected(s1, s2)) {
      extraConnections.push({
        wireId: sw.id,
        from: sw.from,
        to: sw.to,
        description: `${formatHoleReadable(sw.from)} → ${formatHoleReadable(sw.to)}`,
      });
    }
  }

  const totalRequired = preset.components.length + preset.wires.length;
  const matchedCount = preset.components.length - missingComponents.length + matchedWires;
  const passed =
    missingComponents.length === 0 &&
    missingConnections.length === 0 &&
    extraConnections.length === 0;

  let summary: string;
  if (passed) {
    summary = `All ${preset.components.length} components and ${preset.wires.length} connections match the CBIT reference netlist.`;
  } else {
    const parts: string[] = [];
    if (missingComponents.length > 0) parts.push(`${missingComponents.length} missing component(s)`);
    if (missingConnections.length > 0) parts.push(`${missingConnections.length} missing wire(s)`);
    if (extraConnections.length > 0) parts.push(`${extraConnections.length} extra/wrong wire(s)`);
    summary = `Wiring mismatch: ${parts.join(', ')}.`;
  }

  return {
    matchedCount,
    totalRequired,
    missingComponents,
    missingConnections,
    extraConnections,
    passed,
    summary,
  };
}
