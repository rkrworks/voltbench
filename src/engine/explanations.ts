import { COMPONENT_LIBRARY } from '../data/components';
import {
  buildBreadboardConnectivity,
  formatHoleLabel,
  getComponentPinHoles,
  getIntrinsicStripKey,
  NetlistConnectivity,
} from './breadboard';
import { formatCurrent, formatVoltage } from './colorCode';
import { formatComponentValue, formatHoleReadable } from './connectionGuide';
import { GND_WIRE_COLOR, isDedicatedGndPin, isGroundTerminalHole } from './gnd';
import {
  ComponentExplanation,
  HoleId,
  PlacedComponent,
  SimulationResult,
  Wire,
  WireExplanation,
  WireRole,
} from './types';

interface PinHit {
  comp: PlacedComponent;
  pinId: string;
  pinLabel: string;
  role?: string;
}

function getPinsOnStrip(holeId: HoleId, components: PlacedComponent[]): PinHit[] {
  const strip = getIntrinsicStripKey(holeId);
  const hits: PinHit[] = [];
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pinHoles = getComponentPinHoles(comp, def);
    for (const pin of def.pins) {
      if (getIntrinsicStripKey(pinHoles[pin.id]) === strip) {
        hits.push({ comp, pinId: pin.id, pinLabel: pin.label, role: pin.role });
      }
    }
  }
  return hits;
}

function summarizeSide(holeId: HoleId, hits: PinHit[]): string {
  const loc = formatHoleLabel(holeId);
  if (hits.length === 0) return formatHoleReadable(holeId);
  const primary = hits[0];
  return `${primary.comp.label} ${primary.pinLabel} (${loc})`;
}

/**
 * Dynamically generates a plain-language hover explanation for any wire in the circuit
 * using live topology connectivity and simulation values (never hardcoded per experiment).
 */
export function buildWireExplanation(
  wire: Wire,
  components: PlacedComponent[],
  wires: Wire[],
  sim: SimulationResult,
  existingConn?: NetlistConnectivity
): WireExplanation {
  const conn = existingConn ?? buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);
  const nodeFrom = conn.getNodeForHole(wire.from);
  const nodeTo = conn.getNodeForHole(wire.to);
  const vFrom = sim.nodeVoltages[nodeFrom] ?? 0;
  const vTo = sim.nodeVoltages[nodeTo] ?? 0;
  const current = sim.wireCurrents[wire.id] ?? 0;

  const hitsFrom = getPinsOnStrip(wire.from, components);
  const hitsTo = getPinsOnStrip(wire.to, components);
  const allHits = [...hitsFrom, ...hitsTo];

  const isGnd =
    nodeFrom === 0 ||
    nodeTo === 0 ||
    wire.color === GND_WIRE_COLOR ||
    isGroundTerminalHole(wire.from, components, wires) ||
    isGroundTerminalHole(wire.to, components, wires);

  const hasSupplyPin = allHits.some(
    (h) =>
      (h.comp.type === 'dc_supply_tap' && h.pinId === 'pos') ||
      (h.comp.type === 'battery' && h.pinId === 'pos') ||
      (h.comp.type === 'myrio' && h.pinId === 'v5') ||
      (h.comp.type === 'opamp_741' && (h.pinId === 'p7' || h.pinId === 'p4'))
  );

  const hasOpAmpFeedback =
    allHits.some(
      (h) =>
        (h.comp.type === 'opamp_741' || h.comp.type === 'opamp_358') &&
        (h.pinId === 'p2' || h.pinId === 'p6' || h.pinId === 'p1')
    ) &&
    allHits.some(
      (h) =>
        h.comp.type === 'resistor' ||
        h.comp.type === 'capacitor_ceramic' ||
        h.comp.type === 'variable_resistor'
    );

  let role: WireRole = 'Signal';
  if (isGnd) role = 'Ground Return';
  else if (hasSupplyPin) role = 'Supply';
  else if (hasOpAmpFeedback) role = 'Feedback';

  const netName = isGnd
    ? 'GND (0 V Reference)'
    : role === 'Supply'
      ? `Supply Net N${nodeFrom} (${formatVoltage(vFrom)})`
      : role === 'Feedback'
        ? `Feedback Node N${nodeFrom}`
        : `Signal Node N${nodeFrom}`;

  // Identify adjacent passive/active component on the same node for "through ..."
  const throughComp = allHits.find(
    (h) => h.comp.type !== 'ground' && h.comp.type !== 'dc_supply_tap' && h.comp.type !== 'battery'
  )?.comp;

  const connectionText = throughComp
    ? `From ${summarizeSide(wire.from, hitsFrom)} to ${summarizeSide(wire.to, hitsTo)}, coupling ${throughComp.label} (${formatComponentValue(throughComp)}).`
    : `From ${summarizeSide(wire.from, hitsFrom)} to ${summarizeSide(wire.to, hitsTo)}.`;

  // Plain-language 2-3 sentence explanation derived from live topology & simulation
  let howItWorks: string;
  let commonMistake: string | undefined;

  if (role === 'Ground Return') {
    howItWorks = `This black ground-return wire ties ${summarizeSide(wire.from, hitsFrom)} to the common 0 V reference node (N0). It completes the closed loop so ${formatCurrent(Math.abs(current))} can return cleanly to the power supply without floating voltages.`;
    commonMistake =
      'Leaving a return pin ungrounded causes floating voltages and erratic DMM/CRO readings. Never connect a +V or signal wire into a GND terminal.';
  } else if (role === 'Supply') {
    howItWorks = `This supply wire delivers ${formatVoltage(vFrom)} from the power source into ${summarizeSide(wire.to, hitsTo)}. It supplies ${formatCurrent(Math.abs(current))} to bias the downstream components on node N${nodeFrom}.`;
    commonMistake =
      'Shorting this supply rail directly to GND or reversing polarized parts (electrolytic caps, LEDs, LM35) can overload the supply.';
  } else if (role === 'Feedback') {
    howItWorks = `This feedback path links the op-amp inverting/output stage at ${formatVoltage(vFrom)} through the external network, carrying ${formatCurrent(Math.abs(current))}. Negative feedback stabilizes closed-loop gain and keeps the inverting input near virtual ground.`;
    commonMistake =
      'Connecting the feedback resistor to Pin 3 (+) instead of Pin 2 (−) creates positive feedback and latches the output at ±Vsat.';
  } else {
    const absI = Math.abs(current);
    const flowText =
      absI > 1e-5
        ? `Right now ${formatCurrent(absI)} flows along this node at ${formatVoltage(vFrom)}.`
        : `This node sits at ${formatVoltage(vFrom)} with negligible DC current (${formatCurrent(absI)}).`;
    howItWorks = `This signal wire links ${summarizeSide(wire.from, hitsFrom)} to ${summarizeSide(wire.to, hitsTo)} on node N${nodeFrom}, forcing both terminals to the same electrical potential. ${flowText}`;
    if (allHits.some((h) => h.comp.type === 'diode_si' || h.comp.type === 'diode_zener' || h.comp.type === 'led')) {
      commonMistake =
        'Check diode/LED cathode orientation — reversing anode and cathode blocks forward conduction.';
    } else if (allHits.some((h) => h.comp.type === 'bjt_npn' || h.comp.type === 'jfet_n')) {
      commonMistake =
        'Verify pin order (C-B-E for BJT, D-S-G for JFET) so base/gate bias is applied to the control terminal.';
    }
  }

  return {
    wireId: wire.id,
    connectionText,
    netName,
    voltageFrom: vFrom,
    voltageTo: vTo,
    current,
    role,
    howItWorks,
    commonMistake,
  };
}

/**
 * Dynamically generates a live hover explanation card for any placed component.
 */
export function buildComponentExplanation(
  comp: PlacedComponent,
  components: PlacedComponent[],
  wires: Wire[],
  sim: SimulationResult
): ComponentExplanation | null {
  const def = COMPONENT_LIBRARY[comp.type];
  if (!def) return null;
  const pinHoles = getComponentPinHoles(comp, def);
  const simComp = sim.components[comp.id];

  const pins = def.pins.map((p) => {
    const hole = pinHoles[p.id];
    const voltage = simComp?.pinVoltages[p.id] ?? sim.holeVoltages[hole] ?? 0;
    const isGnd = isDedicatedGndPin(comp, p.id, components, wires);
    return {
      id: p.id,
      label: p.label,
      hole,
      voltage,
      isGnd,
    };
  });

  const current = simComp?.current ?? 0;
  const power = simComp?.power ?? 0;
  const region = simComp?.region;

  let liveSummary: string;
  if (comp.type === 'ground') {
    liveSummary = 'Clamps its 5-hole strip to the canonical 0 V GND reference.';
  } else if (comp.type === 'resistor' || comp.type === 'variable_resistor') {
    const vDrop = Math.abs((pins[0]?.voltage ?? 0) - (pins[1]?.voltage ?? 0));
    liveSummary = `Dropping ${formatVoltage(vDrop)} across ${formatComponentValue(comp)} with ${formatCurrent(Math.abs(current))} (${(power * 1000).toFixed(1)} mW).`;
  } else if (comp.type === 'led') {
    const bright = Math.round((simComp?.ledBrightness ?? 0) * 100);
    liveSummary = bright > 5 ? `Glowing at ${bright}% brightness (${formatCurrent(Math.abs(current))}).` : 'Off — forward voltage below turn-on threshold.';
  } else if (region) {
    liveSummary = `Operating in ${region} region at ${formatCurrent(Math.abs(current))} (${(power * 1000).toFixed(1)} mW).`;
  } else {
    liveSummary = `${formatComponentValue(comp)} drawing ${formatCurrent(Math.abs(current))} (${(power * 1000).toFixed(1)} mW).`;
  }

  return {
    componentId: comp.id,
    label: comp.label,
    name: def.name,
    partNumber: comp.props.partNumber,
    pins,
    current,
    power,
    region,
    liveSummary,
  };
}
