import { COMPONENT_LIBRARY } from '../data/components';
import { formatCapacitance, formatCurrent, formatInductance, formatResistance, formatVoltage } from './colorCode';
import {
  DmmState,
  ExperimentRecord,
  FunctionGeneratorState,
  ObservationRow,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  SimulationResult,
  Wire,
} from './types';
import { VerificationReport } from './verifier';

export interface NotebookSession {
  id: string;
  title: string;
  experimentId: string;
  createdAt: string;
  updatedAt: string;
  studentName: string;
  rollNumber: string;
  personalNotes: string;
  customResult: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  observations: ObservationRow[];
  verification: VerificationReport | null;
  simulatedSummary: {
    dmmDisplay: string;
    psuA: string;
    psuB: string;
    scopeCh1Vpp: string;
    scopeCh2Vpp: string;
    scopeCh2Vdc: string;
    scopePhaseDeg: string;
    converged: boolean;
  };
}

export interface CalculatedSummaryItem {
  label: string;
  formula: string;
  value: string;
  note?: string;
}

/**
 * Computes experiment-specific derived calculations strictly from live simulated observations.
 */
export function computeNotebookCalculations(
  exp: ExperimentRecord,
  rows: ObservationRow[],
  sim: SimulationResult
): CalculatedSummaryItem[] {
  const items: CalculatedSummaryItem[] = [];

  if (exp.id === 'exp-3' && rows.length >= 2) {
    const valid = rows.filter((r) => Number.isFinite(Number(r.values.vd)) && Number.isFinite(Number(r.values.id_ma)));
    if (valid.length >= 2) {
      const last = valid[valid.length - 1].values;
      const prev = valid[valid.length - 2].values;
      const dv = Number(last.vd) - Number(prev.vd);
      const di = (Number(last.id_ma) - Number(prev.id_ma)) / 1000;
      if (Math.abs(di) > 1e-6) {
        items.push({
          label: 'Dynamic Resistance (r_d)',
          formula: 'ΔV / ΔI',
          value: `${Math.abs(dv / di).toFixed(2)} Ω [Simulated]`,
        });
      }
      if (Number(last.id_ma) > 0.01) {
        items.push({
          label: 'Static Resistance (R_dc)',
          formula: 'V / I',
          value: `${(Number(last.vd) / (Number(last.id_ma) / 1000)).toFixed(2)} Ω [Simulated]`,
        });
      }
      const kneeRow = valid.find((r) => Number(r.values.id_ma) >= 0.5);
      if (kneeRow) {
        items.push({
          label: 'Observed Knee / Breakdown Voltage',
          formula: 'V at I ≥ 0.5 mA',
          value: `${Number(kneeRow.values.vd).toFixed(3)} V [Simulated]`,
        });
      }
    }
  } else if (exp.id === 'exp-4' && rows.length >= 1) {
    const errs = rows.map((r) => Number(r.values.err)).filter(Number.isFinite);
    if (errs.length > 0) {
      const avgErr = errs.reduce((a, b) => a + b, 0) / errs.length;
      items.push({
        label: 'Mean Phase Error',
        formula: '|φ_sim − φ_th| / φ_th × 100%',
        value: `${avgErr.toFixed(2)} % [Simulated]`,
      });
    }
  } else if ((exp.id === 'exp-5' || exp.id === 'exp-6') && rows.length >= 1) {
    const ripples = rows.map((r) => Number(r.values.ripple)).filter(Number.isFinite);
    if (ripples.length > 0) {
      const minR = Math.min(...ripples);
      const maxR = Math.max(...ripples);
      items.push({
        label: 'Ripple Factor Range (r)',
        formula: 'Vac(rms) / Vdc',
        value: `${minR.toFixed(4)} – ${maxR.toFixed(4)} [Simulated]`,
      });
    }
  } else if (exp.id === 'exp-7' && rows.length >= 2) {
    const first = rows[0].values;
    const last = rows[rows.length - 1].values;
    const dVs = Number(last.vs) - Number(first.vs);
    const dVl = Number(last.vl) - Number(first.vl);
    if (Math.abs(dVs) > 0.1) {
      items.push({
        label: 'Line Regulation',
        formula: '(ΔVL / ΔVs) × 100%',
        value: `${Math.abs((dVl / dVs) * 100).toFixed(2)} % [Simulated]`,
      });
    }
    const maxVl = Math.max(...rows.map((r) => Number(r.values.vl)).filter(Number.isFinite));
    items.push({
      label: 'Peak Regulated Output (VL)',
      formula: 'max(VL)',
      value: `${maxVl.toFixed(3)} V [Simulated]`,
    });
  } else if (exp.id === 'exp-8' && rows.length >= 2) {
    const valid = rows.filter((r) => Number(r.values.vce) >= 1.0 && Number(r.values.ib_ua) > 1);
    if (valid.length >= 2) {
      const a = valid[0].values;
      const b = valid[valid.length - 1].values;
      const dIc = (Number(b.ic_ma) - Number(a.ic_ma)) / 1000;
      const dVce = Number(b.vce) - Number(a.vce);
      if (Math.abs(dVce) > 0.1) {
        items.push({
          label: 'Output Admittance (h_oe)',
          formula: 'ΔIC / ΔVCE',
          value: `${((dIc / dVce) * 1e6).toFixed(2)} µS [Simulated]`,
        });
      }
      const icA = Number(b.ic_ma) / 1000;
      const ibA = Number(b.ib_ua) / 1e6;
      if (ibA > 1e-7) {
        items.push({
          label: 'DC Current Gain (β_DC)',
          formula: 'IC / IB',
          value: `${(icA / ibA).toFixed(1)} [Simulated]`,
        });
      }
    }
  } else if (exp.id === 'exp-9' && rows.length >= 2) {
    const active = rows.filter((r) => Number(r.values.vds) >= 2);
    if (active.length >= 2) {
      const a = active[0].values;
      const b = active[active.length - 1].values;
      const dId = (Number(b.id_ma) - Number(a.id_ma)) / 1000;
      const dVds = Number(b.vds) - Number(a.vds);
      if (Math.abs(dId) > 1e-7) {
        items.push({
          label: 'Drain Resistance (r_d)',
          formula: 'ΔVDS / ΔID',
          value: `${(Math.abs(dVds / dId) / 1000).toFixed(2)} kΩ [Simulated]`,
        });
      }
    }
  } else if (exp.id === 'exp-10' && rows.length >= 1) {
    const last = rows[rows.length - 1].values;
    if (Math.abs(Number(last.vin)) > 0.01) {
      items.push({
        label: 'Closed-Loop Gain (Av)',
        formula: 'Vo / Vin',
        value: `${(Number(last.vout_prac) / Number(last.vin)).toFixed(2)} [Simulated]`,
      });
    }
  }

  if (items.length === 0) {
    items.push({
      label: 'Live DMM Reading',
      formula: 'Direct Probe Measurement',
      value: `${sim.dmm.display} [Simulated]`,
      note: rows.length < 2 ? 'Record 2+ observations (or run Auto-Sweep) for multi-point derived metrics.' : undefined,
    });
  }

  return items;
}

export function formatComponentSummaryValue(c: PlacedComponent): string {
  if (c.type === 'potentiometer') {
    const r = c.props.resistance ?? 10000;
    const w = c.props.wiper ?? 0.5;
    return `${formatResistance(r)} @ ${Math.round(w * 100)}%`;
  }
  if (c.type === 'resistor' || c.type === 'variable_resistor') {
    return formatResistance(c.props.resistance ?? 1000);
  }
  if (c.type === 'capacitor_ceramic' || c.type === 'capacitor_electrolytic') {
    return formatCapacitance(c.props.capacitance ?? 1e-6);
  }
  if (c.type === 'inductor') {
    return formatInductance(c.props.inductance ?? 10e-3);
  }
  if (c.type === 'diode_zener') return `Vz = ${(c.props.vz ?? 4.7).toFixed(1)} V`;
  if (c.type === 'bjt_npn' || c.type === 'bjt_pnp') return `β = ${c.props.beta ?? 110}`;
  if (c.type === 'battery') return `${c.props.voltage ?? 9} V`;
  if (c.type === 'ldr') return `${c.props.illumination ?? 50}% light`;
  if (c.type === 'lm35' || c.type === 'thermistor_ntc') return `${c.props.temperature ?? 28} °C`;
  return c.props.partNumber ?? COMPONENT_LIBRARY[c.type]?.shortName ?? c.type;
}

export function createNotebookSnapshot(params: {
  title?: string;
  studentName?: string;
  rollNumber?: string;
  personalNotes?: string;
  customResult?: string;
  exp: ExperimentRecord;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  observations: ObservationRow[];
  verification: VerificationReport | null;
  simulation: SimulationResult;
}): NotebookSession {
  const now = new Date().toISOString();
  const { exp, components, wires, psu, fg, dmm, scope, observations, verification, simulation } = params;
  return {
    id: `nb-${Math.random().toString(36).slice(2, 9)}`,
    title: params.title?.trim() || `Exp ${exp.number} — ${new Date().toLocaleDateString()}`,
    experimentId: exp.id,
    createdAt: now,
    updatedAt: now,
    studentName: params.studentName ?? '',
    rollNumber: params.rollNumber ?? '',
    personalNotes: params.personalNotes ?? '',
    customResult: params.customResult ?? exp.resultTemplate,
    components: JSON.parse(JSON.stringify(components)),
    wires: JSON.parse(JSON.stringify(wires)),
    psu: { ...psu },
    fg: { ...fg },
    dmm: { ...dmm },
    scope: { ...scope },
    observations: JSON.parse(JSON.stringify(observations)),
    verification: verification ? JSON.parse(JSON.stringify(verification)) : null,
    simulatedSummary: {
      dmmDisplay: simulation.dmm.display,
      psuA: `${psu.enabled ? psu.chAVoltage.toFixed(2) : '0.00'} V (${formatCurrent(simulation.psuACurrent)})`,
      psuB: `${psu.enabled ? psu.chBVoltage.toFixed(2) : '0.00'} V (${formatCurrent(simulation.psuBCurrent)})`,
      scopeCh1Vpp: `${simulation.scope.ch1Vpp.toFixed(2)} Vpp`,
      scopeCh2Vpp: `${simulation.scope.ch2Vpp.toFixed(2)} Vpp`,
      scopeCh2Vdc: `${simulation.scope.ch2Vdc.toFixed(2)} V`,
      scopePhaseDeg: `${simulation.scope.phaseShiftDeg.toFixed(1)}°`,
      converged: simulation.converged,
    },
  };
}
