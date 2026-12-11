import { COMPONENT_LIBRARY } from '../data/components';
import { BREADBOARD_COLS } from './breadboard';
import {
  CircuitProjectMetadata,
  ComponentType,
  DmmState,
  FunctionGeneratorState,
  MyRioState,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  Wire,
} from './types';

export interface SharedProjectPayload {
  version: 2;
  metadata: CircuitProjectMetadata;
  experimentId?: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  myrio: MyRioState;
  snapshot?: {
    timestamp: number;
    dmmDisplay: string;
    psuACurrent: number;
    psuBCurrent: number;
    converged: boolean;
  };
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Validates and sanitizes an imported/shared circuit payload before loading it into the store.
 */
export function validateSharedProject(raw: unknown): SharedProjectPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.components) || !Array.isArray(obj.wires)) return null;
  if (obj.components.length > 80 || obj.wires.length > 200) return null;

  const validComps: PlacedComponent[] = [];
  for (const c of obj.components) {
    if (!c || typeof c !== 'object') continue;
    const rc = c as Partial<PlacedComponent>;
    if (!rc.id || !rc.type || !(rc.type in COMPONENT_LIBRARY)) continue;
    const col = Math.max(1, Math.min(BREADBOARD_COLS, Math.round(Number(rc.col) || 1)));
    const row = Math.max(0, Math.min(9, Math.round(Number(rc.row) || 0)));
    const rotRaw = Number(rc.rotation) || 0;
    const rotation = ([0, 90, 180, 270].includes(rotRaw) ? rotRaw : 0) as 0 | 90 | 180 | 270;
    validComps.push({
      id: String(rc.id).slice(0, 40),
      type: rc.type as ComponentType,
      label: String(rc.label || COMPONENT_LIBRARY[rc.type].shortName).slice(0, 32),
      col,
      row,
      rotation,
      props: {
        ...COMPONENT_LIBRARY[rc.type].defaultProps,
        ...(rc.props && typeof rc.props === 'object' ? rc.props : {}),
      },
    });
  }

  const validWires: Wire[] = [];
  for (const w of obj.wires) {
    if (!w || typeof w !== 'object') continue;
    const rw = w as Partial<Wire>;
    if (typeof rw.from !== 'string' || typeof rw.to !== 'string' || !rw.id) continue;
    validWires.push({
      id: String(rw.id).slice(0, 40),
      from: rw.from.slice(0, 40),
      to: rw.to.slice(0, 40),
      color: (rw.color ?? '#eab308') as Wire['color'],
      label: typeof rw.label === 'string' ? rw.label.slice(0, 40) : undefined,
      controlPoints: Array.isArray(rw.controlPoints)
        ? rw.controlPoints.slice(0, 4).map((pt) => ({
            x: Number(pt.x) || 0,
            y: Number(pt.y) || 0,
            z: pt.z !== undefined ? Number(pt.z) || 0 : undefined,
          }))
        : undefined,
    });
  }

  const metaRaw = (obj.metadata && typeof obj.metadata === 'object' ? obj.metadata : {}) as Partial<CircuitProjectMetadata>;
  const metadata: CircuitProjectMetadata = {
    title: String(metaRaw.title || 'Shared VoltBench Circuit').slice(0, 80),
    description: String(metaRaw.description || '').slice(0, 300),
    author: String(metaRaw.author || 'Anonymous Student').slice(0, 60),
    createdAt: String(metaRaw.createdAt || new Date().toISOString()),
  };

  const psu = (obj.psu && typeof obj.psu === 'object' ? obj.psu : {}) as PowerSupplyState;
  const fg = (obj.fg && typeof obj.fg === 'object' ? obj.fg : {}) as FunctionGeneratorState;
  const dmm = (obj.dmm && typeof obj.dmm === 'object' ? obj.dmm : {}) as DmmState;
  const scope = (obj.scope && typeof obj.scope === 'object' ? obj.scope : {}) as OscilloscopeState;
  const myrio = (obj.myrio && typeof obj.myrio === 'object' ? obj.myrio : {}) as MyRioState;

  return {
    version: 2,
    metadata,
    experimentId: typeof obj.experimentId === 'string' ? obj.experimentId : undefined,
    components: validComps,
    wires: validWires,
    psu: {
      enabled: psu.enabled ?? true,
      chAVoltage: Number(psu.chAVoltage ?? 5),
      chACurrentLimit: Number(psu.chACurrentLimit ?? 1),
      chBVoltage: Number(psu.chBVoltage ?? 5),
      chBCurrentLimit: Number(psu.chBCurrentLimit ?? 1),
      dualRailEnabled: psu.dualRailEnabled ?? true,
      acTransformerEnabled: psu.acTransformerEnabled ?? false,
      acRmsVoltage: Number(psu.acRmsVoltage ?? 9),
      acFrequency: Number(psu.acFrequency ?? 50),
    },
    fg: {
      enabled: fg.enabled ?? false,
      waveform: fg.waveform ?? 'sine',
      frequency: Number(fg.frequency ?? 1000),
      amplitudeVpp: Number(fg.amplitudeVpp ?? 10),
      dcOffset: Number(fg.dcOffset ?? 0),
    },
    dmm: {
      mode: dmm.mode ?? 'DCV',
      redProbe: dmm.redProbe ?? null,
      blackProbe: dmm.blackProbe ?? null,
      range: dmm.range ?? 'AUTO',
    },
    scope: {
      enabled: scope.enabled ?? false,
      ch1Probe: scope.ch1Probe ?? null,
      ch2Probe: scope.ch2Probe ?? null,
      ch1VoltsPerDiv: Number(scope.ch1VoltsPerDiv ?? 2),
      ch2VoltsPerDiv: Number(scope.ch2VoltsPerDiv ?? 2),
      timePerDivMs: Number(scope.timePerDivMs ?? 0.5),
      ch1Coupling: scope.ch1Coupling ?? 'DC',
      ch2Coupling: scope.ch2Coupling ?? 'DC',
      xyMode: Boolean(scope.xyMode),
      triggerLevel: Number(scope.triggerLevel ?? 0),
      paused: false,
    },
    myrio: {
      enabled: myrio.enabled ?? false,
      mode: myrio.mode ?? 'ldr_pwm',
      thresholdTempC: Number(myrio.thresholdTempC ?? 35),
      baudRate: Number(myrio.baudRate ?? 9600),
      uartLog: [],
    },
    snapshot: obj.snapshot as SharedProjectPayload['snapshot'],
  };
}

export function encodeProjectToToken(payload: SharedProjectPayload): string {
  return toBase64Url(JSON.stringify(payload));
}

export function decodeProjectFromToken(tokenOrUrl: string): SharedProjectPayload | null {
  try {
    let token = tokenOrUrl.trim();
    const hashMatch = token.match(/project=([^&]+)/);
    if (hashMatch) token = hashMatch[1];
    if (token.startsWith('{')) {
      return validateSharedProject(JSON.parse(token));
    }
    const json = fromBase64Url(token);
    return validateSharedProject(JSON.parse(json));
  } catch {
    return null;
  }
}

export function buildShareProjectUrl(payload: SharedProjectPayload, baseOrigin = ''): string {
  const token = encodeProjectToToken(payload);
  const origin =
    baseOrigin ||
    (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'https://voltbench-hazel.vercel.app/');
  return `${origin}#project=${token}`;
}
