import { COMPONENT_LIBRARY } from '../data/components';
import { formatComponentSummaryValue } from './notebook';
import {
  ComponentType,
  DmmState,
  FunctionGeneratorState,
  MyRioState,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  SimulationResult,
  Wire,
} from './types';

export interface CircuitVersion {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
  experimentId: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  myrio: MyRioState;
  simulation: SimulationResult;
}

export interface ComponentDiffItem {
  key: string;
  label: string;
  type: ComponentType;
  status: 'added' | 'removed' | 'modified' | 'unchanged';
  details: string[];
  currentA?: number;
  currentB?: number;
  powerA?: number;
  powerB?: number;
}

export interface CircuitDiffReport {
  componentDiffs: ComponentDiffItem[];
  wiresAdded: number;
  wiresRemoved: number;
  psuChanges: string[];
  fgChanges: string[];
  dmmDelta: { a: string; b: string };
  scopeDelta: {
    ch1VppA: number;
    ch1VppB: number;
    ch2VppA: number;
    ch2VppB: number;
    ch2VdcA: number;
    ch2VdcB: number;
    ch2VacA: number;
    ch2VacB: number;
    phaseA: number;
    phaseB: number;
  };
}

export function diffCircuitVersions(a: CircuitVersion, b: CircuitVersion): CircuitDiffReport {
  const mapA = new Map(a.components.map((c) => [c.id, c]));
  const mapB = new Map(b.components.map((c) => [c.id, c]));
  const allIds = Array.from(new Set([...mapA.keys(), ...mapB.keys()]));

  const componentDiffs: ComponentDiffItem[] = [];
  for (const id of allIds) {
    const ca = mapA.get(id);
    const cb = mapB.get(id);
    const simA = a.simulation.components[id];
    const simB = b.simulation.components[id];

    if (ca && !cb) {
      componentDiffs.push({
        key: id,
        label: ca.label,
        type: ca.type,
        status: 'removed',
        details: [`Removed (${formatComponentSummaryValue(ca)})`],
        currentA: simA?.current,
        powerA: simA?.power,
      });
    } else if (!ca && cb) {
      componentDiffs.push({
        key: id,
        label: cb.label,
        type: cb.type,
        status: 'added',
        details: [`Added (${formatComponentSummaryValue(cb)})`],
        currentB: simB?.current,
        powerB: simB?.power,
      });
    } else if (ca && cb) {
      const details: string[] = [];
      const valA = formatComponentSummaryValue(ca);
      const valB = formatComponentSummaryValue(cb);
      if (valA !== valB) details.push(`Value: ${valA} → ${valB}`);
      if (ca.col !== cb.col || ca.row !== cb.row) {
        details.push(`Position: (${ca.col},${ca.row}) → (${cb.col},${cb.row})`);
      }
      if (ca.rotation !== cb.rotation) {
        details.push(`Rotation: ${ca.rotation}° → ${cb.rotation}°`);
      }
      if ((ca.props.faultMode ?? 'normal') !== (cb.props.faultMode ?? 'normal')) {
        details.push(`Fault: ${ca.props.faultMode ?? 'normal'} → ${cb.props.faultMode ?? 'normal'}`);
      }
      if (ca.props.closed !== cb.props.closed) {
        details.push(`Switch: ${ca.props.closed ? 'Closed' : 'Open'} → ${cb.props.closed ? 'Closed' : 'Open'}`);
      }
      componentDiffs.push({
        key: id,
        label: cb.label,
        type: cb.type,
        status: details.length > 0 ? 'modified' : 'unchanged',
        details,
        currentA: simA?.current,
        currentB: simB?.current,
        powerA: simA?.power,
        powerB: simB?.power,
      });
    }
  }

  const wireKeysA = new Set(a.wires.map((w) => `${w.from}->${w.to}`));
  const wireKeysB = new Set(b.wires.map((w) => `${w.from}->${w.to}`));
  let wiresAdded = 0;
  let wiresRemoved = 0;
  wireKeysB.forEach((k) => {
    if (!wireKeysA.has(k)) wiresAdded++;
  });
  wireKeysA.forEach((k) => {
    if (!wireKeysB.has(k)) wiresRemoved++;
  });

  const psuChanges: string[] = [];
  if (a.psu.enabled !== b.psu.enabled) psuChanges.push(`PSU Power: ${a.psu.enabled ? 'ON' : 'OFF'} → ${b.psu.enabled ? 'ON' : 'OFF'}`);
  if (Math.abs(a.psu.chAVoltage - b.psu.chAVoltage) > 0.01) psuChanges.push(`Ch A: ${a.psu.chAVoltage.toFixed(2)}V → ${b.psu.chAVoltage.toFixed(2)}V`);
  if (Math.abs(a.psu.chBVoltage - b.psu.chBVoltage) > 0.01) psuChanges.push(`Ch B: ${a.psu.chBVoltage.toFixed(2)}V → ${b.psu.chBVoltage.toFixed(2)}V`);
  if (a.psu.acTransformerEnabled !== b.psu.acTransformerEnabled) {
    psuChanges.push(`9-0-9V AC: ${a.psu.acTransformerEnabled ? 'ON' : 'OFF'} → ${b.psu.acTransformerEnabled ? 'ON' : 'OFF'}`);
  }

  const fgChanges: string[] = [];
  if (a.fg.enabled !== b.fg.enabled) fgChanges.push(`FG: ${a.fg.enabled ? 'ON' : 'OFF'} → ${b.fg.enabled ? 'ON' : 'OFF'}`);
  if (a.fg.frequency !== b.fg.frequency) fgChanges.push(`Freq: ${a.fg.frequency} Hz → ${b.fg.frequency} Hz`);
  if (a.fg.amplitudeVpp !== b.fg.amplitudeVpp) fgChanges.push(`Amp: ${a.fg.amplitudeVpp} Vpp → ${b.fg.amplitudeVpp} Vpp`);
  if (a.fg.waveform !== b.fg.waveform) fgChanges.push(`Wave: ${a.fg.waveform} → ${b.fg.waveform}`);

  return {
    componentDiffs,
    wiresAdded,
    wiresRemoved,
    psuChanges,
    fgChanges,
    dmmDelta: { a: a.simulation.dmm.display, b: b.simulation.dmm.display },
    scopeDelta: {
      ch1VppA: a.simulation.scope.ch1Vpp,
      ch1VppB: b.simulation.scope.ch1Vpp,
      ch2VppA: a.simulation.scope.ch2Vpp,
      ch2VppB: b.simulation.scope.ch2Vpp,
      ch2VdcA: a.simulation.scope.ch2Vdc,
      ch2VdcB: b.simulation.scope.ch2Vdc,
      ch2VacA: a.simulation.scope.ch2VacRms,
      ch2VacB: b.simulation.scope.ch2VacRms,
      phaseA: a.simulation.scope.phaseShiftDeg,
      phaseB: b.simulation.scope.phaseShiftDeg,
    },
  };
}

export interface ExportedCircuitPayload {
  schema: 'voltbench-circuit-v1';
  exportedAt: string;
  experimentId: string;
  name: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu?: PowerSupplyState;
  fg?: FunctionGeneratorState;
  dmm?: DmmState;
  scope?: OscilloscopeState;
  myrio?: MyRioState;
}

export function serializeCircuitExport(params: {
  name: string;
  experimentId: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  myrio: MyRioState;
}): string {
  const payload: ExportedCircuitPayload = {
    schema: 'voltbench-circuit-v1',
    exportedAt: new Date().toISOString(),
    experimentId: params.experimentId,
    name: params.name,
    components: params.components,
    wires: params.wires,
    psu: params.psu,
    fg: params.fg,
    dmm: params.dmm,
    scope: params.scope,
    myrio: params.myrio,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedCircuitJson(raw: string): { ok: true; data: ExportedCircuitPayload } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'JSON root must be an object.' };
    }
    if (!Array.isArray(parsed.components) || !Array.isArray(parsed.wires)) {
      return { ok: false, error: 'Invalid circuit file: missing components or wires arrays.' };
    }
    const validComps: PlacedComponent[] = [];
    for (const c of parsed.components) {
      if (!c || typeof c.id !== 'string' || typeof c.type !== 'string' || !(c.type in COMPONENT_LIBRARY)) {
        return { ok: false, error: `Unsupported or malformed component entry (${String(c?.type ?? 'unknown')}).` };
      }
      validComps.push({
        id: c.id,
        type: c.type as ComponentType,
        label: typeof c.label === 'string' ? c.label : c.type,
        col: Number.isFinite(Number(c.col)) ? Number(c.col) : 10,
        row: Number.isFinite(Number(c.row)) ? Number(c.row) : 2,
        rotation: ([0, 90, 180, 270].includes(Number(c.rotation)) ? Number(c.rotation) : 0) as 0 | 90 | 180 | 270,
        props: c.props && typeof c.props === 'object' ? c.props : {},
      });
    }
    const validWires: Wire[] = [];
    for (const w of parsed.wires) {
      if (!w || typeof w.id !== 'string' || typeof w.from !== 'string' || typeof w.to !== 'string') {
        return { ok: false, error: 'Malformed wire entry in circuit JSON.' };
      }
      validWires.push({
        id: w.id,
        from: w.from,
        to: w.to,
        color: typeof w.color === 'string' ? (w.color as Wire['color']) : '#ef4444',
        label: typeof w.label === 'string' ? w.label : undefined,
      });
    }
    return {
      ok: true,
      data: {
        schema: 'voltbench-circuit-v1',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        experimentId: typeof parsed.experimentId === 'string' ? parsed.experimentId : 'exp-3',
        name: typeof parsed.name === 'string' ? parsed.name : 'Imported Circuit',
        components: validComps,
        wires: validWires,
        psu: parsed.psu,
        fg: parsed.fg,
        dmm: parsed.dmm,
        scope: parsed.scope,
        myrio: parsed.myrio,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `JSON parse error: ${err.message}` : 'Failed to parse JSON file.',
    };
  }
}
