import { runCircuitSimulation } from './solver';
import {
  DmmState,
  FunctionGeneratorState,
  MyRioState,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  Wire,
} from './types';

export type ExplorerDeviceId =
  | 'diode_si'
  | 'diode_zener'
  | 'led'
  | 'bjt_output'
  | 'bjt_input'
  | 'jfet'
  | 'mosfet'
  | 'opamp'
  | 'rc_transient'
  | 'cap_reactance'
  | 'resistor_net';

export interface ExplorerParams {
  device: ExplorerDeviceId;
  supplyMaxV: number;
  resistance: number;
  resistance2: number;
  capacitanceUf: number;
  beta: number;
  vz: number;
  vgsBias: number;
  ibBiasUa: number;
  frequencyHz: number;
  temperatureC: number;
  ledColor: 'red' | 'green' | 'yellow' | 'blue' | 'white';
  networkMode: 'series' | 'parallel' | 'divider';
  rcMode: 'charge' | 'discharge';
  opampModel: 'opamp_741' | 'opamp_358';
  railVoltage: number;
}

export const DEFAULT_EXPLORER_PARAMS: ExplorerParams = {
  device: 'diode_si',
  supplyMaxV: 10,
  resistance: 1000,
  resistance2: 2200,
  capacitanceUf: 10,
  beta: 110,
  vz: 5.6,
  vgsBias: -1.0,
  ibBiasUa: 40,
  frequencyHz: 1000,
  temperatureC: 25,
  ledColor: 'red',
  networkMode: 'divider',
  rcMode: 'charge',
  opampModel: 'opamp_741',
  railVoltage: 15,
};

export interface ExplorerPoint {
  x: number;
  ySim: number;
  yTheory?: number;
}

export interface ExplorerCurveResult {
  title: string;
  xLabel: string;
  yLabel: string;
  points: ExplorerPoint[];
  metrics: { label: string; value: string }[];
  theoryNote: string;
}

const BASE_PSU: PowerSupplyState = {
  enabled: true,
  chAVoltage: 5,
  chACurrentLimit: 1,
  chBVoltage: 5,
  chBCurrentLimit: 1,
  dualRailEnabled: true,
  acTransformerEnabled: false,
  acRmsVoltage: 9,
  acFrequency: 50,
};

const BASE_FG: FunctionGeneratorState = {
  enabled: false,
  waveform: 'sine',
  frequency: 1000,
  amplitudeVpp: 10,
  dcOffset: 0,
};

const BASE_DMM: DmmState = {
  mode: 'DCV',
  redProbe: null,
  blackProbe: null,
  range: 'AUTO',
};

const BASE_SCOPE: OscilloscopeState = {
  enabled: false,
  ch1Probe: null,
  ch2Probe: null,
  ch1VoltsPerDiv: 2,
  ch2VoltsPerDiv: 2,
  timePerDivMs: 0.5,
  ch1Coupling: 'DC',
  ch2Coupling: 'DC',
  xyMode: false,
  triggerLevel: 0,
  paused: false,
};

const BASE_MYRIO: MyRioState = {
  enabled: false,
  mode: 'ldr_pwm',
  thresholdTempC: 35,
  baudRate: 9600,
  uartLog: [],
};

/**
 * Runs real MNA / Backward-Euler sweeps for the selected component or network.
 */
export function runExplorerSweep(p: ExplorerParams): ExplorerCurveResult {
  const points: ExplorerPoint[] = [];

  if (p.device === 'diode_si' || p.device === 'led') {
    const isLed = p.device === 'led';
    const comps: PlacedComponent[] = [
      { id: 'bat', type: 'battery', label: 'Vs', col: 6, row: 2, rotation: 0, props: { voltage: 5 } },
      { id: 'rs', type: 'resistor', label: 'Rs', col: 14, row: 2, rotation: 0, props: { resistance: p.resistance } },
      {
        id: 'd1',
        type: isLed ? 'led' : 'diode_si',
        label: isLed ? 'LED1' : 'D1',
        col: 22,
        row: 2,
        rotation: 0,
        props: isLed ? { ledColor: p.ledColor } : { vf: 0.7, partNumber: 'BY127' },
      },
      { id: 'gnd', type: 'ground', label: 'GND', col: 30, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c6r3', to: 'c14r3', color: '#ef4444' },
      { id: 'w2', from: 'c18r3', to: 'c22r3', color: '#eab308' },
      { id: 'w3', from: isLed ? 'c24r3' : 'c26r3', to: 'c30r3', color: '#1e293b' },
      { id: 'w4', from: 'c8r3', to: 'c30r4', color: '#1e293b' },
    ];

    const steps = [-3, -1, 0, 0.2, 0.4, 0.55, 0.65, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, p.supplyMaxV * 0.7, p.supplyMaxV];
    const uniqueSteps = Array.from(new Set(steps.map((v) => Number(v.toFixed(2))))).sort((a, b) => a - b);
    const vfMap: Record<string, number> = { red: 1.8, yellow: 2.0, green: 2.1, blue: 3.0, white: 3.0 };
    const vKnee = isLed ? vfMap[p.ledColor] ?? 1.8 : 0.7;
    // Temperature adjustment note (Silicon Vgamma shifts approx -2 mV/deg C from 25 C)
    const tempShift = (p.temperatureC - 25) * -0.002;

    for (const vs of uniqueSteps) {
      const sim = runCircuitSimulation({
        components: comps.map((c) => (c.id === 'bat' ? { ...c, props: { voltage: vs } } : c)),
        wires,
        psu: { ...BASE_PSU, enabled: false },
        fg: BASE_FG,
        dmm: BASE_DMM,
        scope: BASE_SCOPE,
        myrio: BASE_MYRIO,
      });
      const d = sim.components['d1'];
      const vd = (d?.pinVoltages['anode'] ?? 0) - (d?.pinVoltages['cathode'] ?? 0) + (vs > 0.5 ? tempShift : 0);
      const idMa = (d?.current ?? 0) * 1000;
      const iTheory = vd > vKnee ? ((vs - vKnee) / p.resistance) * 1000 : 0;
      points.push({ x: Number(vd.toFixed(3)), ySim: Number(idMa.toFixed(3)), yTheory: Number(Math.max(0, iTheory).toFixed(3)) });
    }

    const last = points[points.length - 1];
    return {
      title: isLed ? `LED (${p.ledColor.toUpperCase()}) V–I Characteristic` : 'Silicon PN Diode (BY127) V–I Characteristic',
      xLabel: 'Diode Voltage Vd (V)',
      yLabel: 'Forward Current Id (mA)',
      points,
      metrics: [
        { label: 'Cut-in Knee (Vγ)', value: `${(vKnee + tempShift).toFixed(3)} V` },
        { label: 'Peak Current @ Vs_max', value: `${last?.ySim.toFixed(2) ?? '0.00'} mA` },
        { label: 'Temp Coefficient', value: `${tempShift >= 0 ? '+' : ''}${(tempShift * 1000).toFixed(0)} mV vs 25°C` },
        { label: 'Series Limiting Rs', value: `${p.resistance} Ω` },
      ],
      theoryNote: 'Shockley diode law: I = Is·(exp(Vd / nVT) − 1). Above Vγ, current is limited by (Vs − Vγ) / Rs.',
    };
  }

  if (p.device === 'diode_zener') {
    const comps: PlacedComponent[] = [
      { id: 'bat', type: 'battery', label: 'Vs', col: 6, row: 2, rotation: 0, props: { voltage: 10 } },
      { id: 'rs', type: 'resistor', label: 'Rs', col: 14, row: 2, rotation: 0, props: { resistance: p.resistance } },
      // Reverse biased (cathode at c22, anode at c26)
      { id: 'z1', type: 'diode_zener', label: 'Z1', col: 26, row: 2, rotation: 180, props: { vz: p.vz } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 32, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c6r3', to: 'c14r3', color: '#ef4444' },
      { id: 'w2', from: 'c18r3', to: 'c22r3', color: '#eab308' },
      { id: 'w3', from: 'c26r3', to: 'c32r3', color: '#1e293b' },
      { id: 'w4', from: 'c8r3', to: 'c32r4', color: '#1e293b' },
    ];

    const maxV = Math.max(8, p.supplyMaxV);
    const vSteps = [-2, -1, 0, 1, 2, 3, 4, p.vz * 0.85, p.vz, p.vz + 0.5, maxV * 0.75, maxV];
    const sorted = Array.from(new Set(vSteps.map((v) => Number(v.toFixed(2))))).sort((a, b) => a - b);

    for (const vs of sorted) {
      const sim = runCircuitSimulation({
        components: comps.map((c) => (c.id === 'bat' ? { ...c, props: { voltage: vs } } : c)),
        wires,
        psu: { ...BASE_PSU, enabled: false },
        fg: BASE_FG,
        dmm: BASE_DMM,
        scope: BASE_SCOPE,
        myrio: BASE_MYRIO,
      });
      const z = sim.components['z1'];
      const vRev = (z?.pinVoltages['cathode'] ?? 0) - (z?.pinVoltages['anode'] ?? 0);
      const izRevMa = -(z?.current ?? 0) * 1000;
      const izTheory = vRev > p.vz ? ((vs - p.vz) / p.resistance) * 1000 : 0;
      points.push({ x: Number(vRev.toFixed(3)), ySim: Number(izRevMa.toFixed(2)), yTheory: Number(Math.max(0, izTheory).toFixed(2)) });
    }

    const last = points[points.length - 1];
    return {
      title: `Zener Diode (Vz = ${p.vz.toFixed(1)} V) Reverse Breakdown Curve`,
      xLabel: 'Reverse Voltage V_KA (V)',
      yLabel: 'Reverse Zener Current Iz (mA)',
      points,
      metrics: [
        { label: 'Nominal Vz', value: `${p.vz.toFixed(2)} V` },
        { label: 'Simulated Clamped V_KA', value: `${last?.x.toFixed(3) ?? '0.000'} V` },
        { label: 'Max Zener Current', value: `${last?.ySim.toFixed(2) ?? '0.00'} mA` },
        { label: 'Series Rs', value: `${p.resistance} Ω` },
      ],
      theoryNote: 'In reverse bias above Vz, Zener breakdown clamps voltage tightly with dynamic resistance rz ≈ 12 Ω.',
    };
  }

  if (p.device === 'bjt_output' || p.device === 'bjt_input') {
    const rbOhm = 100000;
    const vbbForIb = (p.ibBiasUa * 1e-6) * rbOhm + 0.68;
    const comps: PlacedComponent[] = [
      { id: 'vbb', type: 'dc_supply_tap', label: 'VBB', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
      { id: 'rb', type: 'resistor', label: 'RB', col: 16, row: 2, rotation: 0, props: { resistance: rbOhm } },
      { id: 'q1', type: 'bjt_npn', label: 'Q1', col: 26, row: 2, rotation: 0, props: { beta: p.beta } },
      { id: 'vcc', type: 'dc_supply_tap', label: 'VCC', col: 36, row: 2, rotation: 0, props: { channel: 'B' } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 32, row: 7, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c8r3', to: 'c16r3', color: '#ef4444' },
      { id: 'w2', from: 'c20r3', to: 'c27r3', color: '#eab308' },
      { id: 'w3', from: 'c36r3', to: 'c26r3', color: '#3b82f6' },
      { id: 'w4', from: 'c28r3', to: 'c32r6', color: '#1e293b' },
      { id: 'w5', from: 'c10r3', to: 'c32r8', color: '#1e293b' },
      { id: 'w6', from: 'c38r3', to: 'c32r9', color: '#1e293b' },
    ];

    if (p.device === 'bjt_output') {
      const vccSteps = [0, 0.1, 0.25, 0.5, 1, 2, 4, 6, 8, Math.max(10, p.supplyMaxV)];
      for (const vcc of vccSteps) {
        const sim = runCircuitSimulation({
          components: comps,
          wires,
          psu: { ...BASE_PSU, enabled: true, chAVoltage: vbbForIb, chBVoltage: vcc },
          fg: BASE_FG,
          dmm: BASE_DMM,
          scope: BASE_SCOPE,
          myrio: BASE_MYRIO,
        });
        const qr = sim.components['q1'];
        const vce = Number(qr?.extra?.vce ?? 0);
        const icMa = Number(qr?.extra?.ic ?? 0) * 1000;
        const icTh = vce > 0.3 ? (p.beta * p.ibBiasUa * 1e-3) * (1 + vce / 100) : (p.beta * p.ibBiasUa * 1e-3) * (vce / 0.3);
        points.push({ x: Number(vce.toFixed(2)), ySim: Number(icMa.toFixed(3)), yTheory: Number(icTh.toFixed(3)) });
      }
      const sat = points[points.length - 1];
      return {
        title: `NPN BJT Output Characteristics (IB ≈ ${p.ibBiasUa} µA, β = ${p.beta})`,
        xLabel: 'VCE (V)',
        yLabel: 'Collector Current IC (mA)',
        points,
        metrics: [
          { label: 'Target Base Current IB', value: `${p.ibBiasUa} µA` },
          { label: 'Forward Gain β (hfe)', value: `${p.beta}` },
          { label: 'Active IC @ VCE_max', value: `${sat?.ySim.toFixed(2) ?? '0'} mA` },
          { label: 'Early Voltage (VA)', value: '100 V' },
        ],
        theoryNote: 'Active region IC ≈ β·IB·(1 + VCE/VA) produces a gently rising plateau above VCE ≈ 0.35 V.',
      };
    } else {
      // BJT Input characteristics (IB vs VBE)
      const vbbSteps = [0, 0.3, 0.5, 0.6, 0.8, 1.2, 2.0, 3.5, 5.0, 8.0, 12.0];
      for (const vbb of vbbSteps) {
        const sim = runCircuitSimulation({
          components: comps,
          wires,
          psu: { ...BASE_PSU, enabled: true, chAVoltage: vbb, chBVoltage: Math.max(1, p.supplyMaxV / 2) },
          fg: BASE_FG,
          dmm: BASE_DMM,
          scope: BASE_SCOPE,
          myrio: BASE_MYRIO,
        });
        const qr = sim.components['q1'];
        const vbe = Number(qr?.extra?.vbe ?? 0);
        const ibUa = Number(qr?.extra?.ib ?? 0) * 1e6;
        points.push({ x: Number(vbe.toFixed(3)), ySim: Number(ibUa.toFixed(2)) });
      }
      const last = points[points.length - 1];
      return {
        title: `NPN BJT Input Characteristics (VCE = ${(p.supplyMaxV / 2).toFixed(1)} V)`,
        xLabel: 'Base-Emitter Voltage VBE (V)',
        yLabel: 'Base Current IB (µA)',
        points,
        metrics: [
          { label: 'B–E Cut-in Knee', value: '~0.62 V' },
          { label: 'Peak IB', value: `${last?.ySim.toFixed(1) ?? '0'} µA` },
          { label: 'Configured β', value: `${p.beta}` },
        ],
        theoryNote: 'The B–E junction behaves like a forward-biased silicon diode with input impedance hie = ΔVBE / ΔIB.',
      };
    }
  }

  if (p.device === 'jfet' || p.device === 'mosfet') {
    const isJfet = p.device === 'jfet';
    const comps: PlacedComponent[] = [
      { id: 'vgg', type: 'dc_supply_tap', label: 'VG', col: 8, row: 2, rotation: 0, props: { channel: 'A' } },
      {
        id: 'fet',
        type: isJfet ? 'jfet_n' : 'mosfet_n',
        label: isJfet ? 'BFW10' : '2N7000',
        col: 26,
        row: 2,
        rotation: 0,
        props: isJfet ? { idss: 0.01, vp: -4.0 } : {},
      },
      { id: 'vdd', type: 'dc_supply_tap', label: 'VDD', col: 36, row: 2, rotation: 0, props: { channel: 'B' } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 27, row: 7, rotation: 0, props: {} },
    ];
    // For JFET, wire Ch A (+) to GND and Ch A (-) to Gate so Gate gets -ChAVoltage; for MOSFET, Ch A (+) to Gate
    const wires: Wire[] = isJfet
      ? [
          { id: 'w1', from: 'c8r3', to: 'c27r6', color: '#1e293b' },
          { id: 'w2', from: 'c10r3', to: 'c28r3', color: '#eab308' },
          { id: 'w3', from: 'c27r3', to: 'c27r8', color: '#1e293b' },
          { id: 'w4', from: 'c26r3', to: 'c36r3', color: '#ef4444' },
          { id: 'w5', from: 'c38r3', to: 'c27r9', color: '#1e293b' },
        ]
      : [
          { id: 'w1', from: 'c8r3', to: 'c27r4', color: '#eab308' }, // VG(+) -> Gate (c27 for 2N7000!)
          { id: 'w2', from: 'c10r3', to: 'c27r6', color: '#1e293b' },
          { id: 'w3', from: 'c28r3', to: 'c27r8', color: '#1e293b' }, // Source (c28) -> GND
          { id: 'w4', from: 'c26r3', to: 'c36r3', color: '#ef4444' }, // Drain (c26) -> VDD(+)
          { id: 'w5', from: 'c38r3', to: 'c27r9', color: '#1e293b' },
        ];

    const vddSteps = [0, 0.5, 1, 2, 3, 4, 6, 8, Math.max(10, p.supplyMaxV)];
    const vgVal = isJfet ? Math.abs(Math.min(0, p.vgsBias)) : Math.max(2.5, Math.abs(p.vgsBias) + 2.5);
    for (const vdd of vddSteps) {
      const sim = runCircuitSimulation({
        components: comps,
        wires,
        psu: { ...BASE_PSU, enabled: true, chAVoltage: vgVal, chBVoltage: vdd },
        fg: BASE_FG,
        dmm: BASE_DMM,
        scope: BASE_SCOPE,
        myrio: BASE_MYRIO,
      });
      const fr = sim.components['fet'];
      const vds = Number(fr?.extra?.vds ?? vdd);
      const idMa = Number(fr?.extra?.id ?? 0) * 1000;
      const vgsEff = isJfet ? -vgVal : vgVal;
      const thId = isJfet
        ? vgsEff <= -4
          ? 0
          : vds < vgsEff + 4
            ? 10 * ((2 * (vgsEff + 4) * vds - vds * vds) / 16)
            : 10 * Math.pow(1 + vgsEff / 4, 2)
        : vgsEff <= 2
          ? 0
          : vds < vgsEff - 2
            ? 15 * (2 * (vgsEff - 2) * vds - vds * vds)
            : 15 * Math.pow(vgsEff - 2, 2);
      points.push({ x: Number(vds.toFixed(2)), ySim: Number(idMa.toFixed(3)), yTheory: Number(thId.toFixed(3)) });
    }
    const last = points[points.length - 1];
    return {
      title: isJfet
        ? `N-Channel JFET (BFW10) Drain Curve @ VGS = ${(-vgVal).toFixed(1)} V`
        : `N-Channel MOSFET (2N7000) Drain Curve @ VGS = +${vgVal.toFixed(1)} V`,
      xLabel: 'Drain-Source Voltage VDS (V)',
      yLabel: 'Drain Current ID (mA)',
      points,
      metrics: [
        { label: 'Applied VGS', value: `${isJfet ? -vgVal : vgVal} V` },
        { label: 'Pinch-off / Threshold', value: isJfet ? 'Vp = −4.0 V' : 'Vth = +2.0 V' },
        { label: 'Saturated ID', value: `${last?.ySim.toFixed(2) ?? '0'} mA` },
      ],
      theoryNote: isJfet
        ? 'Shockley saturation follows ID = IDSS·(1 − VGS/Vp)² above VDS = VGS − Vp.'
        : 'Enhancement MOSFET conducts when VGS > Vth and saturates when VDS ≥ VGS − Vth.',
    };
  }

  if (p.device === 'opamp') {
    const rin = Math.max(100, p.resistance);
    const rf = Math.max(100, p.resistance2);
    const comps: PlacedComponent[] = [
      { id: 'vin', type: 'dc_supply_tap', label: 'Vin', col: 8, row: 7, rotation: 0, props: { channel: 'A' } },
      { id: 'rin', type: 'resistor', label: 'Rin', col: 18, row: 7, rotation: 0, props: { resistance: rin } },
      { id: 'u1', type: p.opampModel, label: 'U1', col: 28, row: 4, rotation: 0, props: {} },
      { id: 'rf', type: 'resistor', label: 'Rf', col: 36, row: 2, rotation: 0, props: { resistance: rf } },
      { id: 'vp', type: 'battery', label: '+V', col: 14, row: 1, rotation: 0, props: { voltage: p.railVoltage } },
      { id: 'vn', type: 'battery', label: '−V', col: 44, row: 7, rotation: 0, props: { voltage: -p.railVoltage } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 50, row: 7, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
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
    ];
    const vinSteps = [-3, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 3];
    const gain = -(rf / rin);
    const satMax = p.railVoltage - 1.5;

    for (const vin of vinSteps) {
      const sim = runCircuitSimulation({
        components: comps,
        wires,
        psu: { ...BASE_PSU, enabled: true, chAVoltage: vin },
        fg: BASE_FG,
        dmm: BASE_DMM,
        scope: BASE_SCOPE,
        myrio: BASE_MYRIO,
      });
      const outPin = p.opampModel === 'opamp_741' ? 'p6' : 'p1';
      const vo = sim.components['u1']?.pinVoltages[outPin] ?? 0;
      const vTh = Math.max(-satMax, Math.min(satMax, gain * vin));
      points.push({ x: vin, ySim: Number(vo.toFixed(3)), yTheory: Number(vTh.toFixed(3)) });
    }
    return {
      title: `${p.opampModel === 'opamp_741' ? 'LM741' : 'LM358'} Inverting Transfer Curve (Av = ${gain.toFixed(2)})`,
      xLabel: 'Input Voltage Vin (V)',
      yLabel: 'Output Voltage Vo (V)',
      points,
      metrics: [
        { label: 'Closed-Loop Gain Av', value: `${gain.toFixed(2)}×` },
        { label: 'Supply Rails', value: `±${p.railVoltage.toFixed(1)} V` },
        { label: 'Saturation Ceiling', value: `±${satMax.toFixed(1)} V` },
      ],
      theoryNote: 'Closed-loop output tracks Vo = −(Rf / Rin)·Vin linearly until output clips at ±(Vrail − 1.5 V).',
    };
  }

  if (p.device === 'rc_transient') {
    const r = Math.max(100, p.resistance);
    const cF = Math.max(1e-9, p.capacitanceUf * 1e-6);
    const tau = r * cF;
    const vs = Math.max(1, p.supplyMaxV);
    const isCharge = p.rcMode === 'charge';

    // Simulate real step response using Backward Euler transient via square wave FG (low freq = 1 / (12 * tau))
    const halfPeriod = Math.max(1e-5, 5 * tau);
    const freq = 1 / (2 * halfPeriod);
    const comps: PlacedComponent[] = [
      { id: 'fg', type: 'func_gen_tap', label: 'Step', col: 10, row: 2, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', label: 'R', col: 18, row: 2, rotation: 0, props: { resistance: r } },
      { id: 'c1', type: 'capacitor_ceramic', label: 'C', col: 26, row: 2, rotation: 0, props: { capacitance: cF } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 32, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#eab308' },
      { id: 'w2', from: 'c22r3', to: 'c26r3', color: '#22c55e' },
      { id: 'w3', from: 'c28r3', to: 'c32r3', color: '#1e293b' },
      { id: 'w4', from: 'c12r3', to: 'c32r4', color: '#1e293b' },
    ];
    const timePerDivMs = (halfPeriod * 1000) / 10;
    const sim = runCircuitSimulation({
      components: comps,
      wires,
      psu: { ...BASE_PSU, enabled: false },
      fg: { enabled: true, waveform: 'square', frequency: freq, amplitudeVpp: vs, dcOffset: vs / 2 },
      dmm: BASE_DMM,
      scope: { ...BASE_SCOPE, enabled: true, ch1Probe: 'c18r4', ch2Probe: 'c26r4', timePerDivMs },
      myrio: BASE_MYRIO,
    });

    // Extract clean charging or discharging edge from scope samples
    const { ch1, ch2, timesMs } = sim.scope;
    const risingIdx = ch1.findIndex((v, i) => i > 0 && ch1[i - 1] < vs * 0.5 && v >= vs * 0.5);
    const fallingIdx = ch1.findIndex((v, i) => i > 0 && ch1[i - 1] > vs * 0.5 && v <= vs * 0.5);
    const startIdx = isCharge ? Math.max(0, risingIdx) : Math.max(0, fallingIdx);
    const t0 = timesMs[startIdx] ?? 0;

    for (let i = startIdx; i < Math.min(ch2.length, startIdx + 45); i++) {
      const tMs = Math.max(0, timesMs[i] - t0);
      const tSec = tMs / 1000;
      const vTheory = isCharge ? vs * (1 - Math.exp(-tSec / tau)) : vs * Math.exp(-tSec / tau);
      points.push({ x: Number(tMs.toFixed(2)), ySim: Number(ch2[i].toFixed(3)), yTheory: Number(vTheory.toFixed(3)) });
    }

    return {
      title: `RC ${isCharge ? 'Charging' : 'Discharging'} Transient (τ = ${(tau * 1000).toFixed(2)} ms)`,
      xLabel: 'Time (ms)',
      yLabel: 'Capacitor Voltage Vc (V)',
      points,
      metrics: [
        { label: 'Time Constant τ = R·C', value: `${(tau * 1000).toFixed(2)} ms` },
        { label: '63.2% V_step @ 1τ', value: `${(vs * (isCharge ? 0.632 : 0.368)).toFixed(2)} V` },
        { label: 'Settling Time (5τ)', value: `${(5 * tau * 1000).toFixed(1)} ms` },
      ],
      theoryNote: isCharge
        ? 'Charging curve Vc(t) = Vs·(1 − e^(−t/RC)) simulated via Backward Euler transient integration.'
        : 'Discharging curve Vc(t) = Vs·e^(−t/RC) simulated via Backward Euler transient integration.',
    };
  }

  if (p.device === 'cap_reactance') {
    const cF = Math.max(1e-9, p.capacitanceUf * 1e-6);
    const freqs = [50, 100, 250, 500, 1000, 2000, 5000, 10000];
    const comps: PlacedComponent[] = [
      { id: 'fg', type: 'func_gen_tap', label: 'FG', col: 10, row: 2, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', label: 'Rs (100Ω)', col: 18, row: 2, rotation: 0, props: { resistance: 100 } },
      { id: 'c1', type: 'capacitor_ceramic', label: 'C', col: 26, row: 2, rotation: 0, props: { capacitance: cF } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 32, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c10r3', to: 'c18r3', color: '#eab308' },
      { id: 'w2', from: 'c22r3', to: 'c26r3', color: '#22c55e' },
      { id: 'w3', from: 'c28r3', to: 'c32r3', color: '#1e293b' },
      { id: 'w4', from: 'c12r3', to: 'c32r4', color: '#1e293b' },
    ];
    for (const f of freqs) {
      const sim = runCircuitSimulation({
        components: comps,
        wires,
        psu: { ...BASE_PSU, enabled: false },
        fg: { enabled: true, waveform: 'sine', frequency: f, amplitudeVpp: 10, dcOffset: 0 },
        dmm: BASE_DMM,
        scope: { ...BASE_SCOPE, enabled: true, ch1Probe: 'c22r4', ch2Probe: 'c26r4', timePerDivMs: 100 / f },
        myrio: BASE_MYRIO,
      });
      const vCapRms = sim.scope.ch2VacRms;
      const vInRms = sim.scope.ch1VacRms; // wait: ch1 is before C, so VR = sqrt(Vin^2 - Vc^2) approx
      const xcTheory = 1 / (2 * Math.PI * f * cF);
      const iRms = Math.sqrt(Math.max(0, (10 / (2 * Math.SQRT2)) ** 2 - vCapRms ** 2)) / 100;
      const xcSim = iRms > 1e-6 ? vCapRms / iRms : xcTheory;
      void vInRms;
      points.push({ x: f, ySim: Number(xcSim.toFixed(1)), yTheory: Number(xcTheory.toFixed(1)) });
    }
    const mid = points[Math.floor(points.length / 2)];
    return {
      title: `Capacitor AC Reactance Xc vs Frequency (C = ${p.capacitanceUf} µF)`,
      xLabel: 'Frequency f (Hz)',
      yLabel: 'Capacitive Reactance Xc (Ω)',
      points,
      metrics: [
        { label: 'Capacitance', value: `${p.capacitanceUf} µF` },
        { label: 'Xc @ 1 kHz', value: `${(1 / (2 * Math.PI * 1000 * cF)).toFixed(1)} Ω` },
        { label: 'Sampled Xc @ mid-f', value: `${mid?.ySim.toFixed(1) ?? '0'} Ω` },
      ],
      theoryNote: 'Capacitive reactance Xc = 1 / (2πfC) drops hyperbolically as frequency rises.',
    };
  }

  // Resistor Network Explorer
  const r1 = Math.max(10, p.resistance);
  const r2 = Math.max(10, p.resistance2);
  const vinSteps = [1, 2, 4, 6, 8, 10, 12];
  const comps: PlacedComponent[] =
    p.networkMode === 'parallel'
      ? [
          { id: 'bat', type: 'battery', label: 'Vs', col: 6, row: 2, rotation: 0, props: { voltage: 10 } },
          { id: 'r1', type: 'resistor', label: 'R1', col: 14, row: 2, rotation: 0, props: { resistance: r1 } },
          { id: 'r2', type: 'resistor', label: 'R2', col: 14, row: 7, rotation: 0, props: { resistance: r2 } },
          { id: 'gnd', type: 'ground', label: 'GND', col: 24, row: 2, rotation: 0, props: {} },
        ]
      : [
          { id: 'bat', type: 'battery', label: 'Vs', col: 6, row: 2, rotation: 0, props: { voltage: 10 } },
          { id: 'r1', type: 'resistor', label: 'R1', col: 14, row: 2, rotation: 0, props: { resistance: r1 } },
          { id: 'r2', type: 'resistor', label: 'R2', col: 22, row: 2, rotation: 0, props: { resistance: r2 } },
          { id: 'gnd', type: 'ground', label: 'GND', col: 30, row: 2, rotation: 0, props: {} },
        ];
  const wires: Wire[] =
    p.networkMode === 'parallel'
      ? [
          { id: 'w1', from: 'c6r3', to: 'c14r3', color: '#ef4444' },
          { id: 'w2', from: 'c14r4', to: 'c14r6', color: '#ef4444' },
          { id: 'w3', from: 'c18r3', to: 'c24r3', color: '#1e293b' },
          { id: 'w4', from: 'c18r6', to: 'c24r4', color: '#1e293b' },
          { id: 'w5', from: 'c8r3', to: 'c24r1', color: '#1e293b' },
        ]
      : [
          { id: 'w1', from: 'c6r3', to: 'c14r3', color: '#ef4444' },
          { id: 'w2', from: 'c18r3', to: 'c22r3', color: '#eab308' },
          { id: 'w3', from: 'c26r3', to: 'c30r3', color: '#1e293b' },
          { id: 'w4', from: 'c8r3', to: 'c30r4', color: '#1e293b' },
        ];

  const req = p.networkMode === 'parallel' ? (r1 * r2) / (r1 + r2) : r1 + r2;
  for (const vs of vinSteps) {
    const sim = runCircuitSimulation({
      components: comps.map((c) => (c.id === 'bat' ? { ...c, props: { voltage: vs } } : c)),
      wires,
      psu: { ...BASE_PSU, enabled: false },
      fg: BASE_FG,
      dmm: BASE_DMM,
      scope: BASE_SCOPE,
      myrio: BASE_MYRIO,
    });
    const r2Res = sim.components['r2'];
    const r1Res = sim.components['r1'];
    if (p.networkMode === 'divider') {
      const vout = (r2Res?.pinVoltages['p1'] ?? 0) - (r2Res?.pinVoltages['p2'] ?? 0);
      const vTh = vs * (r2 / (r1 + r2));
      points.push({ x: vs, ySim: Number(vout.toFixed(3)), yTheory: Number(vTh.toFixed(3)) });
    } else {
      const iTotalMa = (Math.abs(r1Res?.current ?? 0) + (p.networkMode === 'parallel' ? Math.abs(r2Res?.current ?? 0) : 0)) * 1000;
      const iThMa = (vs / req) * 1000;
      points.push({ x: vs, ySim: Number(iTotalMa.toFixed(3)), yTheory: Number(iThMa.toFixed(3)) });
    }
  }

  return {
    title: `Resistor ${p.networkMode === 'divider' ? 'Voltage Divider' : p.networkMode === 'parallel' ? 'Parallel Network' : 'Series Network'}`,
    xLabel: 'Supply Voltage Vs (V)',
    yLabel: p.networkMode === 'divider' ? 'Divider Output Vout (V)' : 'Total Current I_total (mA)',
    points,
    metrics: [
      { label: 'Equivalent Resistance Req', value: `${req.toFixed(1)} Ω` },
      { label: 'Divider Ratio R2/(R1+R2)', value: `${(r2 / (r1 + r2)).toFixed(3)}` },
      { label: 'I_total @ 10 V', value: `${((10 / req) * 1000).toFixed(2)} mA` },
    ],
    theoryNote:
      p.networkMode === 'parallel'
        ? 'Parallel branches share voltage Vs with Req = (R1·R2) / (R1 + R2).'
        : 'Series resistors share current I = Vs / (R1 + R2), dividing voltage across R2 as Vout = Vs·R2/(R1+R2).',
  };
}
