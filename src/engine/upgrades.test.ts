import { describe, expect, it } from 'vitest';
import { EXPERIMENTS } from '../data/experiments';
import {
  buildConnectionGuide,
  diffCircuitAgainstPreset,
  evaluateReplicateStep,
} from './connectionGuide';
import { generateExamSheetHtml } from './examSheet';
import { buildComponentExplanation, buildWireExplanation } from './explanations';
import {
  GND_BLOCK_MESSAGE,
  GND_WIRE_COLOR,
  validateWireConnection,
} from './gnd';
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
const BASE_DMM: DmmState = { mode: 'DCV', redProbe: null, blackProbe: null, range: 'AUTO' };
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

describe('Part 2 — GND Pins Are GND Only', () => {
  it('blocks wiring a live +V supply into a GND terminal with the exact required message', () => {
    const components: PlacedComponent[] = [
      { id: 'v1', type: 'dc_supply_tap', label: 'Vs', col: 10, row: 2, rotation: 0, props: { channel: 'A' } },
      { id: 'g1', type: 'ground', label: 'GND', col: 20, row: 2, rotation: 0, props: {} },
    ];
    // c10r3 is dc_supply_tap pos (+V), c20r3 is ground pin
    const res = validateWireConnection('c10r3', 'c20r3', '#ef4444', components, []);
    expect(res.allowed).toBe(false);
    expect(res.errorMessage).toBe(GND_BLOCK_MESSAGE);
  });

  it('blocks wiring a positive power rail into a negative GND power rail', () => {
    const res = validateWireConnection('rail:top+:10', 'rail:top-:10', '#ef4444', [], []);
    expect(res.allowed).toBe(false);
    expect(res.errorMessage).toBe(GND_BLOCK_MESSAGE);
  });

  it('allows GND-to-GND ties and enforces Black wire colour', () => {
    const components: PlacedComponent[] = [
      { id: 'g1', type: 'ground', label: 'GND', col: 20, row: 2, rotation: 0, props: {} },
      { id: 's1', type: 'lm35', label: 'LM35', col: 30, row: 2, rotation: 0, props: { temperature: 30 } },
    ];
    // LM35 pin 3 (gnd) is at c32r2; tie to GND at c20r3 with red requested -> allowed & forced black
    const res = validateWireConnection('c32r3', 'c20r3', '#ef4444', components, []);
    expect(res.allowed).toBe(true);
    expect(res.isGroundWire).toBe(true);
    expect(res.enforcedColor).toBe(GND_WIRE_COLOR);
  });

  it('prevents non-ground signal wires from using Black colour', () => {
    const components: PlacedComponent[] = [
      { id: 'r1', type: 'resistor', label: 'R1', col: 10, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'r2', type: 'resistor', label: 'R2', col: 20, row: 2, rotation: 0, props: { resistance: 1000 } },
    ];
    const res = validateWireConnection('c14r3', 'c20r3', GND_WIRE_COLOR, components, []);
    expect(res.allowed).toBe(true);
    expect(res.isGroundWire).toBe(false);
    expect(res.enforcedColor).not.toBe(GND_WIRE_COLOR);
  });

  it('emits warning diagnostic when a required GND pin (LM35 / NE555) is not connected to GND', () => {
    const components: PlacedComponent[] = [
      { id: 'u1', type: 'ic_555', label: 'U1', col: 25, row: 4, rotation: 0, props: {} },
      { id: 's1', type: 'lm35', label: 'LM35', col: 15, row: 2, rotation: 0, props: { temperature: 25 } },
    ];
    const sim = runCircuitSimulation({
      components,
      wires: [],
      psu: BASE_PSU,
      fg: BASE_FG,
      dmm: BASE_DMM,
      scope: BASE_SCOPE,
      myrio: BASE_MYRIO,
    });
    expect(sim.diagnostics.some((d) => d.id.includes('gnd-missing-u1'))).toBe(true);
    expect(sim.diagnostics.some((d) => d.id.includes('gnd-missing-s1'))).toBe(true);
  });
});

describe('Part 3 — Connection Guide, Replicate Mode & Exam Sheet for all 13 Experiments', () => {
  it('generates valid connection guides for all 13 CBIT experiments and reproduces each preset netlist', () => {
    expect(EXPERIMENTS.length).toBe(13);

    for (const exp of EXPERIMENTS) {
      const guide = buildConnectionGuide(exp, false);
      expect(guide.length).toBeGreaterThan(0);

      // Reconstruct circuit strictly from guide steps
      const builtComps: PlacedComponent[] = exp.preset.components.map((c) => ({ ...c }));
      const builtWires: Wire[] = guide
        .filter((s) => s.kind === 'wire' && s.fromHole && s.toHole)
        .map((s) => ({
          id: s.id,
          from: s.fromHole!,
          to: s.toHole!,
          color: s.wireColor ?? '#eab308',
        }));

      const diff = diffCircuitAgainstPreset(builtComps, builtWires, exp.preset);
      expect(diff.passed).toBe(true);
      expect(diff.missingComponents.length).toBe(0);
      expect(diff.missingConnections.length).toBe(0);
      expect(diff.extraConnections.length).toBe(0);
    }
  });

  it('Replicate Mode evaluates steps accurately and flags a wrong wire immediately', () => {
    const exp3 = EXPERIMENTS[2];
    const guide = buildConnectionGuide(exp3, false);
    const firstWireStep = guide.find((s) => s.kind === 'wire')!;
    expect(firstWireStep).toBeDefined();

    // Before wiring -> not done
    const before = evaluateReplicateStep(firstWireStep, exp3.preset.components, []);
    expect(before.done).toBe(false);

    // Wrong wire from target `fromHole` to an unrelated hole c55r0
    const wrongWire: Wire = {
      id: 'w-wrong',
      from: firstWireStep.fromHole!,
      to: 'c55r0',
      color: '#eab308',
    };
    const wrongEval = evaluateReplicateStep(firstWireStep, exp3.preset.components, [wrongWire]);
    expect(wrongEval.done).toBe(false);
    expect(wrongEval.wrongHint).toBeTruthy();

    // Correct wire -> done
    const rightWire: Wire = {
      id: 'w-right',
      from: firstWireStep.fromHole!,
      to: firstWireStep.toHole!,
      color: firstWireStep.wireColor ?? '#ef4444',
    };
    const rightEval = evaluateReplicateStep(firstWireStep, exp3.preset.components, [rightWire]);
    expect(rightEval.done).toBe(true);
  });

  it('Check my wiring identifies missing and extra connections precisely', () => {
    const exp3 = EXPERIMENTS[2];
    const partialWires = exp3.preset.wires.slice(1); // drop w1
    const withExtra: Wire[] = [
      ...partialWires,
      { id: 'w-extra', from: 'c50r0', to: 'c55r0', color: '#3b82f6' },
    ];
    const diff = diffCircuitAgainstPreset(exp3.preset.components, withExtra, exp3.preset);
    expect(diff.passed).toBe(false);
    expect(diff.missingConnections.length).toBe(1);
    expect(diff.extraConnections.length).toBe(1);
  });

  it('Exam Sheet HTML export matches preset components, wires, diagram, and expected readings', () => {
    const exp10 = EXPERIMENTS[9]; // IC 741 Inverting Amplifier
    const html = generateExamSheetHtml(exp10, false);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain(`Exp ${exp10.number}`);
    expect(html).toContain('<svg');
    expect(html).toContain('Wire Connection Table');
    expect(html).toContain('Expected Simulated Readings');
    for (const c of exp10.preset.components) {
      expect(html).toContain(c.label);
    }
  });
});

describe('Part 4 — Dynamic Hover Explanations for Wires & Components', () => {
  it('explains supply, ground return, and op-amp feedback wires dynamically from live simulation', () => {
    const exp10 = EXPERIMENTS[9]; // IC 741 Inverting Amp
    const sim = runCircuitSimulation({
      components: exp10.preset.components,
      wires: exp10.preset.wires,
      psu: { ...BASE_PSU, ...(exp10.preset.powerSupply ?? {}) },
      fg: { ...BASE_FG, ...(exp10.preset.funcGen ?? {}) },
      dmm: { ...BASE_DMM, ...(exp10.preset.dmm ?? {}) },
      scope: { ...BASE_SCOPE, ...(exp10.preset.scope ?? {}) },
      myrio: { ...BASE_MYRIO, ...(exp10.preset.myrio ?? {}) },
    });

    const roles = new Set<string>();
    for (const w of exp10.preset.wires) {
      const expl = buildWireExplanation(w, exp10.preset.components, exp10.preset.wires, sim);
      expect(expl.connectionText.length).toBeGreaterThan(10);
      expect(expl.howItWorks.length).toBeGreaterThan(30);
      expect(Number.isFinite(expl.voltageFrom)).toBe(true);
      expect(Number.isFinite(expl.current)).toBe(true);
      roles.add(expl.role);
    }
    expect(roles.has('Ground Return')).toBe(true);
    expect(roles.has('Supply')).toBe(true);
    expect(roles.has('Feedback')).toBe(true);
  });

  it('builds live component hover explanation with pin voltages, current, power, and region', () => {
    const exp8 = EXPERIMENTS[7]; // SL100 BJT CE
    const sim = runCircuitSimulation({
      components: exp8.preset.components,
      wires: exp8.preset.wires,
      psu: { ...BASE_PSU, ...(exp8.preset.powerSupply ?? {}) },
      fg: BASE_FG,
      dmm: BASE_DMM,
      scope: BASE_SCOPE,
      myrio: BASE_MYRIO,
    });
    const bjt = exp8.preset.components.find((c) => c.type === 'bjt_npn')!;
    const compExpl = buildComponentExplanation(bjt, exp8.preset.components, exp8.preset.wires, sim);
    expect(compExpl).not.toBeNull();
    expect(compExpl!.pins.length).toBe(3);
    expect(compExpl!.region).toBeTruthy();
    expect(compExpl!.liveSummary.length).toBeGreaterThan(10);
  });
});
