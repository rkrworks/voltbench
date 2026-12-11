import { COMPONENT_LIBRARY } from '../data/components';
import { formatCurrent, formatFrequency, formatResistance, formatVoltage } from './colorCode';
import { runCircuitSimulation } from './solver';
import {
  DmmState,
  FunctionGeneratorState,
  MyRioState,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  SimulationResult,
  Wire,
} from './types';

export type GraphPlotMode =
  | 'vi_sweep'
  | 'vt_scope'
  | 'it_transient'
  | 'vin_vout'
  | 'freq_response';

export interface GraphPoint {
  x: number;
  y: number;
}

export interface GraphSeries {
  id: string;
  label: string;
  color: string;
  unit: string;
  points: GraphPoint[];
  dashed?: boolean;
}

export interface LinearRegressionResult {
  slope: number;
  intercept: number;
  r2: number;
}

export interface ExtractedParameters {
  label: string;
  value: string;
}

export interface GraphStudioDataset {
  title: string;
  xLabel: string;
  yLabel: string;
  series: GraphSeries[];
  regression?: LinearRegressionResult;
  extracted: ExtractedParameters[];
}

export function computeLinearRegression(points: GraphPoint[]): LinearRegressionResult | undefined {
  if (points.length < 2) return undefined;
  const n = points.length;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sxx += p.x * p.x;
    sxy += p.x * p.y;
  }
  const denom = n * sxx - sx * sx;
  if (Math.abs(denom) < 1e-12) return undefined;
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;

  const meanY = sy / n;
  let ssTot = 0;
  let ssRes = 0;
  for (const p of points) {
    const pred = slope * p.x + intercept;
    ssTot += Math.pow(p.y - meanY, 2);
    ssRes += Math.pow(p.y - pred, 2);
  }
  const r2 = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 1;
  return { slope, intercept, r2 };
}

/**
 * Generates real simulation-backed datasets for the Graphing Studio & Advanced Graph Analyzer.
 */
export function buildGraphStudioDataset(params: {
  mode: GraphPlotMode;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  myrio: MyRioState;
  liveSim: SimulationResult;
  sweepStartV?: number;
  sweepEndV?: number;
  sweepSteps?: number;
  includeTheoryOverlay?: boolean;
}): GraphStudioDataset {
  const {
    mode,
    components,
    wires,
    psu,
    fg,
    dmm,
    scope,
    myrio,
    liveSim,
    sweepStartV = 0,
    sweepEndV = 10,
    sweepSteps = 18,
    includeTheoryOverlay = true,
  } = params;

  const targetActive =
    components.find(
      (c) =>
        c.type === 'diode_si' ||
        c.type === 'diode_zener' ||
        c.type === 'led' ||
        c.type === 'bjt_npn' ||
        c.type === 'bjt_pnp' ||
        c.type === 'jfet_n' ||
        c.type === 'mosfet_n'
    ) ?? components.find((c) => c.type === 'resistor' || c.type === 'variable_resistor');

  // 1. Time-domain oscilloscope V-t
  if (mode === 'vt_scope') {
    const sc = liveSim.scope;
    const ch1Pts: GraphPoint[] = sc.timesMs.map((t, i) => ({ x: t, y: sc.ch1[i] ?? 0 }));
    const ch2Pts: GraphPoint[] = sc.timesMs.map((t, i) => ({ x: t, y: sc.ch2[i] ?? 0 }));
    const series: GraphSeries[] = [];
    if (ch1Pts.length > 0) {
      series.push({ id: 'ch1', label: 'CH1 (V)', color: '#0f766e', unit: 'V', points: ch1Pts });
    }
    if (ch2Pts.length > 0) {
      series.push({ id: 'ch2', label: 'CH2 (V)', color: '#d97706', unit: 'V', points: ch2Pts });
    }
    const r = Math.abs(sc.ch2Vdc) > 0.05 ? sc.ch2VacRms / Math.abs(sc.ch2Vdc) : 0;
    const extracted: ExtractedParameters[] = [
      { label: 'CH1 Vpp / Vrms', value: `${sc.ch1Vpp.toFixed(2)} V / ${sc.ch1VacRms.toFixed(2)} V` },
      { label: 'CH2 Vpp / Vdc', value: `${sc.ch2Vpp.toFixed(2)} V / ${sc.ch2Vdc.toFixed(2)} V` },
      { label: 'Frequency', value: formatFrequency(sc.frequencyHz) },
      { label: 'Phase Shift / Ripple', value: `${sc.phaseShiftDeg.toFixed(1)}° / r=${r.toFixed(4)}` },
    ];
    return {
      title: 'Time-Domain Voltage Traces (CH1 & CH2)',
      xLabel: 'Time (ms)',
      yLabel: 'Voltage (V)',
      series,
      extracted,
    };
  }

  // 2. Current vs Time transient
  if (mode === 'it_transient') {
    const sc = liveSim.scope;
    const rEff =
      targetActive && (targetActive.type === 'resistor' || targetActive.type === 'variable_resistor')
        ? targetActive.props.resistance ?? 1000
        : 1000;
    const iPts: GraphPoint[] = sc.timesMs.map((t, idx) => ({
      x: t,
      y: (((sc.ch1[idx] ?? 0) - (sc.ch2[idx] ?? 0)) / Math.max(1, rEff)) * 1000,
    }));
    const cap = components.find((c) => c.type === 'capacitor_ceramic' || c.type === 'capacitor_electrolytic');
    const res = components.find((c) => c.type === 'resistor' || c.type === 'variable_resistor');
    const tau = cap && res ? (cap.props.capacitance ?? 0) * (res.props.resistance ?? 1000) : 0;

    return {
      title: 'Branch Current Waveform I(t)',
      xLabel: 'Time (ms)',
      yLabel: 'Current (mA)',
      series: [{ id: 'it', label: 'I_branch (mA)', color: '#2563eb', unit: 'mA', points: iPts }],
      extracted: [
        { label: 'Peak Branch I', value: formatCurrent(Math.max(0, ...iPts.map((p) => Math.abs(p.y))) / 1000) },
        ...(tau > 0 ? [{ label: 'RC Time Constant τ', value: `${(tau * 1000).toFixed(3)} ms` }] : []),
        ...(tau > 0 ? [{ label: 'Cutoff fc = 1/(2πRC)', value: formatFrequency(1 / (2 * Math.PI * tau)) }] : []),
      ],
    };
  }

  // 3. Frequency Response (AC Magnitude dB across log frequency steps via real MNA transient)
  if (mode === 'freq_response') {
    const freqs = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    const pts: GraphPoint[] = [];
    const theoryPts: GraphPoint[] = [];
    const cap = components.find((c) => c.type === 'capacitor_ceramic' || c.type === 'capacitor_electrolytic');
    const res = components.find((c) => c.type === 'resistor' || c.type === 'variable_resistor');
    const fcTheory =
      cap && res
        ? 1 / (2 * Math.PI * Math.max(1, res.props.resistance ?? 1000) * Math.max(1e-12, cap.props.capacitance ?? 1e-7))
        : 1591;

    for (const f of freqs) {
      const simF = runCircuitSimulation({
        components,
        wires,
        psu,
        fg: { ...fg, enabled: true, frequency: f },
        dmm,
        scope: { ...scope, enabled: true, timePerDivMs: Math.max(0.05, 500 / f) },
        myrio,
      });
      const vin = Math.max(0.01, simF.scope.ch1Vpp);
      const vout = Math.max(1e-4, simF.scope.ch2Vpp);
      const gainDb = 20 * Math.log10(vout / vin);
      pts.push({ x: Number(Math.log10(f).toFixed(2)), y: Number(gainDb.toFixed(2)) });
      const theoryDb = 20 * Math.log10(1 / Math.sqrt(1 + Math.pow(f / fcTheory, 2)));
      theoryPts.push({ x: Number(Math.log10(f).toFixed(2)), y: Number(theoryDb.toFixed(2)) });
    }

    const series: GraphSeries[] = [
      { id: 'mag-db', label: 'Simulated Gain (dB)', color: '#0f766e', unit: 'dB', points: pts },
    ];
    if (includeTheoryOverlay) {
      series.push({
        id: 'mag-theory',
        label: '1st-Order LP Theory (dB)',
        color: '#94a3b8',
        unit: 'dB',
        points: theoryPts,
        dashed: true,
      });
    }

    return {
      title: 'Frequency Response (Bode Magnitude)',
      xLabel: 'log10(Frequency Hz)  [1.7 ≈ 50 Hz, 3.0 = 1 kHz, 4.7 ≈ 50 kHz]',
      yLabel: 'Magnitude (dB)',
      series,
      extracted: [
        { label: 'Theoretical −3 dB Cutoff fc', value: formatFrequency(fcTheory) },
        { label: 'Peak Passband Gain', value: `${Math.max(...pts.map((p) => p.y)).toFixed(2)} dB` },
      ],
    };
  }

  // 4. Sweeps (`vi_sweep` or `vin_vout`)
  const nSteps = Math.max(4, Math.min(40, sweepSteps));
  const simPts: GraphPoint[] = [];
  const theoryPts: GraphPoint[] = [];
  const opamp = components.find((c) => c.type === 'opamp_741' || c.type === 'opamp_358');

  for (let i = 0; i <= nSteps; i++) {
    const vIn = sweepStartV + ((sweepEndV - sweepStartV) * i) / nSteps;
    const simStep = runCircuitSimulation({
      components,
      wires,
      psu: { ...psu, enabled: true, chAVoltage: Math.max(0, vIn) },
      fg,
      dmm,
      scope,
      myrio,
    });

    if (mode === 'vin_vout' && opamp) {
      const vo = simStep.components[opamp.id]?.pinVoltages[opamp.type === 'opamp_741' ? 'p6' : 'p1'] ?? 0;
      simPts.push({ x: Number(vIn.toFixed(3)), y: Number(vo.toFixed(3)) });
      continue;
    }

    if (targetActive && (targetActive.type === 'diode_si' || targetActive.type === 'diode_zener' || targetActive.type === 'led')) {
      const cSim = simStep.components[targetActive.id];
      const vd =
        targetActive.type === 'diode_zener' && (cSim?.pinVoltages['cathode'] ?? 0) > (cSim?.pinVoltages['anode'] ?? 0)
          ? (cSim?.pinVoltages['cathode'] ?? 0) - (cSim?.pinVoltages['anode'] ?? 0)
          : (cSim?.pinVoltages['anode'] ?? 0) - (cSim?.pinVoltages['cathode'] ?? 0);
      const idMa = Math.abs(cSim?.current ?? 0) * 1000;
      simPts.push({ x: Number(vd.toFixed(3)), y: Number(idMa.toFixed(3)) });
    } else if (targetActive) {
      const cSim = simStep.components[targetActive.id];
      const vals = cSim ? Object.values(cSim.pinVoltages) : [vIn, 0];
      const vDrop = vals.length >= 2 ? Math.abs(vals[0] - vals[1]) : vIn;
      const iMa = Math.abs(cSim?.current ?? 0) * 1000;
      simPts.push({ x: Number(vDrop.toFixed(3)), y: Number(iMa.toFixed(3)) });
      if (targetActive.type === 'resistor' && includeTheoryOverlay) {
        const rVal = targetActive.props.resistance ?? 1000;
        theoryPts.push({ x: Number(vDrop.toFixed(3)), y: Number(((vDrop / rVal) * 1000).toFixed(3)) });
      }
    } else {
      simPts.push({ x: Number(vIn.toFixed(2)), y: Number((simStep.psuACurrent * 1000).toFixed(3)) });
    }
  }

  const regression = computeLinearRegression(simPts);
  const extracted: ExtractedParameters[] = [];

  if (mode === 'vin_vout' && opamp) {
    if (regression) {
      extracted.push({ label: 'Measured Voltage Gain Av', value: `${regression.slope.toFixed(2)} V/V` });
    }
    const maxV = Math.max(...simPts.map((p) => p.y));
    const minV = Math.min(...simPts.map((p) => p.y));
    extracted.push({ label: 'Output Swing Range', value: `${minV.toFixed(2)} V to ${maxV.toFixed(2)} V` });
  } else if (targetActive?.type === 'diode_si' || targetActive?.type === 'led') {
    const kneePt = simPts.find((p) => p.y >= 1.0);
    if (kneePt) extracted.push({ label: 'Extracted Knee Voltage Vk', value: formatVoltage(kneePt.x) });
    if (regression && Math.abs(regression.slope) > 1e-4) {
      extracted.push({ label: 'Avg Conductance / R', value: formatResistance(1000 / Math.abs(regression.slope)) });
    }
  } else if (targetActive?.type === 'diode_zener') {
    const brkPt = simPts.find((p) => p.y >= 2.0);
    if (brkPt) extracted.push({ label: 'Breakdown Voltage Vz', value: formatVoltage(brkPt.x) });
  } else if (targetActive?.type === 'bjt_npn' || targetActive?.type === 'bjt_pnp') {
    const cSim = liveSim.components[targetActive.id];
    const ic = Math.abs(Number(cSim?.extra?.ic ?? cSim?.current ?? 0));
    const ib = Math.abs(Number(cSim?.extra?.ib ?? 0));
    if (ib > 1e-7) {
      extracted.push({ label: 'Effective DC Beta (IC/IB)', value: (ic / ib).toFixed(1) });
    }
  } else if (regression) {
    extracted.push({ label: 'Linear Fit Slope', value: `${regression.slope.toFixed(3)} mA/V` });
    extracted.push({ label: 'R² Linearity', value: regression.r2.toFixed(4) });
  }

  const series: GraphSeries[] = [
    {
      id: 'primary-sweep',
      label: mode === 'vin_vout' ? 'Vout vs Vin (Simulated)' : `${targetActive ? COMPONENT_LIBRARY[targetActive.type].shortName : 'PSU'} V–I (Simulated)`,
      color: '#0f766e',
      unit: mode === 'vin_vout' ? 'V' : 'mA',
      points: simPts,
    },
  ];
  if (theoryPts.length >= 2) {
    series.push({
      id: 'theory-overlay',
      label: 'Ohm’s Law Theory (V/R)',
      color: '#94a3b8',
      unit: 'mA',
      points: theoryPts,
      dashed: true,
    });
  }

  return {
    title: mode === 'vin_vout' ? 'Transfer Characteristic (Vout vs Vin)' : 'Characteristic Curve (I vs V)',
    xLabel: mode === 'vin_vout' ? 'Input Voltage Vin (V)' : 'Voltage (V)',
    yLabel: mode === 'vin_vout' ? 'Output Voltage Vout (V)' : 'Current (mA)',
    series,
    regression,
    extracted,
  };
}
