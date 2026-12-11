import { COMPONENT_LIBRARY } from '../data/components';
import {
  buildBreadboardConnectivity,
  formatHoleLabel,
  getComponentPinHoles,
  getIntrinsicConnectedHoles,
  getSplitAwareStripKey,
  getRailHalf,
  getRailSegmentHoles,
  NetlistConnectivity,
  parseMainHoleId,
  parseRailHoleId,
} from './breadboard';
import {
  formatCapacitance,
  formatInductance,
  formatResistance,
  formatVoltage,
} from './colorCode';
import { isDedicatedGndPin, traceGroundConnectionPath } from './gnd';
import { getLdrResistance, getNtcResistance } from './solver';
import {
  ComponentDefinition,
  FunctionGeneratorState,
  HoleId,
  PinDefinition,
  PlacedComponent,
  PowerSupplyState,
  SimulationResult,
  Wire,
  WireColor,
} from './types';

export type TerminalPolarity =
  | 'positive'
  | 'negative'
  | 'ground'
  | 'non_polarized'
  | 'signal'
  | 'output';

export interface TerminalWireLink {
  wireId: string;
  otherHole: HoleId;
  color: WireColor;
  label?: string;
}

export interface TerminalInspectionData {
  kind: 'component_pin' | 'power_rail' | 'breadboard_hole';
  componentId?: string;
  componentName?: string;
  referenceLabel?: string;
  partNumber?: string;
  pinId?: string;
  pinNumber?: number;
  terminalName: string;
  polarity: TerminalPolarity;
  polarityText: string;
  functionDescription: string;
  pinMappingText?: string;
  configuredValue?: string;
  holeId: HoleId;
  coordinateLabel: string;
  netNode: number;
  netStatusLabel: string;
  isFloating: boolean;
  isEnergized: boolean;
  simulatedVoltage: number | null;
  connectedWires: TerminalWireLink[];
  connectedWireIds: string[];
  connectedPeers: string[];
  highlightHoles: HoleId[];
  connectedToGround: boolean;
  reachesLowerGndRail: boolean;
  groundPathWireIds: string[];
  groundPathHoles: HoleId[];
  groundStatusText: string;
  canRouteToLowerGnd: boolean;
  railInfo?: {
    railId: 'top+' | 'top-' | 'bot+' | 'bot-';
    segment: 'full' | 'left' | 'right';
    segmentLabel: string;
    segmentHoles: HoleId[];
    configuredSupplyVoltage?: string;
  };
}

export interface PinTerminalMeta {
  pinNumber: number;
  terminalName: string;
  polarity: TerminalPolarity;
  polarityText: string;
  functionDescription: string;
  configuredValue?: string;
  pinMappingText?: string;
}

function getPolarityBadgeText(polarity: TerminalPolarity): string {
  switch (polarity) {
    case 'positive':
      return '+ Positive (+)';
    case 'negative':
      return '− Negative (−)';
    case 'ground':
      return '⏚ Ground (0 V)';
    case 'output':
      return '↦ Output';
    case 'signal':
      return '∿ Signal / Control';
    case 'non_polarized':
    default:
      return '○ Non-Polarized';
  }
}

function formatConfiguredComponentValue(
  comp: PlacedComponent,
  psu?: PowerSupplyState,
  fg?: FunctionGeneratorState
): string | undefined {
  const props = comp.props;
  switch (comp.type) {
    case 'resistor': {
      const r = props.resistance ?? 1000;
      const tol = props.tolerance ?? 5;
      return `${formatResistance(r)} (±${tol}%)`;
    }
    case 'variable_resistor':
      return `${formatResistance(props.resistance ?? 1000)} (max ${formatResistance(props.maxResistance ?? 10000)})`;
    case 'potentiometer':
      return `${formatResistance(props.resistance ?? 10000)} @ ${Math.round((props.wiper ?? 0.5) * 100)}% wiper`;
    case 'capacitor_ceramic':
      return `${formatCapacitance(props.capacitance ?? 1e-7)}${props.voltageRating ? ` / ${props.voltageRating} V` : ''}`;
    case 'capacitor_electrolytic':
      return `${formatCapacitance(props.capacitance ?? 470e-6)} / ${props.voltageRating ?? 25} V`;
    case 'inductor':
      return formatInductance(props.inductance ?? 10e-3);
    case 'diode_si':
      return `${props.partNumber ?? 'BY127'} (Vf ≈ ${(props.vf ?? 0.7).toFixed(2)} V)`;
    case 'diode_zener':
      return `${props.partNumber ?? 'EZ4.7'} (Vz = ${(props.vz ?? 4.7).toFixed(1)} V)`;
    case 'led': {
      const col = (props.ledColor ?? 'red').toUpperCase();
      return `${col} LED (Vf ≈ ${(props.vf ?? 1.8).toFixed(2)} V)`;
    }
    case 'photodiode':
      return `Illumination ${props.illumination ?? 50}%`;
    case 'bjt_npn':
    case 'bjt_pnp':
      return `${comp.type === 'bjt_npn' ? 'NPN' : 'PNP'} ${props.partNumber ?? ''} (β = ${props.beta ?? 110})`.trim();
    case 'jfet_n':
      return `${props.partNumber ?? 'BFW10'} (IDSS = ${((props.idss ?? 0.01) * 1000).toFixed(1)} mA, Vp = ${(props.vp ?? -4).toFixed(1)} V)`;
    case 'mosfet_n':
      return `${props.partNumber ?? '2N7000'} (Vth = ${(props.vth ?? 2.0).toFixed(1)} V)`;
    case 'opamp_741':
    case 'opamp_358':
      return `${props.partNumber ?? (comp.type === 'opamp_741' ? 'LM741' : 'LM358')} (Aol = ${(props.gain ?? 200000).toLocaleString()})`;
    case 'battery':
      return `${(props.voltage ?? 9).toFixed(2)} V DC`;
    case 'dc_supply_tap': {
      const ch = props.channel ?? 'A';
      if (psu) {
        const v =
          ch === 'A'
            ? psu.chAVoltage
            : ch === 'B'
              ? psu.chBVoltage
              : ch === 'pos15'
                ? 15
                : -15;
        return `Ch ${ch}: ${v.toFixed(2)} V (${psu.enabled ? 'ON' : 'OFF'})`;
      }
      return `Ch ${ch}`;
    }
    case 'ac_transformer':
      return `${psu?.acRmsVoltage ?? props.voltage ?? 9}–0–${psu?.acRmsVoltage ?? props.voltage ?? 9} Vrms @ ${psu?.acFrequency ?? 50} Hz`;
    case 'func_gen_tap':
      return fg
        ? `${fg.waveform.toUpperCase()} ${fg.amplitudeVpp.toFixed(1)} Vpp @ ${fg.frequency} Hz`
        : 'Function Generator';
    case 'ldr':
      return `${formatResistance(getLdrResistance(props.illumination ?? 50))} @ ${props.illumination ?? 50}% light`;
    case 'thermistor_ntc': {
      const temp = props.temperature ?? 25;
      return `${formatResistance(getNtcResistance(temp))} @ ${temp} °C`;
    }
    case 'lm35': {
      const temp = props.temperature ?? 28;
      return `${temp} °C → ${(temp * 10).toFixed(0)} mV (10 mV/°C)`;
    }
    case 'switch_spst':
    case 'push_button':
      return props.closed ? 'CLOSED (Conducting)' : 'OPEN (Disconnected)';
    case 'switch_spdt':
      return `Throw ${props.spdtThrow ?? 'A'} connected to Common`;
    case 'lamp':
    case 'buzzer':
      return `Load ~${formatResistance(props.resistance ?? 100)}`;
    default:
      return props.partNumber;
  }
}

/**
 * Computes consistent pin number, terminal name, explicit polarity, and electrical
 * function directly from COMPONENT_LIBRARY pin definitions for any component pin.
 */
export function getComponentPinTerminalMeta(
  comp: PlacedComponent,
  pinId: string,
  components: PlacedComponent[],
  wires: Wire[],
  psu?: PowerSupplyState,
  fg?: FunctionGeneratorState
): PinTerminalMeta {
  const def: ComponentDefinition | undefined = COMPONENT_LIBRARY[comp.type];
  const pins = def?.pins ?? [];
  const pinIdx = pins.findIndex((p) => p.id === pinId);
  const pinDef: PinDefinition | undefined = pinIdx >= 0 ? pins[pinIdx] : undefined;
  const pinNumber = pinIdx >= 0 ? pinIdx + 1 : 1;

  let terminalName = pinDef?.label ?? pinId.toUpperCase();
  let polarity: TerminalPolarity = 'non_polarized';
  let functionDescription = def?.functionInfo ?? 'Component electrical terminal.';
  let pinMappingText: string | undefined;

  const dedicatedGnd = isDedicatedGndPin(comp, pinId, components, wires);

  switch (comp.type) {
    case 'resistor':
      terminalName = pinId === 'p1' ? 'Terminal 1' : 'Terminal 2';
      polarity = 'non_polarized';
      functionDescription =
        pinId === 'p1'
          ? 'First electrical connection of the resistor (non-polarized — current can flow in either direction).'
          : 'Second electrical connection of the resistor (non-polarized — current can flow in either direction).';
      break;
    case 'variable_resistor':
      terminalName = pinId === 'p1' ? 'Terminal 1' : 'Wiper / Terminal 2';
      polarity = 'non_polarized';
      functionDescription =
        'Variable load resistance connection (non-polarized — adjusts series/load resistance RL).';
      break;
    case 'potentiometer':
      terminalName = pinId === 'p1' ? 'End A' : pinId === 'wiper' ? 'Wiper (Tap)' : 'End B';
      polarity = 'non_polarized';
      pinMappingText = '1: End A • 2: Wiper • 3: End B';
      functionDescription =
        pinId === 'wiper'
          ? 'Sliding center wiper tap outputting a variable potential between End A and End B.'
          : 'Outer resistive track terminal of the potentiometer (non-polarized).';
      break;
    case 'capacitor_ceramic':
      terminalName = pinId === 'p1' ? 'Terminal 1' : 'Terminal 2';
      polarity = 'non_polarized';
      functionDescription =
        'Non-polarized ceramic dielectric terminal; blocks DC and couples AC / timing signals equally in either orientation.';
      break;
    case 'capacitor_electrolytic':
      if (pinId === 'pos') {
        terminalName = 'Positive (+)';
        polarity = 'positive';
        functionDescription =
          'Positive electrolytic capacitor connection (longer lead). Keep at ≥ Cathode voltage to prevent dielectric damage.';
      } else {
        terminalName = 'Negative (−)';
        polarity = 'negative';
        functionDescription =
          'Negative electrolytic capacitor connection (white stripe side). Connects toward lower potential or ground return.';
      }
      break;
    case 'inductor':
      terminalName = pinId === 'p1' ? 'Terminal 1' : 'Terminal 2';
      polarity = 'non_polarized';
      functionDescription =
        'Non-polarized magnetic coil terminal; opposes sudden current changes (V = L di/dt).';
      break;
    case 'diode_si':
      if (pinId === 'anode') {
        terminalName = 'Anode';
        polarity = 'positive';
        functionDescription =
          'Anode (+): Current enters the silicon PN diode through this terminal during forward operation (P-side).';
      } else {
        terminalName = 'Cathode';
        polarity = 'negative';
        functionDescription =
          'Cathode (−): Current exits the diode through this terminal in forward bias (marked by silver/white band).';
      }
      break;
    case 'diode_zener':
      if (pinId === 'anode') {
        terminalName = 'Anode';
        polarity = 'positive';
        functionDescription =
          'Zener Anode: Forward current entry terminal; typically tied to 0 V ground return during positive shunt regulation.';
      } else {
        terminalName = 'Cathode';
        polarity = 'negative';
        functionDescription =
          'Zener Cathode (band end): Biased more positive than Anode in reverse breakdown to clamp output voltage at Vz.';
      }
      break;
    case 'led':
      if (pinId === 'anode') {
        terminalName = 'Anode';
        polarity = 'positive';
        functionDescription =
          'Current enters the LED through this terminal during forward operation (longer lead, + side).';
      } else {
        terminalName = 'Cathode';
        polarity = 'negative';
        functionDescription =
          'Current exits the LED through this terminal during forward operation (flat bevel / shorter lead, − side).';
      }
      break;
    case 'photodiode':
      if (pinId === 'anode') {
        terminalName = 'Anode';
        polarity = 'positive';
        functionDescription = 'Photodiode Anode (+): Positive junction terminal.';
      } else {
        terminalName = 'Cathode';
        polarity = 'negative';
        functionDescription = 'Photodiode Cathode (−): Negative junction terminal (reverse-biased in light-sensing mode).';
      }
      break;
    case 'bjt_npn':
    case 'bjt_pnp': {
      const isNpn = comp.type === 'bjt_npn';
      pinMappingText = `${comp.props.partNumber ?? (isNpn ? 'SL100' : 'SK100')} (${isNpn ? 'NPN' : 'PNP'}) • Pinout 1:C – 2:B – 3:E`;
      polarity = 'signal';
      if (pinId === 'c') {
        terminalName = 'Collector (C)';
        functionDescription = isNpn
          ? 'Collector (C): Receives main load current IC ≈ β·IB from positive collector supply when Base-Emitter is forward biased.'
          : 'Collector (C): Sinks main load current IC ≈ β·IB toward more negative collector supply in active/saturation mode.';
      } else if (pinId === 'b') {
        terminalName = 'Base (B)';
        functionDescription = isNpn
          ? 'Base (B): Control terminal; small positive current entering Base (VBE ≈ 0.7 V) turns ON Collector–Emitter conduction.'
          : 'Base (B): Control terminal; pulling Base ~0.7 V below Emitter turns ON PNP Collector–Emitter conduction.';
      } else {
        terminalName = 'Emitter (E)';
        functionDescription = isNpn
          ? 'Emitter (E): Emits total current IE = IB + IC; connected directly or via RE toward lower reference / ground.'
          : 'Emitter (E): Supplies emitter current IE = IB + IC from the positive emitter side.';
      }
      break;
    }
    case 'jfet_n':
      pinMappingText = `${comp.props.partNumber ?? 'BFW10'} (N-JFET) • Pinout 1:D – 2:S – 3:G`;
      polarity = 'signal';
      if (pinId === 'd') {
        terminalName = 'Drain (D)';
        functionDescription = 'Drain (D): Current enters the N-channel here from VDS positive supply.';
      } else if (pinId === 's') {
        terminalName = 'Source (S)';
        functionDescription = 'Source (S): Common reference terminal for both Gate-Source (VGS) and Drain-Source (VDS).';
      } else {
        terminalName = 'Gate (G)';
        functionDescription = 'Gate (G): Reverse-biased PN control terminal; negative VGS pinches off channel current ID.';
      }
      break;
    case 'mosfet_n':
      pinMappingText = `${comp.props.partNumber ?? '2N7000'} (N-MOSFET) • Pinout 1:D – 2:G – 3:S`;
      polarity = 'signal';
      if (pinId === 'd') {
        terminalName = 'Drain (D)';
        functionDescription = 'Drain (D): High-side channel terminal conducting ID when Gate exceeds threshold Vth.';
      } else if (pinId === 'g') {
        terminalName = 'Gate (G)';
        functionDescription = 'Gate (G): Insulated high-impedance control input (VGS > Vth induces the conducting channel).';
      } else {
        terminalName = 'Source (S)';
        functionDescription = 'Source (S): Carrier source return terminal; typically tied toward lower reference / GND.';
      }
      break;
    case 'opamp_741':
    case 'opamp_358': {
      const is358 = comp.type === 'opamp_358';
      pinMappingText = is358
        ? 'DIP-8 LM358: 1 OutA • 2 −InA • 3 +InA • 4 GND • 5 +InB • 6 −InB • 7 OutB • 8 V+'
        : 'DIP-8 LM741: 1 N1 • 2 −In • 3 +In • 4 V− • 5 N2 • 6 Out • 7 V+ • 8 NC';
      if (pinId === 'p3' || (is358 && pinId === 'p5')) {
        terminalName = is358 && pinId === 'p5' ? 'Non-inverting input B (+)' : 'Non-inverting input (+)';
        polarity = 'positive';
        functionDescription =
          'Non-inverting input (+): Output swings in phase with voltage applied here relative to the inverting (−) input.';
      } else if (pinId === 'p2' || (is358 && pinId === 'p6')) {
        terminalName = is358 && pinId === 'p6' ? 'Inverting input B (−)' : 'Inverting input (−)';
        polarity = 'negative';
        functionDescription =
          'Inverting input (−): Output swings 180° opposite to voltage here; receives negative feedback resistor Rf in closed-loop circuits.';
      } else if (pinId === 'p6' || (is358 && (pinId === 'p1' || pinId === 'p7'))) {
        terminalName = is358 ? (pinId === 'p1' ? 'Output A' : 'Output B') : 'Output';
        polarity = 'output';
        functionDescription =
          'Op-amp output terminal: Drives amplified voltage Vo = Aol(V+ − V−) clamped between supply rails.';
      } else if ((!is358 && pinId === 'p7') || (is358 && pinId === 'p8')) {
        terminalName = 'Positive Supply (V+)';
        polarity = 'positive';
        functionDescription = is358
          ? 'Positive DC power rail (Pin 8, typically +5 V to +15 V) required for op-amp operation.'
          : 'Positive DC power rail (Pin 7, typically +15 V) required for op-amp operation.';
      } else if (pinId === 'p4') {
        terminalName = is358 ? 'Ground / V− (Pin 4)' : 'Negative Supply (V−)';
        polarity = is358 ? 'ground' : 'negative';
        functionDescription = is358
          ? 'Single-supply GND (0 V) or negative rail reference for Dual Op-Amp LM358.'
          : 'Negative DC power rail (Pin 4, typically −15 V split supply or 0 V single-supply reference).';
      } else {
        terminalName = pinDef?.label ?? pinId;
        polarity = 'non_polarized';
        functionDescription =
          pinId === 'p8'
            ? 'No Internal Connection (NC) — leave unconnected.'
            : 'Offset Null trim terminal (normally left open in standard amplifier/integrator labs).';
      }
      break;
    }
    case 'ic_555':
      pinMappingText = 'DIP-8 NE555: 1 GND • 2 TRIG • 3 OUT • 4 RST • 5 CTRL • 6 THRES • 7 DISCH • 8 VCC';
      if (pinId === 'p1') {
        terminalName = 'GND (Pin 1)';
        polarity = 'ground';
        functionDescription = '0 V ground reference pin of the NE555 timer IC.';
      } else if (pinId === 'p8') {
        terminalName = 'VCC (Pin 8)';
        polarity = 'positive';
        functionDescription = 'Positive supply voltage (+5 V to +15 V) for the NE555 timer.';
      } else if (pinId === 'p3') {
        terminalName = 'Output (Pin 3)';
        polarity = 'output';
        functionDescription = 'Timer square-wave/pulse output switching between ~0 V and ~VCC − 1.4 V.';
      } else {
        polarity = 'signal';
        functionDescription =
          pinId === 'p2'
            ? 'Trigger input (sets output HIGH when < 1/3 VCC).'
            : pinId === 'p6'
              ? 'Threshold input (resets output LOW when > 2/3 VCC).'
              : pinId === 'p7'
                ? 'Discharge open-collector pin that drains the timing capacitor when output is LOW.'
                : pinId === 'p4'
                  ? 'Active-low Reset pin (tie HIGH to VCC for normal astable/monostable timing).'
                  : 'Control Voltage (2/3 VCC internal divider tap; optional bypass capacitor to GND).';
      }
      break;
    case 'dc_supply_tap':
    case 'battery':
      if (pinId === 'pos') {
        terminalName = 'Positive (+V)';
        polarity = 'positive';
        functionDescription = 'Positive DC voltage output terminal.';
      } else {
        terminalName = dedicatedGnd ? 'GND Return (− / 0 V)' : 'Negative (−)';
        polarity = dedicatedGnd ? 'ground' : 'negative';
        functionDescription = dedicatedGnd
          ? '0 V negative return reference of the DC supply.'
          : 'Floating/negative terminal (−) of the DC source (e.g., negative bias when Positive is tied to GND).';
      }
      break;
    case 'ac_transformer':
      if (pinId === 'ct') {
        terminalName = '0 V Center Tap (CT)';
        polarity = 'ground';
        functionDescription = '0 V midpoint reference of the 9–0–9 V secondary winding.';
      } else {
        terminalName = pinId === 'ac1' ? '9 V AC1' : '9 V AC2';
        polarity = 'signal';
        functionDescription =
          '9 Vrms (50 Hz) sinusoidal secondary winding output (180° out of phase with the opposite winding).';
      }
      break;
    case 'func_gen_tap':
      if (pinId === 'gnd') {
        terminalName = 'GND Return (−)';
        polarity = 'ground';
        functionDescription = '0 V coaxial shield reference of the Function Generator.';
      } else {
        terminalName = 'AC Signal Output';
        polarity = 'signal';
        functionDescription = 'Time-varying periodic waveform output (Sine/Square/Triangle/Ramp).';
      }
      break;
    case 'ground':
      terminalName = 'Ground Reference (0 V)';
      polarity = 'ground';
      functionDescription = 'Canonical 0 V reference node (N0) for nodal voltage analysis.';
      break;
    case 'lm35':
      if (pinId === 'vcc') {
        terminalName = 'VCC (+5 V)';
        polarity = 'positive';
        functionDescription = 'Positive power supply input (requires ≥ 4 V relative to GND).';
      } else if (pinId === 'gnd') {
        terminalName = 'GND (Pin 3)';
        polarity = 'ground';
        functionDescription = '0 V ground reference pin of the LM35 temperature sensor.';
      } else {
        terminalName = 'Vout (10 mV/°C)';
        polarity = 'output';
        functionDescription = 'Linear analog temperature output producing 10 mV per °C.';
      }
      break;
    case 'myrio':
    case 'hc05':
      if (dedicatedGnd || pinDef?.role === 'gnd') {
        polarity = 'ground';
        functionDescription = '0 V digital/analog ground return terminal.';
      } else if (pinDef?.role === 'pos') {
        polarity = 'positive';
        functionDescription = '+5 V DC power supply pin.';
      } else if (pinDef?.role === 'out') {
        polarity = 'output';
        functionDescription = `${pinDef.label} active output / UART TX line.`;
      } else {
        polarity = 'signal';
        functionDescription = `${pinDef?.label ?? pinId} analog/digital I/O terminal.`;
      }
      break;
    case 'switch_spst':
    case 'push_button':
      polarity = 'non_polarized';
      functionDescription =
        comp.props.closed
          ? 'Switch contact (currently CLOSED — conducts bidirectionally).'
          : 'Switch contact (currently OPEN — circuit broken between terminals).';
      break;
    case 'switch_spdt':
      polarity = 'non_polarized';
      functionDescription =
        pinId === 'com'
          ? `Common pole — currently switched to Throw ${comp.props.spdtThrow ?? 'A'}.`
          : `Throw ${pinId.toUpperCase()} contact (non-polarized changeover terminal).`;
      break;
    case 'ldr':
    case 'thermistor_ntc':
    case 'lamp':
      polarity = 'non_polarized';
      functionDescription = def?.functionInfo ?? 'Non-polarized resistive sensor/load terminal.';
      break;
    case 'buzzer':
      if (pinId === 'pos') {
        terminalName = 'Positive (+)';
        polarity = 'positive';
        functionDescription = 'Positive drive terminal (+5 V piezo buzzer).';
      } else {
        terminalName = 'Negative (−)';
        polarity = 'negative';
        functionDescription = 'Negative return terminal (wire to transistor Collector or GND).';
      }
      break;
    default:
      if (dedicatedGnd || pinDef?.role === 'gnd') polarity = 'ground';
      else if (pinDef?.role === 'pos' || pinDef?.role === 'anode') polarity = 'positive';
      else if (pinDef?.role === 'neg' || pinDef?.role === 'cathode') polarity = 'negative';
      else if (pinDef?.role === 'out') polarity = 'output';
      else if (pinDef?.role === 'signal') polarity = 'signal';
      else polarity = 'non_polarized';
  }

  return {
    pinNumber,
    terminalName,
    polarity,
    polarityText: getPolarityBadgeText(polarity),
    functionDescription,
    configuredValue: formatConfiguredComponentValue(comp, psu, fg),
    pinMappingText,
  };
}

/**
 * Builds complete, live smart-tooltip inspection data for ANY component pin,
 * breadboard power rail segment, or main terminal strip hole across 3D, 2D, and Schematic views.
 */
export function buildTerminalInspection(params: {
  holeId: HoleId;
  compPin?: { comp: PlacedComponent; pinId: string };
  components: PlacedComponent[];
  wires: Wire[];
  sim: SimulationResult;
  psu?: PowerSupplyState;
  fg?: FunctionGeneratorState;
  conn?: NetlistConnectivity;
  splitRails?: boolean;
}): TerminalInspectionData {
  const {
    holeId,
    compPin,
    components,
    wires,
    sim,
    psu,
    fg,
    splitRails = false,
  } = params;
  const conn =
    params.conn ?? buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY, [], splitRails);
  const netNode = conn.getNodeForHole(holeId);
  const targetStrip = getSplitAwareStripKey(holeId, splitRails);
  const rawVoltage = sim.nodeVoltages[netNode];
  const simulatedVoltage = typeof rawVoltage === 'number' && Number.isFinite(rawVoltage) ? rawVoltage : 0;

  // Connected wires touching the same electrical net or intrinsic strip
  const connectedWires: TerminalWireLink[] = [];
  const connectedWireIds: string[] = [];
  for (const w of wires) {
    const sFrom = getSplitAwareStripKey(w.from, splitRails);
    const sTo = getSplitAwareStripKey(w.to, splitRails);
    if (sFrom === targetStrip || sTo === targetStrip) {
      connectedWireIds.push(w.id);
      connectedWires.push({
        wireId: w.id,
        otherHole: sFrom === targetStrip ? w.to : w.from,
        color: w.color,
        label: w.label,
      });
    }
  }

  // Connected peer component pins sharing the exact electrical node
  const connectedPeers: string[] = [];
  for (const c of components) {
    const def = COMPONENT_LIBRARY[c.type];
    if (!def) continue;
    const pinHoles = getComponentPinHoles(c, def);
    for (const p of def.pins) {
      const pHole = pinHoles[p.id];
      if (!pHole) continue;
      if (compPin && c.id === compPin.comp.id && p.id === compPin.pinId) continue;
      if (conn.getNodeForHole(pHole) === netNode) {
        connectedPeers.push(`${c.label} ${p.label} (${formatHoleLabel(pHole)})`);
      }
    }
  }

  // All wires in the connected net (for net highlighting)
  const netWireIds = new Set<string>(connectedWireIds);
  for (const w of wires) {
    if (conn.getNodeForHole(w.from) === netNode && netNode >= 0) {
      // Only highlight net wires when the node actually links >= 2 endpoints (avoid highlighting unconnected single strips globally)
      if (connectedWires.length > 0 || connectedPeers.length > 0 || netNode === 0) {
        netWireIds.add(w.id);
      }
    }
  }

  const allKnown = Object.keys(conn.holeToNode);
  const highlightHoles = Array.from(
    new Set([
      ...getIntrinsicConnectedHoles(holeId, splitRails),
      ...conn.getConnectedHoles(holeId, allKnown).slice(0, 60),
    ])
  );

  const gndTrace = traceGroundConnectionPath(holeId, components, wires, splitRails);
  const hasAnyWireOnStrip = connectedWires.length > 0;
  const hasAnyPeerOnStrip = components.some((c) => {
    const def = COMPONENT_LIBRARY[c.type];
    if (!def) return false;
    const ph = getComponentPinHoles(c, def);
    return Object.entries(ph).some(
      ([pid, h]) =>
        getSplitAwareStripKey(h, splitRails) === targetStrip &&
        !(compPin && c.id === compPin.comp.id && pid === compPin.pinId)
    );
  });

  const isFloating = netNode !== 0 && !hasAnyWireOnStrip && !hasAnyPeerOnStrip;
  const netStatusLabel =
    netNode === 0
      ? 'GND (0 V Reference)'
      : isFloating
        ? 'Unconnected / Floating'
        : `Net N${netNode} (${formatVoltage(simulatedVoltage)})`;

  const coordinateLabel = formatHoleLabel(holeId);
  const isEnergized = Boolean(psu?.enabled) || components.some((c) => c.type === 'battery');

  // 1. Specific Component Pin Inspection
  if (compPin) {
    const { comp, pinId } = compPin;
    const def = COMPONENT_LIBRARY[comp.type];
    const meta = getComponentPinTerminalMeta(comp, pinId, components, wires, psu, fg);
    const canRouteToLowerGnd =
      !gndTrace.connectedToGnd &&
      (meta.polarity === 'ground' ||
        meta.polarity === 'negative' ||
        isDedicatedGndPin(comp, pinId, components, wires));

    return {
      kind: 'component_pin',
      componentId: comp.id,
      componentName: def?.name ?? comp.type,
      referenceLabel: comp.label,
      partNumber: comp.props.partNumber,
      pinId,
      pinNumber: meta.pinNumber,
      terminalName: meta.terminalName,
      polarity: meta.polarity,
      polarityText: meta.polarityText,
      functionDescription: meta.functionDescription,
      pinMappingText: meta.pinMappingText,
      configuredValue: meta.configuredValue,
      holeId,
      coordinateLabel,
      netNode,
      netStatusLabel,
      isFloating,
      isEnergized,
      simulatedVoltage,
      connectedWires,
      connectedWireIds: Array.from(netWireIds),
      connectedPeers: connectedPeers.slice(0, 6),
      highlightHoles,
      connectedToGround: gndTrace.connectedToGnd,
      reachesLowerGndRail: gndTrace.reachesLowerGndRail,
      groundPathWireIds: gndTrace.pathWireIds,
      groundPathHoles: gndTrace.pathHoles,
      groundStatusText:
        meta.polarity === 'ground' || meta.polarity === 'negative'
          ? gndTrace.connectedToGnd
            ? gndTrace.targetDescription
            : 'Disconnected from GND rail'
          : gndTrace.connectedToGnd
            ? gndTrace.targetDescription
            : 'Not tied to 0 V ground',
      canRouteToLowerGnd,
    };
  }

  // 2. Power Rail Inspection (Top+/Top-/Bot+/Bot-, distinguishing split segments)
  const rail = parseRailHoleId(holeId);
  if (rail) {
    const isPos = rail.rail === 'top+' || rail.rail === 'bot+';
    const isBot = rail.rail === 'bot+' || rail.rail === 'bot-';
    const half = getRailHalf(rail.col);
    const segType: 'full' | 'left' | 'right' = splitRails
      ? half === 'L'
        ? 'left'
        : 'right'
      : 'full';
    const segmentLabel = splitRails
      ? `${half === 'L' ? 'Left Segment (Cols 3–31)' : 'Right Segment (Cols 33–61)'}`
      : 'Full Continuous Bus (50 Holes)';
    const segmentHoles = getRailSegmentHoles(holeId, splitRails);

    let polarity: TerminalPolarity = isPos ? 'positive' : netNode === 0 ? 'ground' : 'negative';
    if (!isPos && netNode !== 0 && splitRails) {
      polarity = 'negative';
    }

    const railTitle = isPos
      ? isBot
        ? 'Lower Positive Supply Rail (+)'
        : 'Upper Positive Supply Rail (+)'
      : isBot
        ? 'Lower Ground / Negative Rail (− / GND)'
        : 'Upper Ground / Negative Rail (− / GND)';

    const configuredSupplyVoltage = isPos
      ? isFloating && Math.abs(simulatedVoltage) < 0.01
        ? psu
          ? `Unwired (${psu.enabled ? `Ch A set to ${psu.chAVoltage.toFixed(1)} V` : 'Supply OFF'})`
          : 'Unwired (+V rail)'
        : formatVoltage(simulatedVoltage)
      : '0 V Reference';

    const functionDescription = isPos
      ? `Positive DC supply bus (${segmentLabel}). ${
          isBot
            ? 'Electrically isolated from the Upper + Rail unless jumpered together.'
            : 'Distributes positive supply voltage along its connected horizontal holes.'
        }`
      : polarity === 'ground'
        ? `Common 0 V ground reference rail (${segmentLabel}). Returns current cleanly from circuit ground terminals.`
        : `Isolated negative bus (${segmentLabel}). Bridge to Lower GND Rail with a black wire to reference at 0 V.`;

    return {
      kind: 'power_rail',
      terminalName: railTitle,
      polarity,
      polarityText: getPolarityBadgeText(polarity),
      functionDescription,
      configuredValue: configuredSupplyVoltage,
      holeId,
      coordinateLabel,
      netNode,
      netStatusLabel,
      isFloating,
      isEnergized,
      simulatedVoltage,
      connectedWires,
      connectedWireIds: Array.from(netWireIds),
      connectedPeers: connectedPeers.slice(0, 6),
      highlightHoles: Array.from(new Set([...segmentHoles, ...highlightHoles])),
      connectedToGround: gndTrace.connectedToGnd,
      reachesLowerGndRail: gndTrace.reachesLowerGndRail,
      groundPathWireIds: gndTrace.pathWireIds,
      groundPathHoles: gndTrace.pathHoles,
      groundStatusText: gndTrace.targetDescription,
      canRouteToLowerGnd: false,
      railInfo: {
        railId: rail.rail,
        segment: segType,
        segmentLabel,
        segmentHoles,
        configuredSupplyVoltage,
      },
    };
  }

  // 3. Breadboard Terminal Hole Inspection (empty hole or strip hole)
  const main = parseMainHoleId(holeId);
  const stripName = main
    ? `Strip ${main.row < 5 ? 'A–E' : 'F–J'}${main.col} (${main.row < 5 ? 'Upper' : 'Lower'} 5-Hole Bus)`
    : formatHoleLabel(holeId);

  // If another component pin already sits on this 5-hole strip, describe that connection too
  let occupantPin: { comp: PlacedComponent; pin: PinDefinition } | undefined;
  for (const c of components) {
    const def = COMPONENT_LIBRARY[c.type];
    if (!def) continue;
    const ph = getComponentPinHoles(c, def);
    for (const p of def.pins) {
      if (getSplitAwareStripKey(ph[p.id], splitRails) === targetStrip) {
        occupantPin = { comp: c, pin: p };
        break;
      }
    }
    if (occupantPin) break;
  }

  if (occupantPin) {
    const occMeta = getComponentPinTerminalMeta(
      occupantPin.comp,
      occupantPin.pin.id,
      components,
      wires,
      psu,
      fg
    );
    return {
      kind: 'breadboard_hole',
      componentId: occupantPin.comp.id,
      componentName: COMPONENT_LIBRARY[occupantPin.comp.type]?.name,
      referenceLabel: occupantPin.comp.label,
      partNumber: occupantPin.comp.props.partNumber,
      pinId: occupantPin.pin.id,
      pinNumber: occMeta.pinNumber,
      terminalName: `${coordinateLabel} (Shared Strip → ${occupantPin.comp.label} ${occMeta.terminalName})`,
      polarity: occMeta.polarity,
      polarityText: occMeta.polarityText,
      functionDescription: `5-hole vertical strip connecting directly to ${occupantPin.comp.label} ${occMeta.terminalName}. ${occMeta.functionDescription}`,
      configuredValue: occMeta.configuredValue,
      pinMappingText: occMeta.pinMappingText,
      holeId,
      coordinateLabel,
      netNode,
      netStatusLabel,
      isFloating,
      isEnergized,
      simulatedVoltage,
      connectedWires,
      connectedWireIds: Array.from(netWireIds),
      connectedPeers: connectedPeers.slice(0, 6),
      highlightHoles,
      connectedToGround: gndTrace.connectedToGnd,
      reachesLowerGndRail: gndTrace.reachesLowerGndRail,
      groundPathWireIds: gndTrace.pathWireIds,
      groundPathHoles: gndTrace.pathHoles,
      groundStatusText: gndTrace.targetDescription,
      canRouteToLowerGnd: false,
    };
  }

  return {
    kind: 'breadboard_hole',
    terminalName: stripName,
    polarity: netNode === 0 ? 'ground' : 'non_polarized',
    polarityText: netNode === 0 ? '⏚ Ground (0 V)' : '○ Terminal Strip Hole',
    functionDescription:
      'Vertical 5-hole copper bus strip (isolated across the central IC channel). Any leads or wires placed here share the same node.',
    holeId,
    coordinateLabel,
    netNode,
    netStatusLabel,
    isFloating,
    isEnergized,
    simulatedVoltage,
    connectedWires,
    connectedWireIds: Array.from(netWireIds),
    connectedPeers: connectedPeers.slice(0, 6),
    highlightHoles,
    connectedToGround: gndTrace.connectedToGnd,
    reachesLowerGndRail: gndTrace.reachesLowerGndRail,
    groundPathWireIds: gndTrace.pathWireIds,
    groundPathHoles: gndTrace.pathHoles,
    groundStatusText: gndTrace.targetDescription,
    canRouteToLowerGnd: false,
  };
}
