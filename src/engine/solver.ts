import { COMPONENT_LIBRARY } from '../data/components';
import { getGroundDiagnostics } from './gnd';
import {
  buildBreadboardConnectivity,
  getComponentPinHoles,
  NetlistConnectivity,
} from './breadboard';
import {
  formatCapacitance,
  formatCurrent,
  formatInductance,
  formatResistance,
  formatVoltage,
} from './colorCode';
import {
  ComponentSimResult,
  DmmReading,
  DmmState,
  FunctionGeneratorState,
  HoleId,
  MyRioState,
  MyRioTelemetry,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  ScopeWaveformData,
  SimulationDiagnostic,
  SimulationResult,
  Wire,
} from './types';

const VT = 0.02585; // Thermal voltage kT/q at 300K
const GMIN = 1e-11; // Minimum conductance to prevent singular matrices
export const DEFAULT_POTENTIOMETER_WIPER = 0.5;

export const LED_VF_MAP: Record<string, number> = {
  red: 1.8,
  yellow: 2.0,
  green: 2.1,
  blue: 3.0,
  white: 3.0,
};

export function getLedDiodeParams(ledColor?: string): { is: number; nFactor: number; nominalVf: number } {
  const nominalVf = LED_VF_MAP[ledColor ?? 'red'] ?? 1.8;
  const is = 1e-12;
  const nFactor = nominalVf / (VT * Math.log(0.01 / is));
  return { is, nFactor, nominalVf };
}

/**
 * Solves forward diode drop V at a given test current I using evalDiodeIV (e.g., 1 mA DMM test).
 */
export function solveDiodeDropAtCurrent(
  targetCurrent: number,
  is: number,
  nFactor: number,
  vz?: number
): number {
  let lo = 0;
  let hi = 5.0;
  for (let i = 0; i < 36; i++) {
    const mid = 0.5 * (lo + hi);
    const { current } = evalDiodeIV(mid, is, nFactor, vz);
    if (current < targetCurrent) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Computes LDR resistance from illumination percentage (0 = Dark ~100kΩ, 100 = Very Bright ~1kΩ).
 */
export function getLdrResistance(illuminationPct: number): number {
  const clamped = Math.max(0, Math.min(100, illuminationPct));
  return 100000 * Math.pow(0.01, clamped / 100);
}

/**
 * Computes NTC thermistor resistance (10 kΩ at 25°C, B = 3950 K).
 */
export function getNtcResistance(tempC: number): number {
  const tK = tempC + 273.15;
  const t0 = 298.15;
  return 10000 * Math.exp(3950 * (1 / tK - 1 / t0));
}

/**
 * Evaluates a periodic function generator waveform at time t (seconds).
 */
export function evaluateWaveform(fg: FunctionGeneratorState, tSec: number): number {
  if (!fg.enabled) return 0;
  const amp = fg.amplitudeVpp / 2;
  const phase = (fg.frequency * tSec) % 1;
  const p = phase < 0 ? phase + 1 : phase;
  let val = 0;
  switch (fg.waveform) {
    case 'sine':
      val = Math.sin(2 * Math.PI * p);
      break;
    case 'square':
      val = p < 0.5 ? 1 : -1;
      break;
    case 'triangle':
      val = p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
      break;
    case 'ramp':
      val = 2 * p - 1;
      break;
  }
  return amp * val + fg.dcOffset;
}

/**
 * Gaussian elimination with partial pivoting for Ax = b.
 */
export function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-18 || !Number.isFinite(maxVal)) {
      return null;
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      if (Math.abs(factor) < 1e-22) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= M[r][c] * x[c];
    }
    x[r] = sum / M[r][r];
    if (!Number.isFinite(x[r])) return null;
  }
  return x;
}

interface VoltageSourceSpec {
  id: string;
  nPos: number;
  nNeg: number;
  voltage: number;
}

interface TransientState {
  capVoltages: Map<string, number>;
  indCurrents: Map<string, number>;
  timerLatches: Map<string, boolean>;
}

/**
 * Shared Ebers-Moll BJT model returning terminal currents and linearized small-signal conductances.
 * Used identically by both MNA stamping and per-component branch telemetry.
 */
function evalBjtEbersMoll(vbe: number, vbc: number, vce: number, betaF: number) {
  const betaR = 2;
  const alphaF = betaF / (betaF + 1);
  const va = 100; // Early voltage (V)
  const is = 1e-14;

  const dBE = evalDiodeIV(vbe, is, 1.05);
  const dBC = evalDiodeIV(vbc, is, 1.05);
  const early = 1 + Math.max(-0.5, vce) / va;

  const iF = dBE.current;
  const gF = dBE.g;
  const iR = dBC.current;
  const gR = dBC.g;

  const iBMag = iF / betaF + iR / betaR;
  const iCMag = alphaF * iF * early - iR;

  const gBe = gF / betaF + 1e-9;
  const gBc = gR / betaR + 1e-9;
  const gm = alphaF * gF * early;
  const go = vce > -0.5 ? Math.max(1e-9, (alphaF * iF) / va) : 1e-9;
  const gRevExtra = Math.max(0, gR - gR / betaR);

  return { iBMag, iCMag, gBe, gBc, gm, go, gRevExtra };
}

/**
 * Shared Shichman-Hodges N-JFET square-law channel evaluator.
 */
function evalJfetChannel(vgs: number, vds: number, idss: number, vp: number) {
  const lambda = 0.015;
  const beta = idss / (vp * vp);
  let id = 0;
  let gm = 0;
  let gds = 1e-9;
  let region = 'Cutoff';

  if (vds >= 0) {
    if (vgs <= vp) {
      region = 'Cutoff';
    } else if (vds < vgs - vp) {
      id = beta * (2 * (vgs - vp) * vds - vds * vds) * (1 + lambda * vds);
      gm = 2 * beta * vds * (1 + lambda * vds);
      gds = Math.max(
        1e-9,
        beta * (2 * (vgs - vp) - 2 * vds) * (1 + lambda * vds) +
          lambda * beta * (2 * (vgs - vp) * vds - vds * vds)
      );
      region = 'Ohmic';
    } else {
      const base = beta * Math.pow(vgs - vp, 2);
      id = base * (1 + lambda * vds);
      gm = 2 * beta * (vgs - vp) * (1 + lambda * vds);
      gds = Math.max(1e-9, lambda * base);
      region = 'Pinch-Off (Sat)';
    }
  } else {
    gds = 1e-6;
    id = gds * vds;
  }
  return { id, gm, gds, region };
}

/**
 * Shared Level-1 N-MOSFET square-law channel evaluator.
 */
function evalMosfetChannel(vgs: number, vds: number, vth = 2.0, kn = 0.015, lambda = 0.02) {
  let id = 0;
  let gm = 0;
  let gds = 1e-9;
  let region = 'Cutoff';

  if (vgs > vth && vds >= 0) {
    if (vds < vgs - vth) {
      id = kn * (2 * (vgs - vth) * vds - vds * vds) * (1 + lambda * vds);
      gm = 2 * kn * vds * (1 + lambda * vds);
      gds = Math.max(
        1e-9,
        kn * (2 * (vgs - vth) - 2 * vds) * (1 + lambda * vds) +
          lambda * kn * (2 * (vgs - vth) * vds - vds * vds)
      );
      region = 'Triode';
    } else {
      const base = kn * Math.pow(vgs - vth, 2);
      id = base * (1 + lambda * vds);
      gm = 2 * kn * (vgs - vth) * (1 + lambda * vds);
      gds = Math.max(1e-9, lambda * base);
      region = 'Saturation';
    }
  }
  return { id, gm, gds, region };
}

/**
 * Smooth Shockley diode helper returning { current, conductance } at voltage vd.
 */
function evalDiodeIV(
  vd: number,
  is: number,
  nFactor: number,
  vz?: number
): { current: number; g: number } {
  const nVt = nFactor * VT;
  const vMax = nVt * Math.log(0.1 / is); // Linearize smoothly above 100 mA
  let i: number;
  let g: number;
  if (vd <= vMax) {
    const vSafe = Math.max(-40, vd);
    const expF = Math.exp(vSafe / nVt);
    i = is * (expF - 1) + vd * 1e-9;
    g = (is / nVt) * expF + 1e-9;
  } else {
    const expMax = Math.exp(vMax / nVt);
    const iMax = is * (expMax - 1);
    const gMax = (is / nVt) * expMax;
    i = iMax + gMax * (vd - vMax) + vd * 1e-9;
    g = gMax + 1e-9;
  }

  if (vz && vz > 0) {
    // Strictly passive C1-smooth Zener reverse breakdown at -vz with ~12 Ohm dynamic resistance
    const vRev = Math.max(-50, -(vd + vz));
    const nVtZ = 0.028;
    const isZ = 1e-5;
    const gZmax = 1 / 12; // 12 Ohm dynamic resistance in breakdown
    const vKnee = nVtZ * Math.log((gZmax * nVtZ) / isZ);
    let iZ: number;
    let gZ: number;
    if (vRev <= vKnee) {
      const expZ = Math.exp(vRev / nVtZ);
      iZ = isZ * expZ;
      gZ = (isZ / nVtZ) * expZ;
    } else {
      const expK = Math.exp(vKnee / nVtZ);
      const iK = isZ * expK;
      iZ = iK + gZmax * (vRev - vKnee);
      gZ = gZmax;
    }
    i -= iZ;
    g += gZ;
  }

  return { current: i, g: Math.max(g, 1e-12) };
}

/**
 * Stamps a conductance between nodes n1 and n2 into MNA matrix A.
 */
function stampConductance(A: number[][], n1: number, n2: number, g: number): void {
  if (n1 > 0) A[n1 - 1][n1 - 1] += g;
  if (n2 > 0) A[n2 - 1][n2 - 1] += g;
  if (n1 > 0 && n2 > 0) {
    A[n1 - 1][n2 - 1] -= g;
    A[n2 - 1][n1 - 1] -= g;
  }
}

/**
 * Stamps an independent current source flowing from nFrom to nTo into RHS vector z.
 */
function stampCurrent(z: number[], nFrom: number, nTo: number, iVal: number): void {
  if (nFrom > 0) z[nFrom - 1] -= iVal;
  if (nTo > 0) z[nTo - 1] += iVal;
}

interface SolveStepInput {
  components: PlacedComponent[];
  conn: NetlistConnectivity;
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  myrio: MyRioState;
  tSec: number;
  dtSec: number | null; // null = DC steady-state
  transientState?: TransientState;
  prevSolution?: number[];
  myrioDio0Voltage?: number;
  ammeterShunt?: { nRed: number; nBlk: number } | null;
}

interface SolveStepOutput {
  converged: boolean;
  iterations: number;
  nodeVoltages: number[]; // index 0 = 0V (GND), index k = node k
  vsCurrents: Map<string, number>;
  nodeExternalConnections: Map<number, number>;
}

/**
 * Solves one DC operating point or one Backward-Euler transient time step using
 * Modified Nodal Analysis (MNA) + damped Newton-Raphson iteration.
 */
function solveCircuitStep(input: SolveStepInput): SolveStepOutput {
  const { components, conn, psu, fg, tSec, dtSec, transientState, prevSolution, myrioDio0Voltage, ammeterShunt } =
    input;
  const N = conn.nodeCount;

  // Gather all independent voltage sources
  const vSources: VoltageSourceSpec[] = [];

  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    if (comp.props.faultMode === 'open') continue;
    const pins = getComponentPinHoles(comp, def);
    const n = (pid: string) => conn.getNodeForHole(pins[pid]);
    const rev = comp.props.faultMode === 'reversed' ? -1 : 1;

    if (comp.type === 'battery') {
      vSources.push({
        id: comp.id,
        nPos: n('pos'),
        nNeg: n('neg'),
        voltage: rev * (comp.props.voltage ?? 9),
      });
    } else if (comp.type === 'dc_supply_tap') {
      let v = 0;
      if (psu.enabled) {
        const ch = comp.props.channel ?? 'A';
        if (ch === 'A') v = psu.chAVoltage;
        else if (ch === 'B') v = psu.chBVoltage;
        else if (ch === 'pos15') v = psu.dualRailEnabled ? 15 : 0;
        else if (ch === 'neg15') v = psu.dualRailEnabled ? -15 : 0;
      }
      vSources.push({
        id: comp.id,
        nPos: n('pos'),
        nNeg: n('neg'),
        voltage: rev * v,
      });
    } else if (comp.type === 'func_gen_tap') {
      const v = dtSec === null ? (fg.enabled ? fg.dcOffset : 0) : evaluateWaveform(fg, tSec);
      vSources.push({
        id: comp.id,
        nPos: n('sig'),
        nNeg: n('gnd'),
        voltage: rev * v,
      });
    } else if (comp.type === 'ac_transformer') {
      const vm = psu.acTransformerEnabled ? psu.acRmsVoltage * Math.SQRT2 : 0;
      const vTop = dtSec === null ? 0 : vm * Math.sin(2 * Math.PI * psu.acFrequency * tSec);
      const vBot = -vTop;
      const nCt = n('ct');
      vSources.push({ id: `${comp.id}:top`, nPos: n('ac1'), nNeg: nCt, voltage: vTop });
      vSources.push({ id: `${comp.id}:bot`, nPos: n('ac2'), nNeg: nCt, voltage: vBot });
    } else if (comp.type === 'myrio') {
      const nGnd = n('gnd');
      if (psu.enabled) {
        vSources.push({ id: `${comp.id}:5v`, nPos: n('v5'), nNeg: nGnd, voltage: 5.0 });
        vSources.push({
          id: `${comp.id}:dio0`,
          nPos: n('dio0'),
          nNeg: nGnd,
          voltage: myrioDio0Voltage ?? 0,
        });
      }
    }
  }

  const M = vSources.length;
  const dim = N + M;
  if (dim === 0) {
    return {
      converged: true,
      iterations: 1,
      nodeVoltages: [0],
      vsCurrents: new Map(),
      nodeExternalConnections: new Map(),
    };
  }

  // Track which nodes have at least one external (non-open) element or voltage source connected
  const nodeExternalConnections = new Map<number, number>();
  const bumpNode = (nodeId: number) => {
    nodeExternalConnections.set(nodeId, (nodeExternalConnections.get(nodeId) ?? 0) + 1);
  };
  for (const vs of vSources) {
    bumpNode(vs.nPos);
    bumpNode(vs.nNeg);
  }
  for (const comp of components) {
    if (comp.props.faultMode === 'open') continue;
    if (comp.type === 'opamp_741' || comp.type === 'opamp_358') continue;
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    for (const h of Object.values(pins)) {
      bumpNode(conn.getNodeForHole(h));
    }
  }

  let x = prevSolution && prevSolution.length === dim ? [...prevSolution] : new Array(dim).fill(0);
  let converged = false;
  let iter = 0;
  const maxIter = 80;

  const getV = (node: number): number => (node <= 0 ? 0 : x[node - 1] ?? 0);

  for (iter = 1; iter <= maxIter; iter++) {
    const A: number[][] = Array.from({ length: dim }, () => new Array(dim).fill(0));
    const z: number[] = new Array(dim).fill(0);

    // Tiny GMIN to ground on every node for numerical stability
    for (let i = 0; i < N; i++) {
      A[i][i] += GMIN;
    }

    // DMM series ammeter 0.1 Ohm shunt when in DCA/ACA mode
    if (ammeterShunt && ammeterShunt.nRed !== ammeterShunt.nBlk) {
      stampConductance(A, ammeterShunt.nRed, ammeterShunt.nBlk, 10); // 0.1 Ohm shunt
    }

    // Stamp voltage sources
    for (let k = 0; k < M; k++) {
      const vs = vSources[k];
      const row = N + k;
      if (vs.nPos > 0) {
        A[vs.nPos - 1][row] += 1;
        A[row][vs.nPos - 1] += 1;
      }
      if (vs.nNeg > 0) {
        A[vs.nNeg - 1][row] -= 1;
        A[row][vs.nNeg - 1] -= 1;
      }
      // Small series resistance 1e-4 Ohm prevents singular loops when two voltage sources parallel
      A[row][row] -= 1e-4;
      z[row] = vs.voltage;
    }

    // Stamp all circuit elements
    for (const comp of components) {
      const def = COMPONENT_LIBRARY[comp.type];
      if (!def) continue;
      const pins = getComponentPinHoles(comp, def);
      const n = (pid: string) => conn.getNodeForHole(pins[pid]);

      switch (comp.type) {
        case 'resistor':
        case 'variable_resistor':
        case 'lamp':
        case 'buzzer': {
          const r =
            comp.props.faultMode === 'open'
              ? 1e9
              : comp.props.faultMode === 'short'
                ? 0.01
                : Math.max(0.01, comp.props.resistance ?? 1000);
          const pA = comp.type === 'buzzer' ? n('pos') : n('p1');
          const pB = comp.type === 'buzzer' ? n('neg') : n('p2');
          stampConductance(A, pA, pB, 1 / r);
          break;
        }
        case 'potentiometer': {
          if (comp.props.faultMode === 'open') {
            stampConductance(A, n('p1'), n('wiper'), 1e-9);
            stampConductance(A, n('wiper'), n('p2'), 1e-9);
            break;
          }
          const rTot = Math.max(1, comp.props.resistance ?? 10000);
          const w = Math.max(0.01, Math.min(0.99, comp.props.wiper ?? DEFAULT_POTENTIOMETER_WIPER));
          stampConductance(A, n('p1'), n('wiper'), 1 / (rTot * w));
          stampConductance(A, n('wiper'), n('p2'), 1 / (rTot * (1 - w)));
          break;
        }
        case 'ldr': {
          const rLdr =
            comp.props.faultMode === 'open'
              ? 1e9
              : comp.props.faultMode === 'short'
                ? 0.1
                : getLdrResistance(comp.props.illumination ?? 50);
          stampConductance(A, n('p1'), n('p2'), 1 / rLdr);
          break;
        }
        case 'thermistor_ntc': {
          const rNtc =
            comp.props.faultMode === 'open'
              ? 1e9
              : comp.props.faultMode === 'short'
                ? 0.1
                : getNtcResistance(comp.props.temperature ?? 25);
          stampConductance(A, n('p1'), n('p2'), 1 / rNtc);
          break;
        }
        case 'lm35': {
          const nVcc = n('vcc');
          const nGnd = n('gnd');
          const nOut = n('vout');
          const vSupply = getV(nVcc) - getV(nGnd);
          if (comp.props.faultMode === 'open') {
            stampConductance(A, nOut, nGnd, 1e-8);
          } else if (vSupply < 4.0) {
            // Unpowered / under-voltage (< 4 V): clamp output to 0 V relative to GND
            stampConductance(A, nOut, nGnd, 1 / 10);
          } else {
            const vTarget = (comp.props.temperature ?? 28) * 0.01;
            const gOut = 1 / 10; // 10 Ohm output impedance
            stampConductance(A, nOut, nGnd, gOut);
            stampCurrent(z, nGnd, nOut, vTarget * gOut);
          }
          break;
        }
        case 'capacitor_ceramic':
        case 'capacitor_electrolytic': {
          const pA = comp.type === 'capacitor_electrolytic' ? n('pos') : n('p1');
          const pB = comp.type === 'capacitor_electrolytic' ? n('neg') : n('p2');
          if (comp.props.faultMode === 'open') {
            stampConductance(A, pA, pB, 1e-10);
            break;
          }
          if (comp.props.faultMode === 'short') {
            stampConductance(A, pA, pB, 1 / 0.05);
            break;
          }
          const cap = comp.props.capacitance ?? 1e-6;
          const esr = Math.max(0, comp.props.esr ?? 0);
          if (dtSec !== null && dtSec > 0) {
            const geqIdeal = cap / dtSec;
            const geq = esr > 1e-6 ? 1 / (esr + 1 / Math.max(1e-12, geqIdeal)) : geqIdeal;
            const vPrev = transientState?.capVoltages.get(comp.id) ?? 0;
            const ieq = geq * vPrev;
            stampConductance(A, pA, pB, geq);
            // Companion current source from pB to pA (adds +ieq to pA, -ieq to pB)
            stampCurrent(z, pB, pA, ieq);
          } else {
            // DC steady state: open circuit with tiny leakage
            stampConductance(A, pA, pB, 1e-10);
          }
          if (comp.props.faultMode === 'leaky') {
            stampConductance(A, pA, pB, 1 / 1000);
          }
          break;
        }
        case 'inductor': {
          const pA = n('p1');
          const pB = n('p2');
          if (comp.props.faultMode === 'open') {
            stampConductance(A, pA, pB, 1e-10);
            break;
          }
          if (comp.props.faultMode === 'short') {
            stampConductance(A, pA, pB, 1 / 0.05);
            break;
          }
          const ind = Math.max(1e-9, comp.props.inductance ?? 10e-3);
          if (dtSec !== null && dtSec > 0) {
            const geq = dtSec / ind;
            const iPrev = transientState?.indCurrents.get(comp.id) ?? 0;
            stampConductance(A, pA, pB, geq);
            stampCurrent(z, pA, pB, iPrev);
          } else {
            // DC steady state: small winding resistance
            stampConductance(A, pA, pB, 1 / 0.5);
          }
          break;
        }
        case 'diode_si':
        case 'diode_zener':
        case 'led':
        case 'photodiode': {
          const revDiode = comp.props.faultMode === 'reversed';
          const nA = revDiode ? n('cathode') : n('anode');
          const nK = revDiode ? n('anode') : n('cathode');
          if (comp.props.faultMode === 'open') {
            stampConductance(A, nA, nK, 1e-10);
            break;
          }
          if (comp.props.faultMode === 'short') {
            stampConductance(A, nA, nK, 1 / 0.1);
            break;
          }
          const vd = getV(nA) - getV(nK);
          let is = 2e-12;
          let nFactor =
            comp.type === 'diode_si' && comp.props.vf && Math.abs(comp.props.vf - 0.7) > 0.02
              ? Math.max(0.5, comp.props.vf / (VT * Math.log(0.01 / is)))
              : 1.25;
          let vz: number | undefined = undefined;
          if (comp.type === 'diode_zener') {
            vz = comp.props.vz ?? 4.7;
          } else if (comp.type === 'led') {
            const ledP = getLedDiodeParams(comp.props.ledColor);
            is = ledP.is;
            nFactor = ledP.nFactor;
          }
          const { current, g } = evalDiodeIV(vd, is, nFactor, vz);
          const ieq = current - g * vd;
          stampConductance(A, nA, nK, g);
          stampCurrent(z, nA, nK, ieq);
          if (comp.type === 'photodiode') {
            const iPhoto = ((comp.props.illumination ?? 50) / 100) * 500e-6;
            stampCurrent(z, nK, nA, iPhoto);
          }
          break;
        }
        case 'bjt_npn':
        case 'bjt_pnp': {
          const fm = comp.props.faultMode ?? 'normal';
          const nC = fm === 'swapped_bc' ? n('b') : n('c');
          const nB = fm === 'swapped_bc' ? n('c') : n('b');
          const nE = n('e');
          const pol = comp.type === 'bjt_npn' ? 1 : -1;

          if (fm === 'open' || fm === 'open_base') {
            stampConductance(A, nC, nE, fm === 'open' ? 1e-10 : 1e-9);
            if (fm === 'open_base') stampConductance(A, nB, nE, 1e-10);
            break;
          }
          if (fm === 'short') {
            stampConductance(A, nC, nE, 1 / 0.2);
            stampConductance(A, nB, nE, 1 / 0.2);
            break;
          }
          if (fm === 'open_collector' || fm === 'open_emitter') {
            const nOther = fm === 'open_collector' ? nE : nC;
            const vJunc = pol * (getV(nB) - getV(nOther));
            const dJ = evalDiodeIV(vJunc, 1e-14, 1.05);
            stampConductance(A, nB, nOther, dJ.g);
            stampCurrent(z, nB, nOther, pol * (dJ.current - dJ.g * vJunc));
            stampConductance(A, nC, nE, 1e-10);
            break;
          }

          const betaF = comp.props.beta ?? 110;

          const vbe = pol * (getV(nB) - getV(nE));
          const vbc = pol * (getV(nB) - getV(nC));
          const vce = pol * (getV(nC) - getV(nE));

          const em = evalBjtEbersMoll(vbe, vbc, vce, betaF);
          const iB = pol * em.iBMag;
          const iC = pol * em.iCMag;
          const iE = -(iC + iB);
          const { gBe, gBc, gm, go, gRevExtra } = em;

          stampConductance(A, nB, nE, gBe);
          stampConductance(A, nB, nC, gBc);
          stampConductance(A, nC, nE, go);

          // Forward transconductance gm*(Vb - Ve) and reverse transport gRevExtra*(Vc - Vb) from C to E
          if (nC > 0 && nB > 0) A[nC - 1][nB - 1] += gm - gRevExtra;
          if (nC > 0 && nC > 0) A[nC - 1][nC - 1] += gRevExtra;
          if (nC > 0 && nE > 0) A[nC - 1][nE - 1] -= gm;
          if (nE > 0 && nB > 0) A[nE - 1][nB - 1] -= gm - gRevExtra;
          if (nE > 0 && nC > 0) A[nE - 1][nC - 1] -= gRevExtra;
          if (nE > 0 && nE > 0) A[nE - 1][nE - 1] += gm;

          const vB0 = getV(nB);
          const vC0 = getV(nC);
          const vE0 = getV(nE);
          const linC = (gBc + gRevExtra) * (vC0 - vB0) + go * (vC0 - vE0) + gm * (vB0 - vE0);
          const linB = gBe * (vB0 - vE0) + gBc * (vB0 - vC0);
          const linE = -linC - linB;

          if (nC > 0) z[nC - 1] -= iC - linC;
          if (nB > 0) z[nB - 1] -= iB - linB;
          if (nE > 0) z[nE - 1] -= iE - linE;
          break;
        }
        case 'jfet_n': {
          const nD = n('d');
          const nG = n('g');
          const nS = n('s');
          if (comp.props.faultMode === 'open') {
            stampConductance(A, nD, nS, 1e-10);
            break;
          }
          if (comp.props.faultMode === 'short') {
            stampConductance(A, nD, nS, 1 / 0.2);
            break;
          }
          const idss = comp.props.idss ?? 0.01;
          const vp = comp.props.vp ?? -4.0;
          const vgs = getV(nG) - getV(nS);
          const vds = getV(nD) - getV(nS);

          const dGS = evalDiodeIV(vgs, 1e-13, 1.1);
          stampConductance(A, nG, nS, dGS.g);
          stampCurrent(z, nG, nS, dGS.current - dGS.g * vgs);

          const { id, gm, gds } = evalJfetChannel(vgs, vds, idss, vp);
          stampConductance(A, nD, nS, gds);
          if (nD > 0 && nG > 0) A[nD - 1][nG - 1] += gm;
          if (nD > 0 && nS > 0) A[nD - 1][nS - 1] -= gm;
          if (nS > 0 && nG > 0) A[nS - 1][nG - 1] -= gm;
          if (nS > 0 && nS > 0) A[nS - 1][nS - 1] += gm;
          stampCurrent(z, nD, nS, id - gm * vgs - gds * vds);
          break;
        }
        case 'mosfet_n': {
          const nD = n('d');
          const nG = n('g');
          const nS = n('s');
          if (comp.props.faultMode === 'open') {
            stampConductance(A, nD, nS, 1e-10);
            break;
          }
          if (comp.props.faultMode === 'short') {
            stampConductance(A, nD, nS, 1 / 0.2);
            break;
          }
          const vgs = getV(nG) - getV(nS);
          const vds = getV(nD) - getV(nS);
          const vth = comp.props.vth ?? 2.0;
          const { id, gm, gds } = evalMosfetChannel(vgs, vds, vth);

          stampConductance(A, nD, nS, gds);
          if (nD > 0 && nG > 0) A[nD - 1][nG - 1] += gm;
          if (nD > 0 && nS > 0) A[nD - 1][nS - 1] -= gm;
          if (nS > 0 && nG > 0) A[nS - 1][nG - 1] -= gm;
          if (nS > 0 && nS > 0) A[nS - 1][nS - 1] += gm;
          stampCurrent(z, nD, nS, id - gm * vgs - gds * vds);
          break;
        }
        case 'opamp_741':
        case 'opamp_358': {
          const nInv = n('p2');
          const nNonInv = n('p3');
          const nOut = comp.type === 'opamp_741' ? n('p6') : n('p1');
          const nVpos = comp.type === 'opamp_741' ? n('p7') : n('p8');
          const nVneg = n('p4');

          // Input impedance ~2 MOhm
          stampConductance(A, nInv, nNonInv, 1 / 2e6);

          if (comp.props.faultMode === 'open') {
            stampConductance(A, nOut, 0, 1e-8);
            break;
          }
          if (comp.props.faultMode === 'short') {
            stampConductance(A, nOut, 0, 1 / 0.1);
            break;
          }

          const vPosRail = getV(nVpos);
          const vNegRail = getV(nVneg);
          const railsConnected =
            (nVpos === 0 || (nodeExternalConnections.get(nVpos) ?? 0) > 0) &&
            (nVneg === 0 || (nodeExternalConnections.get(nVneg) ?? 0) > 0);
          const powered = railsConnected && vPosRail - vNegRail > 2.0;

          if (powered) {
            const vSatHi = vPosRail - 1.5;
            const vSatLo = comp.type === 'opamp_358' ? vNegRail + 0.05 : vNegRail + 1.5;
            const vMid = 0.5 * (vSatHi + vSatLo);
            const aol = Math.max(100, Math.min(200000, comp.props.gain ?? 50000));
            const rout = 75;
            const gout = 1 / rout;
            const kneeBand = 0.25;

            const vDiff = getV(nNonInv) - getV(nInv);
            const vLinear = vMid + aol * vDiff;
            let vTarget: number;
            let dvTargetDvDiff: number;

            if (iter <= 2 || (vLinear >= vSatLo + kneeBand && vLinear <= vSatHi - kneeBand)) {
              // Exact linear active region (solves negative feedback cleanly)
              vTarget = vLinear;
              dvTargetDvDiff = aol;
            } else if (vLinear > vSatHi - kneeBand) {
              const ex = vLinear - (vSatHi - kneeBand);
              const th = Math.tanh(ex / kneeBand);
              vTarget = vSatHi - kneeBand + kneeBand * th;
              dvTargetDvDiff = Math.max(1e-4, aol * (1 - th * th));
            } else {
              const ex = vSatLo + kneeBand - vLinear;
              const th = Math.tanh(ex / kneeBand);
              vTarget = vSatLo + kneeBand - kneeBand * th;
              dvTargetDvDiff = Math.max(1e-4, aol * (1 - th * th));
            }

            // Output stage: I_out_into_node = gout * (vTarget - V_out), conserving KCL via supply rails
            const halfG = 0.5 * gout;
            stampConductance(A, nOut, nVpos, halfG);
            stampConductance(A, nOut, nVneg, halfG);
            const gm = gout * dvTargetDvDiff;
            if (nOut > 0 && nNonInv > 0) A[nOut - 1][nNonInv - 1] -= gm;
            if (nOut > 0 && nInv > 0) A[nOut - 1][nInv - 1] += gm;
            const iDrive = gout * (vTarget - 0.5 * (vPosRail + vNegRail) - dvTargetDvDiff * vDiff);
            stampCurrent(z, nVpos, nOut, 0.5 * iDrive);
            stampCurrent(z, nVneg, nOut, 0.5 * iDrive);
          } else {
            // Unpowered op-amp output high-Z
            stampConductance(A, nOut, nVneg, 1e-6);
          }
          break;
        }
        case 'ic_555': {
          const nGnd = n('p1');
          const nTrig = n('p2');
          const nOut = n('p3');
          const nReset = n('p4');
          const nCtrl = n('p5');
          const nThres = n('p6');
          const nDisch = n('p7');
          const nVcc = n('p8');

          if (comp.props.faultMode === 'open') {
            stampConductance(A, nOut, nGnd, 1e-8);
            stampConductance(A, nDisch, nGnd, 1e-9);
            break;
          }

          // Internal 3 x 5 kOhm precision reference divider (VCC -> CTRL -> 1/3 VCC -> GND)
          stampConductance(A, nVcc, nCtrl, 1 / 5000);
          stampConductance(A, nCtrl, nGnd, 1 / 10000);

          const vcc = getV(nVcc) - getV(nGnd);
          if (vcc > 3.0) {
            const vCtrl = Math.max(0.5, getV(nCtrl) - getV(nGnd));
            const vUpper = vCtrl;
            const vLower = 0.5 * vCtrl;
            const vTrig = getV(nTrig) - getV(nGnd);
            const vThres = getV(nThres) - getV(nGnd);
            const resetConn = nReset === 0 || (nodeExternalConnections.get(nReset) ?? 0) > 0;
            const resetLow = resetConn && getV(nReset) - getV(nGnd) < 0.7;

            let q: boolean;
            if (dtSec !== null && transientState) {
              // Transient mode: latch updates once per converged step to maintain Newton stability
              if (transientState.timerLatches.has(comp.id)) {
                q = transientState.timerLatches.get(comp.id)!;
              } else {
                q = !resetLow && (vTrig < vLower || vThres < vUpper);
              }
            } else {
              // DC operating point combinational state
              q = !resetLow && (vTrig < vLower || vThres < vUpper);
            }

            const vOutTarget = q ? Math.max(0, vcc - 1.2) : 0.15;
            stampConductance(A, nOut, nGnd, 1 / 25);
            stampCurrent(z, nGnd, nOut, vOutTarget / 25);

            // Open-collector discharge switch (pin 7) conducts strongly (~12 Ohm) when Q = false
            stampConductance(A, nDisch, nGnd, q ? 1e-9 : 1 / 12);
          } else {
            stampConductance(A, nOut, nGnd, 1e-7);
            stampConductance(A, nDisch, nGnd, 1e-9);
          }
          break;
        }
        case 'hc05': {
          const nVcc = n('vcc');
          const nGnd = n('gnd');
          if (comp.props.faultMode !== 'open') {
            stampConductance(A, nVcc, nGnd, 1 / 250);
            stampConductance(A, n('txd'), nGnd, 1e-6);
            stampConductance(A, n('rxd'), nGnd, 1e-6);
          }
          break;
        }
        default:
          break;
      }
    }

    const xNext = solveLinearSystem(A, z);
    if (!xNext) {
      break;
    }

    // Damped Newton update to prevent exponential overflow in diodes/BJTs
    let maxDiff = 0;
    for (let i = 0; i < dim; i++) {
      let delta = xNext[i] - x[i];
      if (i < N && iter > 2) {
        if (delta > 3.5) delta = 3.5;
        else if (delta < -3.5) delta = -3.5;
      }
      const absD = Math.abs(delta);
      if (absD > maxDiff) maxDiff = absD;
      x[i] += delta;
    }

    if (maxDiff < 1e-6) {
      converged = true;
      break;
    }
  }

  const nodeVoltages = new Array<number>(N + 1).fill(0);
  for (let i = 0; i < N; i++) {
    nodeVoltages[i + 1] = x[i] ?? 0;
  }

  const vsCurrents = new Map<string, number>();
  for (let k = 0; k < M; k++) {
    vsCurrents.set(vSources[k].id, -(x[N + k] ?? 0));
  }

  return { converged, iterations: iter, nodeVoltages, vsCurrents, nodeExternalConnections };
}

/**
 * Solves equivalent linear resistance between node nRed and node nBlk when de-energized
 * using a 1 V test voltage source across (nRed, nBlk) with nonlinear junctions open.
 */
function solveNetworkEquivalentResistance(
  nRed: number,
  nBlk: number,
  components: PlacedComponent[],
  conn: NetlistConnectivity
): number | null {
  if (nRed === nBlk) return 0;
  const N = conn.nodeCount;
  if (N === 0) return null;
  const dim = N + 1;
  const A: number[][] = Array.from({ length: dim }, () => new Array(dim).fill(0));
  const z: number[] = new Array(dim).fill(0);

  // Small GMIN for floating nodes
  for (let i = 0; i < N; i++) A[i][i] += 1e-12;

  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    const n = (pid: string) => conn.getNodeForHole(pins[pid]);

    if (
      comp.type === 'resistor' ||
      comp.type === 'variable_resistor' ||
      comp.type === 'lamp' ||
      comp.type === 'buzzer'
    ) {
      if (comp.props.faultMode === 'open') continue;
      const r = comp.props.faultMode === 'short' ? 0.2 : Math.max(0.01, comp.props.resistance ?? 1000);
      const pA = comp.type === 'buzzer' ? n('pos') : n('p1');
      const pB = comp.type === 'buzzer' ? n('neg') : n('p2');
      stampConductance(A, pA, pB, 1 / r);
    } else if (comp.type === 'potentiometer') {
      if (comp.props.faultMode === 'open') continue;
      const rTot = Math.max(1, comp.props.resistance ?? 10000);
      const w = Math.max(0.01, Math.min(0.99, comp.props.wiper ?? DEFAULT_POTENTIOMETER_WIPER));
      stampConductance(A, n('p1'), n('wiper'), 1 / (rTot * w));
      stampConductance(A, n('wiper'), n('p2'), 1 / (rTot * (1 - w)));
    } else if (comp.type === 'ldr') {
      if (comp.props.faultMode === 'open') continue;
      const r = comp.props.faultMode === 'short' ? 0.2 : getLdrResistance(comp.props.illumination ?? 50);
      stampConductance(A, n('p1'), n('p2'), 1 / r);
    } else if (comp.type === 'thermistor_ntc') {
      if (comp.props.faultMode === 'open') continue;
      const r = comp.props.faultMode === 'short' ? 0.2 : getNtcResistance(comp.props.temperature ?? 25);
      stampConductance(A, n('p1'), n('p2'), 1 / r);
    } else if (comp.type === 'inductor') {
      if (comp.props.faultMode !== 'open') {
        stampConductance(A, n('p1'), n('p2'), 1 / 0.5);
      }
    } else if (
      (comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic') &&
      comp.props.faultMode === 'short'
    ) {
      const pA = comp.type === 'capacitor_electrolytic' ? n('pos') : n('p1');
      const pB = comp.type === 'capacitor_electrolytic' ? n('neg') : n('p2');
      stampConductance(A, pA, pB, 1 / 0.05);
    }
  }

  // Test voltage source 1 V between nRed (+) and nBlk (-)
  const row = N;
  if (nRed > 0) {
    A[nRed - 1][row] += 1;
    A[row][nRed - 1] += 1;
  }
  if (nBlk > 0) {
    A[nBlk - 1][row] -= 1;
    A[row][nBlk - 1] -= 1;
  }
  // If nBlk > 0 and floating relative to GND, clamp nBlk slightly so floating sub-circuits solve cleanly
  if (nBlk > 0) A[nBlk - 1][nBlk - 1] += 1e-6;
  z[row] = 1.0;

  const sol = solveLinearSystem(A, z);
  if (!sol) return null;
  const iTest = -(sol[row] ?? 0);
  if (!Number.isFinite(iTest) || Math.abs(iTest) < 1e-10) return null;
  const req = 1.0 / Math.abs(iTest);
  return req > 5e7 ? null : req;
}

/**
 * Computes DMM isolated component test (OHM, DIODE, CONT, CAP, IND) or live V/I measurement.
 */
function computeDmmReading(
  dmm: DmmState,
  components: PlacedComponent[],
  conn: NetlistConnectivity,
  nodeVoltages: number[],
  nodeExternalConnections: Map<number, number>,
  dmmAcRmsVoltage: number,
  dmmAcRmsCurrent: number,
  psu: PowerSupplyState,
  fg: FunctionGeneratorState
): DmmReading {
  if (dmm.mode === 'OFF') {
    return { display: 'OFF', value: null, unit: '', overRange: false };
  }
  if (!dmm.redProbe || !dmm.blackProbe) {
    return {
      display: '---',
      value: null,
      unit: dmm.mode === 'DCV' || dmm.mode === 'ACV' ? 'V' : '',
      overRange: false,
      warning: 'Place both Red (+) and Black (−) probes on breadboard holes.',
    };
  }

  const nRed = conn.getNodeForHole(dmm.redProbe);
  const nBlk = conn.getNodeForHole(dmm.blackProbe);
  const vRed = nodeVoltages[nRed] ?? 0;
  const vBlk = nodeVoltages[nBlk] ?? 0;
  const vDiff = vRed - vBlk;

  if (dmm.mode === 'DCV') {
    return {
      display: formatVoltage(vDiff),
      value: vDiff,
      unit: 'V',
      overRange: Math.abs(vDiff) > 200,
    };
  }

  if (dmm.mode === 'ACV') {
    // True AC RMS computed strictly from transient probe-to-probe voltage over full period(s), independent of CRO
    const acVal = Math.abs(dmmAcRmsVoltage) > 1e-4 ? dmmAcRmsVoltage : 0;
    return {
      display: formatVoltage(acVal),
      value: acVal,
      unit: 'Vrms',
      overRange: acVal > 200,
    };
  }

  if (dmm.mode === 'DCA' || dmm.mode === 'ACA') {
    if (nRed === nBlk) {
      return {
        display: '0.00 mA',
        value: 0,
        unit: 'mA',
        overRange: false,
        warning: 'Both probes are on the same node — not in series path. Break a wire and place probes across the gap.',
      };
    }
    const degRed = nRed === 0 ? 1 : nodeExternalConnections.get(nRed) ?? 0;
    const degBlk = nBlk === 0 ? 1 : nodeExternalConnections.get(nBlk) ?? 0;
    if (degRed === 0 || degBlk === 0) {
      return {
        display: '0.00 mA',
        value: 0,
        unit: 'mA',
        overRange: false,
        warning: 'Ammeter probe is not in series path. Connect both probes in series across an active branch.',
      };
    }
    // Current flowing through the 0.1 Ohm DMM internal shunt across ANY series element
    const measuredI = dmm.mode === 'ACA' ? dmmAcRmsCurrent : vDiff / 0.1;
    const over = Math.abs(measuredI) > 2.0;
    return {
      display: over ? 'OL (FUSE)' : formatCurrent(measuredI),
      value: measuredI,
      unit: 'A',
      overRange: over,
      warning: over
        ? 'Ammeter current > 2 A! Never place ammeter probes directly across a voltage source.'
        : undefined,
    };
  }

  // Passive / Diode / Continuity testing requires de-energized circuit warning
  const liveWarning =
    psu.enabled || fg.enabled
      ? 'Circuit is energized — turn OFF Power Supply for accurate Ω / Diode / Cx / Lx testing.'
      : undefined;

  if (nRed === nBlk) {
    if (dmm.mode === 'CONT') {
      return { display: '0.0 Ω  ♪', value: 0, unit: 'Ω', overRange: false, beep: true, warning: liveWarning };
    }
    if (dmm.mode === 'OHM') {
      return { display: '0.0 Ω', value: 0, unit: 'Ω', overRange: false, warning: liveWarning };
    }
    if (dmm.mode === 'DIODE') {
      return { display: '0.000 V', value: 0, unit: 'V', overRange: false, warning: liveWarning };
    }
  }

  // For OHM / CONT, always solve true network equivalent resistance (handles single, series, parallel & bridges)
  if (dmm.mode === 'OHM' || dmm.mode === 'CONT') {
    const req = solveNetworkEquivalentResistance(nRed, nBlk, components, conn);
    if (req !== null) {
      return {
        display: dmm.mode === 'CONT' && req < 50 ? `${formatResistance(req)} ♪` : formatResistance(req),
        value: req,
        unit: 'Ω',
        overRange: req > 20e6,
        beep: dmm.mode === 'CONT' && req < 50,
        warning: liveWarning,
      };
    }
    return { display: 'OL', value: null, unit: 'Ω', overRange: true, warning: liveWarning };
  }

  // Find directly connected component between nRed and nBlk for CAP / IND / DIODE
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    const pinEntries = Object.entries(pins).map(([pid, h]) => [pid, conn.getNodeForHole(h)] as const);
    const redPin = pinEntries.find(([, node]) => node === nRed)?.[0];
    const blkPin = pinEntries.find(([, node]) => node === nBlk)?.[0];
    if (!redPin || !blkPin || redPin === blkPin) continue;

    if (dmm.mode === 'CAP' && (comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic')) {
      if (comp.props.faultMode === 'open') {
        return { display: '0 pF (OPEN)', value: 0, unit: 'F', overRange: false, warning: liveWarning };
      }
      if (comp.props.faultMode === 'short') {
        return { display: 'SHORT', value: null, unit: 'F', overRange: true, warning: liveWarning };
      }
      const c = comp.props.capacitance ?? 1e-6;
      return { display: formatCapacitance(c), value: c, unit: 'F', overRange: false, warning: liveWarning };
    }

    if (dmm.mode === 'IND' && comp.type === 'inductor') {
      if (comp.props.faultMode === 'open') {
        return { display: 'OL (OPEN)', value: null, unit: 'H', overRange: true, warning: liveWarning };
      }
      const l = comp.props.inductance ?? 10e-3;
      return { display: formatInductance(l), value: l, unit: 'H', overRange: false, warning: liveWarning };
    }

    if (dmm.mode === 'DIODE') {
      const fm = comp.props.faultMode ?? 'normal';
      if (fm === 'open') {
        return { display: 'OL', value: null, unit: 'V', overRange: true, warning: liveWarning };
      }
      if (fm === 'short') {
        return { display: '0.000 V', value: 0, unit: 'V', overRange: false, warning: liveWarning };
      }
      if (comp.type === 'diode_si' || comp.type === 'diode_zener' || comp.type === 'led' || comp.type === 'photodiode') {
        const expectRed = fm === 'reversed' ? 'cathode' : 'anode';
        const expectBlk = fm === 'reversed' ? 'anode' : 'cathode';
        if (redPin === expectRed && blkPin === expectBlk) {
          const ledP = comp.type === 'led' ? getLedDiodeParams(comp.props.ledColor) : null;
          const is = ledP ? ledP.is : 2e-12;
          const nFactor = ledP ? ledP.nFactor : 1.25;
          const vz = comp.type === 'diode_zener' ? comp.props.vz ?? 4.7 : undefined;
          // Use solved operating point when live & forward conducting, otherwise 1 mA DMM test via evalDiodeIV
          const liveForward =
            (psu.enabled || fg.enabled) &&
            vDiff > 0.05 &&
            evalDiodeIV(vDiff, is, nFactor, vz).current > 1e-5;
          const vf = liveForward ? vDiff : solveDiodeDropAtCurrent(1e-3, is, nFactor, vz);
          return { display: `${vf.toFixed(3)} V`, value: vf, unit: 'V', overRange: false, warning: liveWarning };
        }
        return { display: 'OL', value: null, unit: 'V', overRange: true, warning: liveWarning };
      }
      if (comp.type === 'bjt_npn' || comp.type === 'bjt_pnp') {
        const isNpn = comp.type === 'bjt_npn';
        const effRed = fm === 'swapped_bc' ? (redPin === 'b' ? 'c' : redPin === 'c' ? 'b' : redPin) : redPin;
        const effBlk = fm === 'swapped_bc' ? (blkPin === 'b' ? 'c' : blkPin === 'c' ? 'b' : blkPin) : blkPin;
        const basePin = isNpn ? effRed : effBlk;
        const otherPin = isNpn ? effBlk : effRed;
        const juncV = isNpn ? vDiff : -vDiff;
        if (basePin === 'b') {
          if (otherPin === 'e' && fm !== 'open_base' && fm !== 'open_emitter') {
            const is = 1e-14;
            const liveBe = (psu.enabled || fg.enabled) && juncV > 0.05 && evalDiodeIV(juncV, is, 1.05).current > 1e-5;
            const vf = liveBe ? juncV : solveDiodeDropAtCurrent(1e-3, is, 1.05);
            return { display: `${vf.toFixed(3)} V`, value: vf, unit: 'V', overRange: false, warning: liveWarning };
          }
          if (otherPin === 'c' && fm !== 'open_base' && fm !== 'open_collector') {
            // Collector-base junction has ~1.8x larger area than emitter-base in Ebers-Moll
            const is = 1.8e-14;
            const liveBc = (psu.enabled || fg.enabled) && juncV > 0.05 && evalDiodeIV(juncV, is, 1.05).current > 1e-5;
            const vf = liveBc ? juncV : solveDiodeDropAtCurrent(1e-3, is, 1.05);
            return { display: `${vf.toFixed(3)} V`, value: vf, unit: 'V', overRange: false, warning: liveWarning };
          }
        }
        return { display: 'OL', value: null, unit: 'V', overRange: true, warning: liveWarning };
      }
    }
  }

  return { display: 'OL', value: null, unit: '', overRange: true, warning: liveWarning };
}

/**
 * Main entry point: runs DC operating point + Transient waveform simulation,
 * updates virtual NI myRIO telemetry, DMM reading, CRO waveforms, and diagnostics.
 */
export function runCircuitSimulation(params: {
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  myrio: MyRioState;
  splitRails?: boolean;
}): SimulationResult {
  const { components, wires, psu, fg, dmm, scope, myrio, splitRails = false } = params;
  const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY, [], splitRails);
  const diagnostics: SimulationDiagnostic[] = [];

  const useAmmeterShunt =
    (dmm.mode === 'DCA' || dmm.mode === 'ACA') && dmm.redProbe !== null && dmm.blackProbe !== null;
  const ammeterShunt = useAmmeterShunt
    ? {
        nRed: conn.getNodeForHole(dmm.redProbe!),
        nBlk: conn.getNodeForHole(dmm.blackProbe!),
      }
    : null;

  // Pass 1: DC operating point (to read sensor voltages for virtual myRIO feedback)
  let dcStep = solveCircuitStep({
    components,
    conn,
    psu,
    fg,
    myrio,
    tSec: 0,
    dtSec: null,
    myrioDio0Voltage: 0,
    ammeterShunt,
  });

  // Evaluate virtual NI myRIO-1900 telemetry & feedback
  let myrioTelemetry: MyRioTelemetry = {
    ai0Voltage: 0,
    ai0Adc12Bit: 0,
    ai1Voltage: 0,
    pwmDutyPercent: 0,
    ledBrightnessLabel: 'OFF',
    tempC: 25,
    buzzerOn: false,
    btMessage: 'Idle',
  };

  const myrioComp = components.find((c) => c.type === 'myrio');
  if (myrioComp && psu.enabled && myrioComp.props.faultMode !== 'open') {
    const pins = getComponentPinHoles(myrioComp, COMPONENT_LIBRARY.myrio);
    const nAi0 = conn.getNodeForHole(pins['ai0']);
    const nAi1 = conn.getNodeForHole(pins['ai1']);
    const nGnd = conn.getNodeForHole(pins['gnd']);
    const vGnd = dcStep.nodeVoltages[nGnd] ?? 0;
    const vAi0 = Math.max(0, Math.min(5, (dcStep.nodeVoltages[nAi0] ?? 0) - vGnd));
    const vAi1 = Math.max(0, Math.min(5, (dcStep.nodeVoltages[nAi1] ?? 0) - vGnd));
    const adc12 = Math.round((vAi0 / 5.0) * 4095);

    if (myrio.mode === 'ldr_pwm') {
      const duty = Math.max(10, Math.min(92, Math.round(100 - (vAi0 / 5.0) * 95)));
      const dio0V = (duty / 100) * 5.0;
      const ledLabel =
        duty >= 75 ? 'Maximum' : duty >= 55 ? 'High' : duty >= 35 ? 'Medium' : duty >= 20 ? 'Low' : 'Very Dim';
      myrioTelemetry = {
        ai0Voltage: vAi0,
        ai0Adc12Bit: adc12,
        ai1Voltage: vAi1,
        pwmDutyPercent: duty,
        ledBrightnessLabel: ledLabel,
        tempC: 25,
        buzzerOn: false,
        btMessage: `PWM ${duty}%`,
      };
      dcStep = solveCircuitStep({
        components,
        conn,
        psu,
        fg,
        myrio,
        tSec: 0,
        dtSec: null,
        myrioDio0Voltage: dio0V,
        ammeterShunt,
      });
    } else {
      const tempC = vAi0 * 100;
      const alert = tempC >= myrio.thresholdTempC;
      const dio0V = alert ? 5.0 : 0.0;
      myrioTelemetry = {
        ai0Voltage: vAi0,
        ai0Adc12Bit: adc12,
        ai1Voltage: vAi1,
        pwmDutyPercent: alert ? 100 : 0,
        ledBrightnessLabel: alert ? 'ALERT' : 'Normal',
        tempC,
        buzzerOn: alert,
        btMessage: alert ? 'HIGH TEMPERATURE ALERT' : 'Temperature Normal',
      };
      dcStep = solveCircuitStep({
        components,
        conn,
        psu,
        fg,
        myrio,
        tSec: 0,
        dtSec: null,
        myrioDio0Voltage: dio0V,
        ammeterShunt,
      });
    }
  }

  // Build holeVoltages map
  const nodeVoltagesObj: Record<number, number> = {};
  dcStep.nodeVoltages.forEach((v, idx) => {
    nodeVoltagesObj[idx] = v;
  });

  const holeVoltages: Record<HoleId, number> = {};
  for (const [h, nodeId] of Object.entries(conn.holeToNode)) {
    holeVoltages[h] = dcStep.nodeVoltages[nodeId] ?? 0;
  }

  // Determine if transient analysis is needed (AC transformer, Function Generator, or active NE555 timer)
  const hasPeriodicSource =
    (psu.acTransformerEnabled && components.some((c) => c.type === 'ac_transformer' && c.props.faultMode !== 'open')) ||
    (fg.enabled && components.some((c) => c.type === 'func_gen_tap' && c.props.faultMode !== 'open'));
  const hasTimer555 =
    components.some((c) => c.type === 'ic_555' && c.props.faultMode !== 'open');
  const hasAcSource = hasPeriodicSource || hasTimer555;

  const activeFreq =
    fg.enabled && components.some((c) => c.type === 'func_gen_tap')
      ? fg.frequency
      : psu.acFrequency;

  const numDisplaySamples = 160;
  const scopeWindowSec = Math.max(1e-4, 10 * (scope.timePerDivMs / 1000));
  const statsCycles = 2;
  const statsPeriodSec = hasPeriodicSource ? statsCycles / Math.max(1, activeFreq) : scopeWindowSec;
  const exactCycleSamples = hasPeriodicSource
    ? Math.max(96, Math.round(statsPeriodSec / Math.max(1e-7, scopeWindowSec / 180)))
    : hasTimer555
      ? 240
      : 160;
  const dtSec = hasAcSource ? statsPeriodSec / exactCycleSamples : scopeWindowSec / 220;
  const totalCaptureSec = hasAcSource ? Math.max(statsPeriodSec, scopeWindowSec * 1.5) : scopeWindowSec;
  const captureSteps = Math.max(exactCycleSamples, Math.round(totalCaptureSec / dtSec));

  const timesMs: number[] = [];
  const ch1Samples: number[] = [];
  const ch2Samples: number[] = [];

  const nCh1 = scope.ch1Probe ? conn.getNodeForHole(scope.ch1Probe) : 0;
  const nCh2 = scope.ch2Probe ? conn.getNodeForHole(scope.ch2Probe) : 0;
  const nDmmRed = dmm.redProbe ? conn.getNodeForHole(dmm.redProbe) : 0;
  const nDmmBlk = dmm.blackProbe ? conn.getNodeForHole(dmm.blackProbe) : 0;

  let ch1StatsArr: number[] = [];
  let ch2StatsArr: number[] = [];
  let dmmAcDiffArr: number[] = [];

  let detectedTimerFreq = 0;

  if (hasAcSource) {
    const tState: TransientState = {
      capVoltages: new Map(),
      indCurrents: new Map(),
      timerLatches: new Map(),
    };
    const warmupSteps = 64;
    let prevSol: number[] | undefined = undefined;
    const rawTimes: number[] = [];
    const rawCh1: number[] = [];
    const rawCh2: number[] = [];
    const rawDmmDiff: number[] = [];
    const timerOutTrace: number[] = [];

    for (let s = -warmupSteps; s < captureSteps; s++) {
      const t = (s + warmupSteps) * dtSec;
      const stepRes = solveCircuitStep({
        components,
        conn,
        psu,
        fg,
        myrio,
        tSec: t,
        dtSec,
        transientState: tState,
        prevSolution: prevSol,
        myrioDio0Voltage: myrioTelemetry.buzzerOn ? 5 : (myrioTelemetry.pwmDutyPercent / 100) * 5,
        ammeterShunt,
      });
      prevSol = stepRes.nodeVoltages.slice(1);

      for (const comp of components) {
        const def = COMPONENT_LIBRARY[comp.type];
        if (!def) continue;
        const pins = getComponentPinHoles(comp, def);
        if (comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic') {
          const nA = conn.getNodeForHole(comp.type === 'capacitor_electrolytic' ? pins['pos'] : pins['p1']);
          const nB = conn.getNodeForHole(comp.type === 'capacitor_electrolytic' ? pins['neg'] : pins['p2']);
          tState.capVoltages.set(comp.id, (stepRes.nodeVoltages[nA] ?? 0) - (stepRes.nodeVoltages[nB] ?? 0));
        } else if (comp.type === 'inductor') {
          const nA = conn.getNodeForHole(pins['p1']);
          const nB = conn.getNodeForHole(pins['p2']);
          const vL = (stepRes.nodeVoltages[nA] ?? 0) - (stepRes.nodeVoltages[nB] ?? 0);
          const prevI = tState.indCurrents.get(comp.id) ?? 0;
          tState.indCurrents.set(comp.id, prevI + (dtSec / Math.max(1e-9, comp.props.inductance ?? 10e-3)) * vL);
        } else if (comp.type === 'ic_555' && comp.props.faultMode !== 'open') {
          const vGnd = stepRes.nodeVoltages[conn.getNodeForHole(pins['p1'])] ?? 0;
          const vcc = (stepRes.nodeVoltages[conn.getNodeForHole(pins['p8'])] ?? 0) - vGnd;
          const vCtrl = Math.max(0.5, (stepRes.nodeVoltages[conn.getNodeForHole(pins['p5'])] ?? 0) - vGnd);
          const vUpper = vCtrl;
          const vLower = 0.5 * vCtrl;
          const vTrig = (stepRes.nodeVoltages[conn.getNodeForHole(pins['p2'])] ?? 0) - vGnd;
          const vThres = (stepRes.nodeVoltages[conn.getNodeForHole(pins['p6'])] ?? 0) - vGnd;
          const nReset = conn.getNodeForHole(pins['p4']);
          const resetConn = nReset === 0 || (stepRes.nodeExternalConnections.get(nReset) ?? 0) > 0;
          const resetLow = resetConn && (stepRes.nodeVoltages[nReset] ?? 0) - vGnd < 0.7;
          const prevQ = tState.timerLatches.get(comp.id) ?? (vTrig < vLower || vThres < vUpper);
          let nextQ = prevQ;
          if (vcc <= 3.0 || resetLow) nextQ = false;
          else if (vTrig < vLower) nextQ = true;
          else if (vThres >= vUpper) nextQ = false;
          tState.timerLatches.set(comp.id, nextQ);
        }
      }

      if (s >= 0) {
        rawTimes.push(s * dtSec);
        rawCh1.push(scope.ch1Probe ? stepRes.nodeVoltages[nCh1] ?? 0 : 0);
        rawCh2.push(scope.ch2Probe ? stepRes.nodeVoltages[nCh2] ?? 0 : 0);
        rawDmmDiff.push(
          dmm.redProbe && dmm.blackProbe
            ? (stepRes.nodeVoltages[nDmmRed] ?? 0) - (stepRes.nodeVoltages[nDmmBlk] ?? 0)
            : 0
        );
        if (hasTimer555 && !hasPeriodicSource) {
          const tComp = components.find((c) => c.type === 'ic_555' && c.props.faultMode !== 'open')!;
          const tPins = getComponentPinHoles(tComp, COMPONENT_LIBRARY.ic_555);
          timerOutTrace.push(stepRes.nodeVoltages[conn.getNodeForHole(tPins['p3'])] ?? 0);
        }
      }
    }

    if (hasTimer555 && !hasPeriodicSource && timerOutTrace.length > 10) {
      const midV = 0.5 * (Math.max(...timerOutTrace) + Math.min(...timerOutTrace));
      const rises: number[] = [];
      for (let i = 1; i < timerOutTrace.length; i++) {
        if (timerOutTrace[i - 1] < midV && timerOutTrace[i] >= midV) {
          rises.push(i * dtSec);
        }
      }
      if (rises.length >= 2) {
        const avgPeriod = (rises[rises.length - 1] - rises[0]) / (rises.length - 1);
        if (avgPeriod > 1e-7) detectedTimerFreq = 1 / avgPeriod;
      }
    }

    // Extract exact integer-cycle slice (exact dtSec subdivision) for accurate Vdc, Vac_rms, Ripple, and Phase Shift
    ch1StatsArr = rawCh1.slice(0, exactCycleSamples);
    ch2StatsArr = rawCh2.slice(0, exactCycleSamples);
    dmmAcDiffArr = rawDmmDiff.slice(0, exactCycleSamples);

    // Trigger-align display window on CH1 (or CH2 if CH1 unprobed) rising edge
    const trigArr = scope.ch1Probe ? rawCh1 : rawCh2;
    const trigAvg = trigArr.reduce((a, b) => a + b, 0) / Math.max(1, trigArr.length);
    const trigTarget = scope.triggerLevel !== 0 ? scope.triggerLevel : trigAvg;
    let trigIdx = 0;
    const maxTrigIdx = Math.max(0, rawTimes.length - Math.ceil(scopeWindowSec / dtSec) - 1);
    for (let i = 1; i <= maxTrigIdx; i++) {
      if (trigArr[i - 1] < trigTarget && trigArr[i] >= trigTarget) {
        trigIdx = i;
        break;
      }
    }

    // Resample scopeWindowSec into numDisplaySamples starting from trigIdx
    const tStart = rawTimes[trigIdx] ?? 0;
    for (let i = 0; i < numDisplaySamples; i++) {
      const tLocal = (i / (numDisplaySamples - 1)) * scopeWindowSec;
      const targetT = tStart + tLocal;
      const fIdx = Math.min(rawTimes.length - 1, Math.max(0, targetT / dtSec));
      const lo = Math.floor(fIdx);
      const hi = Math.min(rawTimes.length - 1, lo + 1);
      const frac = fIdx - lo;
      timesMs.push(tLocal * 1000);
      ch1Samples.push(rawCh1[lo] + frac * (rawCh1[hi] - rawCh1[lo]));
      ch2Samples.push(rawCh2[lo] + frac * (rawCh2[hi] - rawCh2[lo]));
    }
  } else {
    const v1 = scope.ch1Probe ? dcStep.nodeVoltages[nCh1] ?? 0 : 0;
    const v2 = scope.ch2Probe ? dcStep.nodeVoltages[nCh2] ?? 0 : 0;
    for (let s = 0; s < numDisplaySamples; s++) {
      timesMs.push((s / (numDisplaySamples - 1)) * scopeWindowSec * 1000);
      ch1Samples.push(v1);
      ch2Samples.push(v2);
    }
    ch1StatsArr = ch1Samples;
    ch2StatsArr = ch2Samples;
  }

  // Compute waveform statistics over exact integer cycles
  const calcStats = (arr: number[]) => {
    if (arr.length === 0) return { vpp: 0, vdc: 0, vacRms: 0, totalRms: 0 };
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    let sqSum = 0;
    for (const v of arr) {
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
      sqSum += v * v;
    }
    const vdc = sum / arr.length;
    let acSq = 0;
    for (const v of arr) {
      const d = v - vdc;
      acSq += d * d;
    }
    return {
      vpp: max - min,
      vdc,
      vacRms: Math.sqrt(acSq / arr.length),
      totalRms: Math.sqrt(sqSum / arr.length),
    };
  };

  const st1 = calcStats(ch1StatsArr);
  const st2 = calcStats(ch2StatsArr);
  const stDmm = calcStats(dmmAcDiffArr);

  // Estimate phase shift between CH1 and CH2 over exact integer cycles
  let phaseShiftDeg = 0;
  let lissajousY1 = 0;
  let lissajousY2 = st2.vpp / 2;
  if (hasAcSource && st1.vpp > 0.05 && st2.vpp > 0.05) {
    const yAtZero: number[] = [];
    for (let i = 1; i < ch1StatsArr.length; i++) {
      const a = ch1StatsArr[i - 1] - st1.vdc;
      const b = ch1StatsArr[i] - st1.vdc;
      if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) {
        const frac = Math.abs(b - a) > 1e-9 ? Math.abs(a) / Math.abs(b - a) : 0.5;
        const yInterp =
          ch2StatsArr[i - 1] - st2.vdc + frac * (ch2StatsArr[i] - ch2StatsArr[i - 1]);
        yAtZero.push(Math.abs(yInterp));
      }
    }
    if (yAtZero.length > 0 && lissajousY2 > 1e-6) {
      lissajousY1 = yAtZero.reduce((a, b) => a + b, 0) / yAtZero.length;
      const ratio = Math.max(0, Math.min(1, lissajousY1 / lissajousY2));
      const baseDeg = (Math.asin(ratio) * 180) / Math.PI;
      // Use cross-correlation sign to distinguish in-phase/quadrature (0..90) from anti-phase (90..180)
      let corr = 0;
      for (let i = 0; i < ch1StatsArr.length; i++) {
        corr += (ch1StatsArr[i] - st1.vdc) * (ch2StatsArr[i] - st2.vdc);
      }
      phaseShiftDeg = corr < 0 ? 180 - baseDeg : baseDeg;
    }
  }

  const scopeData: ScopeWaveformData = {
    timesMs,
    ch1: ch1Samples,
    ch2: ch2Samples,
    ch1Vpp: st1.vpp,
    ch2Vpp: st2.vpp,
    ch1Vdc: st1.vdc,
    ch1VacRms: st1.vacRms,
    ch2Vdc: st2.vdc,
    ch2VacRms: st2.vacRms,
    frequencyHz: hasPeriodicSource ? activeFreq : detectedTimerFreq,
    periodMs:
      hasPeriodicSource && activeFreq > 0
        ? 1000 / activeFreq
        : detectedTimerFreq > 0
          ? 1000 / detectedTimerFreq
          : 0,
    phaseShiftDeg,
    lissajousY1,
    lissajousY2,
  };

  // Compute per-component branch currents, power, and diagnostic checks
  const compResults: Record<string, ComponentSimResult> = {};
  let psuACurrent = 0;
  let psuBCurrent = 0;

  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    const pinVoltages: Record<string, number> = {};
    for (const [pid, h] of Object.entries(pins)) {
      pinVoltages[pid] = dcStep.nodeVoltages[conn.getNodeForHole(h)] ?? 0;
    }

    let current = 0;
    let power = 0;
    let ledBrightness: number | undefined;
    let buzzerOn: boolean | undefined;
    let region: string | undefined;
    const fm = comp.props.faultMode ?? 'normal';

    if (comp.type === 'resistor' || comp.type === 'variable_resistor' || comp.type === 'lamp') {
      const r = fm === 'open' ? 1e9 : fm === 'short' ? 0.01 : Math.max(0.01, comp.props.resistance ?? 1000);
      const dv = pinVoltages['p1'] - pinVoltages['p2'];
      current = dv / r;
      power = Math.abs(dv * current);
    } else if (comp.type === 'potentiometer') {
      if (fm !== 'open') {
        const rTot = Math.max(1, comp.props.resistance ?? 10000);
        const w = Math.max(0.01, Math.min(0.99, comp.props.wiper ?? DEFAULT_POTENTIOMETER_WIPER));
        const i1 = (pinVoltages['p1'] - pinVoltages['wiper']) / (rTot * w);
        const i2 = (pinVoltages['wiper'] - pinVoltages['p2']) / (rTot * (1 - w));
        current = Math.abs(i1) >= Math.abs(i2) ? i1 : i2;
        power = i1 * i1 * (rTot * w) + i2 * i2 * (rTot * (1 - w));
      }
    } else if (comp.type === 'buzzer') {
      const r = fm === 'open' ? 1e9 : fm === 'short' ? 0.01 : Math.max(1, comp.props.resistance ?? 250);
      const dv = pinVoltages['pos'] - pinVoltages['neg'];
      current = dv / r;
      power = Math.abs(dv * current);
      buzzerOn = fm === 'normal' && dv > 2.2;
    } else if (comp.type === 'ldr') {
      const r = fm === 'open' ? 1e9 : fm === 'short' ? 0.1 : getLdrResistance(comp.props.illumination ?? 50);
      const dv = pinVoltages['p1'] - pinVoltages['p2'];
      current = dv / r;
      power = Math.abs(dv * current);
    } else if (comp.type === 'thermistor_ntc') {
      const r = fm === 'open' ? 1e9 : fm === 'short' ? 0.1 : getNtcResistance(comp.props.temperature ?? 25);
      const dv = pinVoltages['p1'] - pinVoltages['p2'];
      current = dv / r;
      power = Math.abs(dv * current);
    } else if (comp.type === 'diode_si' || comp.type === 'diode_zener' || comp.type === 'led' || comp.type === 'photodiode') {
      const rev = fm === 'reversed';
      const vA = rev ? pinVoltages['cathode'] : pinVoltages['anode'];
      const vK = rev ? pinVoltages['anode'] : pinVoltages['cathode'];
      const vd = vA - vK;
      if (fm === 'open') {
        current = vd * 1e-10;
      } else if (fm === 'short') {
        current = vd / 0.1;
      } else {
        const ledP = comp.type === 'led' ? getLedDiodeParams(comp.props.ledColor) : null;
        const ev = evalDiodeIV(
          vd,
          ledP ? ledP.is : 2e-12,
          ledP ? ledP.nFactor : 1.25,
          comp.type === 'diode_zener' ? comp.props.vz ?? 4.7 : undefined
        );
        current = ev.current;
      }
      power = Math.abs(vd * current);
      if (comp.type === 'led') {
        ledBrightness = fm === 'open' ? 0 : Math.max(0, Math.min(1, current / 0.015));
        if (current > 0.03) {
          diagnostics.push({
            id: `overcurrent-${comp.id}`,
            severity: 'warning',
            title: `Excessive LED current on ${comp.label}`,
            message: `${formatCurrent(current)} exceeds 30 mA safe rating. Add a 220 Ω series resistor.`,
            componentId: comp.id,
          });
        }
      }
      if (comp.type === 'diode_zener' && power > 0.5) {
        diagnostics.push({
          id: `zener-power-${comp.id}`,
          severity: 'warning',
          title: `Zener ${comp.label} power dissipation high`,
          message: `Dissipating ${(power * 1000).toFixed(0)} mW (> 500 mW limit). Check series resistor Rs.`,
          componentId: comp.id,
        });
      }
    } else if (comp.type === 'capacitor_electrolytic' || comp.type === 'capacitor_ceramic') {
      const pA = comp.type === 'capacitor_electrolytic' ? pinVoltages['pos'] : pinVoltages['p1'];
      const pB = comp.type === 'capacitor_electrolytic' ? pinVoltages['neg'] : pinVoltages['p2'];
      const vCap = pA - pB;
      if (fm === 'short') {
        current = vCap / 0.05;
      } else if (fm === 'leaky') {
        current = vCap / 1000;
      }
      if (comp.type === 'capacitor_electrolytic' && vCap < -0.5) {
        diagnostics.push({
          id: `cap-polarity-${comp.id}`,
          severity: 'error',
          title: `Reversed Electrolytic Capacitor (${comp.label})`,
          message: `Electrolytic capacitor ${comp.label} is reverse-biased (${vCap.toFixed(2)} V). Flip polarity immediately to avoid damage.`,
          componentId: comp.id,
        });
      }
    } else if (comp.type === 'inductor') {
      const dv = pinVoltages['p1'] - pinVoltages['p2'];
      current = fm === 'open' ? dv * 1e-10 : dv / (fm === 'short' ? 0.05 : 0.5);
      power = Math.abs(dv * current);
    } else if (comp.type === 'bjt_npn' || comp.type === 'bjt_pnp') {
      const pol = comp.type === 'bjt_npn' ? 1 : -1;
      const vC = fm === 'swapped_bc' ? pinVoltages['b'] : pinVoltages['c'];
      const vB = fm === 'swapped_bc' ? pinVoltages['c'] : pinVoltages['b'];
      const vE = pinVoltages['e'];
      const vbe = pol * (vB - vE);
      const vce = pol * (vC - vE);
      let ic = 0;
      let ib = 0;
      if (fm === 'open' || fm === 'open_base') {
        ic = (vC - vE) * 1e-9;
        ib = 0;
        region = 'Fault (Open)';
      } else if (fm === 'short') {
        ic = (vC - vE) / 0.2;
        ib = (vB - vE) / 0.2;
        region = 'Fault (Short)';
      } else if (fm === 'open_collector') {
        const dBE = evalDiodeIV(vbe, 1e-14, 1.05);
        ib = pol * dBE.current;
        ic = 0;
        region = 'Fault (Open C)';
      } else if (fm === 'open_emitter') {
        ib = 0;
        ic = 0;
        region = 'Fault (Open E)';
      } else {
        const em = evalBjtEbersMoll(vbe, pol * (vB - vC), vce, comp.props.beta ?? 110);
        ic = em.iCMag;
        ib = em.iBMag;
        region = vbe < 0.45 ? 'Cutoff' : vce < 0.35 ? 'Saturation' : 'Active';
        if (ib > 200e-6) {
          diagnostics.push({
            id: `bjt-ib-${comp.id}`,
            severity: 'warning',
            title: `High Base Current on ${comp.label}`,
            message: `IB = ${formatCurrent(ib)} (> 200 µA lab limit). Verify RB = 100 kΩ is in series.`,
            componentId: comp.id,
          });
        }
      }
      current = ic;
      power = Math.abs(vce * ic);
      compResults[comp.id] = {
        componentId: comp.id,
        pinVoltages,
        current: ic,
        power,
        region,
        extra: { ib, ic, vbe, vce },
      };
      continue;
    } else if (comp.type === 'jfet_n') {
      const vgs = pinVoltages['g'] - pinVoltages['s'];
      const vds = pinVoltages['d'] - pinVoltages['s'];
      let id = 0;
      if (fm === 'open') {
        region = 'Fault (Open)';
      } else if (fm === 'short') {
        id = vds / 0.2;
        region = 'Fault (Short)';
      } else {
        const resJ = evalJfetChannel(vgs, vds, comp.props.idss ?? 0.01, comp.props.vp ?? -4.0);
        id = resJ.id;
        region = resJ.region;
        if (vgs > 0.3) {
          diagnostics.push({
            id: `jfet-vgs-${comp.id}`,
            severity: 'warning',
            title: `Positive Gate Bias on N-JFET (${comp.label})`,
            message: `VGS = +${vgs.toFixed(2)} V. N-channel JFET BFW10 requires negative gate bias (VGS ≤ 0 V).`,
            componentId: comp.id,
          });
        }
      }
      current = id;
      power = Math.abs(vds * id);
      compResults[comp.id] = {
        componentId: comp.id,
        pinVoltages,
        current: id,
        power,
        region,
        extra: { vgs, vds, id },
      };
      continue;
    } else if (comp.type === 'mosfet_n') {
      const vgs = pinVoltages['g'] - pinVoltages['s'];
      const vds = pinVoltages['d'] - pinVoltages['s'];
      let id = 0;
      if (fm === 'open') {
        region = 'Fault (Open)';
      } else if (fm === 'short') {
        id = vds / 0.2;
        region = 'Fault (Short)';
      } else {
        const resM = evalMosfetChannel(vgs, vds, comp.props.vth ?? 2.0);
        id = resM.id;
        region = resM.region;
      }
      current = id;
      power = Math.abs(vds * id);
      compResults[comp.id] = {
        componentId: comp.id,
        pinVoltages,
        current: id,
        power,
        region,
        extra: { vgs, vds, id },
      };
      continue;
    } else if (comp.type === 'opamp_741' || comp.type === 'opamp_358') {
      const vp = comp.type === 'opamp_741' ? pinVoltages['p7'] : pinVoltages['p8'];
      const vn = pinVoltages['p4'];
      const vo = comp.type === 'opamp_741' ? pinVoltages['p6'] : pinVoltages['p1'];
      if (psu.enabled && vp - vn < 2) {
        diagnostics.push({
          id: `opamp-rails-${comp.id}`,
          severity: 'error',
          title: `${def.shortName} (${comp.label}) Power Rails Missing`,
          message: `Check positive and negative power rails (currently V+=${vp.toFixed(1)}V, V−=${vn.toFixed(1)}V).`,
          componentId: comp.id,
        });
      } else if (Math.abs(vo) >= Math.abs(vp) - 1.6 && vp > 5) {
        diagnostics.push({
          id: `opamp-sat-${comp.id}`,
          severity: 'info',
          title: `${def.shortName} (${comp.label}) Output Saturated`,
          message: `Output Vo = ${vo.toFixed(2)} V is clipped at ±Vsat. Reduce input amplitude.`,
          componentId: comp.id,
        });
      }
    } else if (comp.type === 'lm35') {
      const vSupply = pinVoltages['vcc'] - pinVoltages['gnd'];
      const vOut = pinVoltages['vout'] - pinVoltages['gnd'];
      current = vOut / 10;
      if (fm === 'open' || vSupply < 4.0) {
        diagnostics.push({
          id: `lm35-supply-${comp.id}`,
          severity: 'warning',
          title: `LM35 (${comp.label}) Under-Voltage / Unpowered`,
          message: `LM35 requires VCC ≥ 4.0 V relative to GND (currently ${vSupply.toFixed(2)} V). Output Vout forced to 0 V.`,
          componentId: comp.id,
        });
      }
    } else if (comp.type === 'hc05') {
      const dv = pinVoltages['vcc'] - pinVoltages['gnd'];
      current = fm === 'open' ? 0 : dv / 250;
      power = Math.abs(dv * current);
    } else if (comp.type === 'dc_supply_tap') {
      current = dcStep.vsCurrents.get(comp.id) ?? 0;
      if ((comp.props.channel ?? 'A') === 'A') psuACurrent += Math.abs(current);
      if (comp.props.channel === 'B') psuBCurrent += Math.abs(current);
      if (Math.abs(current) > 1.5) {
        diagnostics.push({
          id: `short-${comp.id}`,
          severity: 'error',
          title: 'Short Circuit Detected on Power Supply',
          message: `Supply current (${formatCurrent(current)}) exceeds current limit. Check for direct +V to GND shorts.`,
          componentId: comp.id,
        });
      }
    } else if (comp.type === 'battery' || comp.type === 'func_gen_tap') {
      current = dcStep.vsCurrents.get(comp.id) ?? 0;
    } else if (comp.type === 'ac_transformer') {
      current = dcStep.vsCurrents.get(`${comp.id}:top`) ?? 0;
    }

    compResults[comp.id] = {
      componentId: comp.id,
      pinVoltages,
      current,
      power,
      ledBrightness,
      buzzerOn,
      region,
    };
  }

  // Approximate wire currents from connected components for animated current flow visualization
  const wireCurrents: Record<string, number> = {};
  for (const w of wires) {
    const nFrom = conn.getNodeForHole(w.from);
    const nTo = conn.getNodeForHole(w.to);
    let maxI = 0;
    for (const comp of components) {
      const def = COMPONENT_LIBRARY[comp.type];
      if (!def) continue;
      const pins = getComponentPinHoles(comp, def);
      const pinNodes = Object.values(pins).map((h) => conn.getNodeForHole(h));
      if (pinNodes.includes(nFrom) || pinNodes.includes(nTo)) {
        const ci = compResults[comp.id]?.current ?? 0;
        if (Math.abs(ci) > Math.abs(maxI)) maxI = ci;
      }
    }
    wireCurrents[w.id] = maxI;
  }

  // Part 2: Dedicated GND pin & live-supply-to-GND diagnostics
  diagnostics.push(...getGroundDiagnostics(components, wires, conn));

  // Check for missing ground reference when components exist
  if (
    components.length > 0 &&
    !components.some(
      (c) =>
        (c.type === 'ground' && c.props.faultMode !== 'open') ||
        c.type === 'dc_supply_tap' ||
        c.type === 'ac_transformer' ||
        c.type === 'func_gen_tap' ||
        c.type === 'myrio'
    )
  ) {
    diagnostics.push({
      id: 'no-ground',
      severity: 'info',
      title: 'No Ground Reference Placed',
      message: 'Add a Ground (0 V) terminal or connect to a bench power supply return for nodal voltages.',
    });
  }

  if (!dcStep.converged && components.length > 0) {
    diagnostics.push({
      id: 'convergence',
      severity: 'warning',
      title: 'Solver Convergence Notice',
      message: 'Nonlinear solver reached iteration limit. Verify there are no floating nodes or conflicting voltage sources.',
    });
  }

  const dmmAcRmsVoltage = hasAcSource ? stDmm.vacRms : 0;
  const dmmAcRmsCurrent = hasAcSource && useAmmeterShunt ? stDmm.totalRms / 0.1 : 0;
  const dmmReading = computeDmmReading(
    dmm,
    components,
    conn,
    dcStep.nodeVoltages,
    dcStep.nodeExternalConnections,
    dmmAcRmsVoltage,
    dmmAcRmsCurrent,
    psu,
    fg
  );

  return {
    converged: dcStep.converged,
    iterations: dcStep.iterations,
    timestamp: Date.now(),
    nodeVoltages: nodeVoltagesObj,
    holeVoltages,
    holeToNode: conn.holeToNode,
    components: compResults,
    wireCurrents,
    psuACurrent,
    psuBCurrent,
    dmm: dmmReading,
    scope: scopeData,
    myrio: myrioTelemetry,
    diagnostics,
  };
}
