import { describe, expect, it } from 'vitest';
import { COMPONENT_LIBRARY } from '../data/components';
import { EXPERIMENTS } from '../data/experiments';
import { EXPERIMENT_QUIZZES } from '../data/quizzes';
import { generateUniqueComponentLabel, useLabStore } from '../store/labStore';
import {
  buildBreadboardConnectivity,
  clampComponentAnchor,
  findComponentOverlap,
  getComponentPinHoles,
  isWithinBoardBounds,
} from './breadboard';
import { CHALLENGES } from './verifier';
import { DEFAULT_EXPLORER_PARAMS, ExplorerDeviceId, runExplorerSweep } from './explorer';
import { buildFaultPreset, FAULT_SCENARIOS, gradeFaultDiagnosis } from './faultLab';
import { computeNotebookCalculations, createNotebookSnapshot } from './notebook';
import {
  analyzeWeakAreas,
  computePracticeStreak,
  createDefaultProgress,
  evaluatePracticalExam,
  PRACTICAL_EXAM_POOL,
} from './progress';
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
import { verifyExperimentCircuit } from './verifier';
import { CircuitVersion, diffCircuitVersions, parseImportedCircuitJson, serializeCircuitExport } from './versioning';

const basePsu: PowerSupplyState = {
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

const baseFg: FunctionGeneratorState = {
  enabled: false,
  waveform: 'sine',
  frequency: 1000,
  amplitudeVpp: 10,
  dcOffset: 0,
};

const baseDmm: DmmState = {
  mode: 'DCV',
  redProbe: null,
  blackProbe: null,
  range: 'AUTO',
};

const baseScope: OscilloscopeState = {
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

const baseMyRio: MyRioState = {
  enabled: false,
  mode: 'ldr_pwm',
  thresholdTempC: 35,
  baudRate: 9600,
  uartLog: [],
};

describe('Breadboard Pin Bounds & Rotation Safety', () => {
  it('prevents pins from collapsing when placed or rotated near board boundaries', () => {
    const comp: PlacedComponent = {
      id: 'r-edge',
      type: 'resistor',
      label: 'R1',
      col: 63,
      row: 9,
      rotation: 0,
      props: { resistance: 1000 },
    };
    const pins = getComponentPinHoles(comp, COMPONENT_LIBRARY.resistor);
    expect(pins.p1).not.toBe(pins.p2);
    const clamped = clampComponentAnchor(63, 9, 90, COMPONENT_LIBRARY.resistor);
    expect(clamped.row).toBeLessThanOrEqual(5);
  });
});

describe('DMM ACV, Series DCA, Network OHM & Zener Passivity', () => {
  it('measures real AC RMS voltage between probed nodes in ACV mode', () => {
    const exp5 = EXPERIMENTS.find((e) => e.id === 'exp-5')!;
    const sim = runCircuitSimulation({
      components: exp5.preset.components,
      wires: exp5.preset.wires,
      psu: { ...basePsu, ...exp5.preset.powerSupply },
      fg: baseFg,
      dmm: { mode: 'ACV', redProbe: 'c10r4', blackProbe: 'c34r4', range: 'AUTO' },
      scope: { ...baseScope, enabled: false, ch1Probe: null, ch2Probe: null },
      myrio: baseMyRio,
    });
    expect(sim.dmm.value!).toBeGreaterThan(8.5);
    expect(sim.dmm.value!).toBeLessThan(9.5);
  });

  it('measures exact series current via 0.1 Ohm shunt in DCA mode', () => {
    const components: PlacedComponent[] = [
      { id: 'bat', type: 'battery', label: 'V1', col: 5, row: 2, rotation: 0, props: { voltage: 5 } },
      { id: 'r1', type: 'resistor', label: 'R1', col: 14, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 24, row: 2, rotation: 0, props: {} },
    ];
    // Leave break between bat+ (c5r3) and r1 p1 (c14r3) for series ammeter probes
    const wires: Wire[] = [
      { id: 'w1', from: 'c18r3', to: 'c24r3', color: '#1e293b' },
      { id: 'w2', from: 'c7r3', to: 'c24r4', color: '#1e293b' },
    ];
    const sim = runCircuitSimulation({
      components,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DCA', redProbe: 'c5r3', blackProbe: 'c14r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(sim.dmm.value!).toBeCloseTo(0.005, 3);
  });

  it('measures series and parallel resistor network equivalent resistance in OHM mode', () => {
    const components: PlacedComponent[] = [
      { id: 'r1', type: 'resistor', label: 'R1', col: 8, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'r2', type: 'resistor', label: 'R2', col: 16, row: 2, rotation: 0, props: { resistance: 2200 } },
    ];
    const wires: Wire[] = [{ id: 'w1', from: 'c12r3', to: 'c16r3', color: '#eab308' }];
    const simSeries = runCircuitSimulation({
      components,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'OHM', redProbe: 'c8r3', blackProbe: 'c20r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simSeries.dmm.value!).toBeCloseTo(3200, -1);

    const parallelWires: Wire[] = [
      { id: 'w1', from: 'c8r3', to: 'c16r3', color: '#ef4444' },
      { id: 'w2', from: 'c12r3', to: 'c20r3', color: '#1e293b' },
    ];
    const simPar = runCircuitSimulation({
      components,
      wires: parallelWires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'OHM', redProbe: 'c8r4', blackProbe: 'c12r4', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const expectedPar = (1000 * 2200) / (1000 + 2200);
    expect(simPar.dmm.value!).toBeCloseTo(expectedPar, -1);
  });

  it('keeps Zener reverse leakage negligible below Vz (strictly passive)', () => {
    const exp3 = EXPERIMENTS.find((e) => e.id === 'exp-3')!;
    const sim = runCircuitSimulation({
      components: exp3.altPreset!.components,
      wires: exp3.altPreset!.wires,
      psu: { ...basePsu, ...exp3.altPreset!.powerSupply, chAVoltage: 2.0 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp3.altPreset!.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const z1 = sim.components['c-z1'];
    expect(Math.abs(z1.current)).toBeLessThan(1e-5);
  });
});

describe('All 13 Experiments Including Alt Presets & Op-Amp Waveshaping', () => {
  it('verifies every altPreset converges and passes electrical checks', () => {
    for (const exp of EXPERIMENTS) {
      if (!exp.altPreset) continue;
      const sim = runCircuitSimulation({
        components: exp.altPreset.components,
        wires: exp.altPreset.wires,
        psu: { ...basePsu, ...(exp.altPreset.powerSupply ?? {}) },
        fg: { ...baseFg, ...(exp.altPreset.funcGen ?? {}) },
        dmm: { ...baseDmm, ...(exp.altPreset.dmm ?? {}) },
        scope: { ...baseScope, ...(exp.altPreset.scope ?? {}) },
        myrio: { ...baseMyRio, ...(exp.altPreset.myrio ?? {}) },
      });
      expect(sim.converged, `Alt preset ${exp.id} did not converge`).toBe(true);
      const report = verifyExperimentCircuit(exp, exp.altPreset.components, exp.altPreset.wires, sim);
      expect(report.passed).toBe(true);
    }
  });

  it('simulates Exp 11 Integrator and Differentiator AC outputs', () => {
    const exp11 = EXPERIMENTS.find((e) => e.id === 'exp-11')!;
    const simInt = runCircuitSimulation({
      components: exp11.preset.components,
      wires: exp11.preset.wires,
      psu: { ...basePsu, ...exp11.preset.powerSupply },
      fg: { ...baseFg, ...exp11.preset.funcGen },
      dmm: baseDmm,
      scope: { ...baseScope, ...exp11.preset.scope },
      myrio: baseMyRio,
    });
    expect(simInt.scope.ch2Vpp).toBeGreaterThan(0.02);

    const simDiff = runCircuitSimulation({
      components: exp11.altPreset!.components,
      wires: exp11.altPreset!.wires,
      psu: { ...basePsu, ...exp11.altPreset!.powerSupply },
      fg: { ...baseFg, ...exp11.altPreset!.funcGen },
      dmm: baseDmm,
      scope: { ...baseScope, ...exp11.altPreset!.scope },
      myrio: baseMyRio,
    });
    expect(simDiff.scope.ch2Vpp).toBeGreaterThan(1.0);
  });
});

describe('Zustand Store Interactions, Undo/Redo & JSON Export/Import', () => {
  it('supports add, move, rotate, wire, delete, undo, redo, and JSON roundtrip', () => {
    const store = useLabStore.getState();
    store.clearWorkspace();
    expect(useLabStore.getState().components.length).toBe(0);

    store.addComponent('resistor', 10, 2);
    store.addComponent('ground', 20, 2);
    expect(useLabStore.getState().components.length).toBe(2);

    const rId = useLabStore.getState().components[0].id;
    store.rotateComponent(rId);
    expect(useLabStore.getState().components[0].rotation).toBe(90);

    store.moveComponent(rId, 14, 2);
    expect(useLabStore.getState().components[0].col).toBe(14);

    store.setActiveTool('wire');
    store.handleHoleClick('c14r3');
    store.handleHoleClick('c20r3');
    expect(useLabStore.getState().wires.length).toBe(1);

    const exported = store.exportActiveCircuitJson('Test Export');
    const parsed = parseImportedCircuitJson(exported);
    expect(parsed.ok).toBe(true);

    store.undo();
    expect(useLabStore.getState().wires.length).toBe(0);
    store.redo();
    expect(useLabStore.getState().wires.length).toBe(1);

    store.removeComponent(rId);
    expect(useLabStore.getState().components.length).toBe(1);

    // Import restores the 2-component circuit
    expect(store.importCircuitJson(exported)).toBe(true);
    expect(useLabStore.getState().components.length).toBe(2);
    expect(useLabStore.getState().wires.length).toBe(1);

    // Invalid JSON rejected gracefully
    const bad = parseImportedCircuitJson('{not-json');
    expect(bad.ok).toBe(false);
  });
});

describe('Feature 1: Virtual Lab Notebook Engine', () => {
  it('creates complete snapshots and derives calculations from observations', () => {
    const exp3 = EXPERIMENTS.find((e) => e.id === 'exp-3')!;
    const sim = runCircuitSimulation({
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      psu: { ...basePsu, ...exp3.preset.powerSupply },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp3.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const rows = [
      { id: '1', values: { vs: 1.0, vd: 0.62, id_ma: 0.38 } },
      { id: '2', values: { vs: 5.0, vd: 0.71, id_ma: 4.29 } },
    ];
    const calcs = computeNotebookCalculations(exp3, rows, sim);
    expect(calcs.some((c) => c.label.includes('Dynamic Resistance'))).toBe(true);
    const snap = createNotebookSnapshot({
      title: 'Test Session',
      exp: exp3,
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      psu: basePsu,
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      observations: rows,
      verification: null,
      simulation: sim,
    });
    expect(snap.observations.length).toBe(2);
    expect(snap.simulatedSummary.converged).toBe(true);
  });
});

describe('Feature 2: Fault Injection & Troubleshooting Lab', () => {
  it('builds and converges every fault scenario and grades diagnosis accurately', () => {
    expect(FAULT_SCENARIOS.length).toBeGreaterThanOrEqual(11);
    for (const sc of FAULT_SCENARIOS) {
      const preset = buildFaultPreset(sc);
      const sim = runCircuitSimulation({
        components: preset.components,
        wires: preset.wires,
        psu: { ...basePsu, ...(preset.powerSupply ?? {}) },
        fg: { ...baseFg, ...(preset.funcGen ?? {}) },
        dmm: { ...baseDmm, ...(preset.dmm ?? {}) },
        scope: { ...baseScope, ...(preset.scope ?? {}) },
        myrio: { ...baseMyRio, ...(preset.myrio ?? {}) },
      });
      expect(sim.converged, `Fault scenario ${sc.id} did not converge`).toBe(true);
    }

    const first = FAULT_SCENARIOS[0];
    const passGrade = gradeFaultDiagnosis({
      scenario: first,
      chosenComponentId: first.targetComponentId,
      chosenCategory: first.faultCategory,
      measurementsUsed: 4,
      hintsUsed: 0,
      elapsedSeconds: 45,
    });
    expect(passGrade.passed).toBe(true);
    expect(passGrade.score).toBe(100);

    const failGrade = gradeFaultDiagnosis({
      scenario: first,
      chosenComponentId: 'wrong',
      chosenCategory: first.faultCategory,
      measurementsUsed: 4,
      hintsUsed: 1,
      elapsedSeconds: 45,
    });
    expect(failGrade.passed).toBe(false);
    expect(failGrade.score).toBe(25);
  });
});

describe('Feature 3: Component Characteristic Explorer', () => {
  it('runs real MNA sweeps across all 11 component/network explorer modes', () => {
    const devices: ExplorerDeviceId[] = [
      'diode_si',
      'diode_zener',
      'led',
      'bjt_output',
      'bjt_input',
      'jfet',
      'mosfet',
      'opamp',
      'rc_transient',
      'cap_reactance',
      'resistor_net',
    ];
    for (const device of devices) {
      const res = runExplorerSweep({ ...DEFAULT_EXPLORER_PARAMS, device });
      expect(res.points.length).toBeGreaterThanOrEqual(5);
      expect(res.metrics.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Feature 4: Circuit Versioning & Diff Engine', () => {
  it('detects parameter changes and simulation deltas between snapshots', () => {
    const exp7 = EXPERIMENTS.find((e) => e.id === 'exp-7')!;
    const simA = runCircuitSimulation({
      components: exp7.preset.components,
      wires: exp7.preset.wires,
      psu: { ...basePsu, ...exp7.preset.powerSupply },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp7.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const compsB = exp7.preset.components.map((c) =>
      c.id === 'c-rl' ? { ...c, props: { ...c.props, resistance: 4700 } } : c
    );
    const simB = runCircuitSimulation({
      components: compsB,
      wires: exp7.preset.wires,
      psu: { ...basePsu, ...exp7.preset.powerSupply },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp7.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const verA: CircuitVersion = {
      id: 'va',
      name: '1k Load',
      notes: '',
      createdAt: new Date().toISOString(),
      experimentId: exp7.id,
      components: exp7.preset.components,
      wires: exp7.preset.wires,
      psu: { ...basePsu, ...exp7.preset.powerSupply },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp7.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
      simulation: simA,
    };
    const verB: CircuitVersion = {
      ...verA,
      id: 'vb',
      name: '4.7k Load',
      components: compsB,
      simulation: simB,
    };
    const diff = diffCircuitVersions(verA, verB);
    const rlDiff = diff.componentDiffs.find((d) => d.key === 'c-rl');
    expect(rlDiff?.status).toBe('modified');
    expect(rlDiff?.details[0]).toContain('4.7');
  });
});

describe('Feature 5: Progress, Quizzes & Practical Exam Simulator', () => {
  it('validates all 39 quiz questions, streaks, weak areas, and practical exam evaluation', () => {
    expect(EXPERIMENT_QUIZZES.length).toBe(39);
    for (const q of EXPERIMENT_QUIZZES) {
      expect(q.options.length).toBe(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(4);
    }

    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    expect(computePracticeStreak([yesterday, today])).toBe(2);

    const prog = createDefaultProgress();
    const weak = analyzeWeakAreas(prog);
    expect(weak.length).toBeGreaterThan(0);

    const examSpec = PRACTICAL_EXAM_POOL[0]; // Exp 3 Si diode
    const exp3 = EXPERIMENTS.find((e) => e.id === examSpec.experimentId)!;
    const sim = runCircuitSimulation({
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      psu: { ...basePsu, ...exp3.preset.powerSupply, chAVoltage: 5.0 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp3.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const attempt = evaluatePracticalExam({
      spec: examSpec,
      exp: exp3,
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      sim,
      studentValue: 0.68,
      elapsedSeconds: 95,
    });
    expect(attempt.circuitPassed).toBe(true);
    expect(attempt.readingAccurate).toBe(true);
    expect(attempt.finalScore).toBe(100);
  });
});

describe('Part A Bug Fixes (A1-A8)', () => {
  it('A1: DMM ACV measures true AC RMS across DMM probe nodes independent of CRO', () => {
    const components: PlacedComponent[] = [
      { id: 'fg', type: 'func_gen_tap', label: 'FG1', col: 8, row: 2, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', label: 'R1', col: 16, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'r2', type: 'resistor', label: 'R2', col: 24, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 32, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c8r3', to: 'c16r3', color: '#ef4444' },
      { id: 'w2', from: 'c20r3', to: 'c24r3', color: '#eab308' },
      { id: 'w3', from: 'c28r3', to: 'c32r3', color: '#1e293b' },
      { id: 'w4', from: 'c10r3', to: 'c32r4', color: '#1e293b' },
    ];
    // CRO has ch1Probe on full 10Vpp input, DMM probes only the midpoint divider (half amplitude)
    const sim = runCircuitSimulation({
      components,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: { enabled: true, waveform: 'sine', frequency: 1000, amplitudeVpp: 10, dcOffset: 2.0 },
      dmm: { mode: 'ACV', redProbe: 'c24r4', blackProbe: 'c32r1', range: 'AUTO' },
      scope: { ...baseScope, enabled: true, ch1Probe: 'c8r4', ch2Probe: null },
      myrio: baseMyRio,
    });
    // Midpoint Vpp = 5 V -> Vp = 2.5 V -> Vrms = 2.5 / sqrt(2) ~= 1.768 V (not CRO CH1 ~3.536 V!)
    expect(sim.scope.ch1VacRms).toBeCloseTo(3.536, 1);
    expect(sim.dmm.value!).toBeCloseTo(1.768, 1);
  });

  it('A2: DMM DIODE computes junction drops via evalDiodeIV with per-colour LED Vf', () => {
    const components: PlacedComponent[] = [
      { id: 'd-red', type: 'led', label: 'LED1', col: 6, row: 2, rotation: 0, props: { ledColor: 'red' } },
      { id: 'd-blue', type: 'led', label: 'LED2', col: 14, row: 2, rotation: 0, props: { ledColor: 'blue' } },
      { id: 'q1', type: 'bjt_npn', label: 'Q1', col: 22, row: 2, rotation: 0, props: { beta: 110 } },
    ];
    const simRed = runCircuitSimulation({
      components,
      wires: [],
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DIODE', redProbe: 'c6r3', blackProbe: 'c8r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const simBlue = runCircuitSimulation({
      components,
      wires: [],
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DIODE', redProbe: 'c14r3', blackProbe: 'c16r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simRed.dmm.value!).toBeGreaterThan(1.4);
    expect(simRed.dmm.value!).toBeLessThan(1.8);
    expect(simBlue.dmm.value!).toBeGreaterThan(2.4);
    expect(simBlue.dmm.value!).toBeLessThan(3.1);

    const simBe = runCircuitSimulation({
      components,
      wires: [],
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DIODE', redProbe: 'c23r3', blackProbe: 'c24r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    const simBc = runCircuitSimulation({
      components,
      wires: [],
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DIODE', redProbe: 'c23r3', blackProbe: 'c22r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simBe.dmm.value!).toBeGreaterThan(simBc.dmm.value!);
    expect(simBe.dmm.value!).toBeCloseTo(0.6875, 3);
  });

  it('A3: LM35 drives 10 mV/°C only when VCC >= 4 V, otherwise clamps to 0 V and warns', () => {
    const components: PlacedComponent[] = [
      { id: 'bat', type: 'battery', label: 'B1', col: 6, row: 2, rotation: 0, props: { voltage: 3.5 } },
      { id: 'lm', type: 'lm35', label: 'LM1', col: 14, row: 2, rotation: 0, props: { temperature: 40 } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 22, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c6r3', to: 'c14r3', color: '#ef4444' }, // B1+ -> LM35 VCC
      { id: 'w2', from: 'c16r3', to: 'c22r3', color: '#1e293b' }, // LM35 GND -> GND
      { id: 'w3', from: 'c8r3', to: 'c22r4', color: '#1e293b' }, // B1- -> GND
    ];
    const simLow = runCircuitSimulation({
      components,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simLow.components['lm'].pinVoltages['vout']).toBeCloseTo(0, 3);
    expect(simLow.diagnostics.some((d) => d.id === 'lm35-supply-lm')).toBe(true);

    const okComps = components.map((c) => (c.id === 'bat' ? { ...c, props: { voltage: 5.0 } } : c));
    const simOk = runCircuitSimulation({
      components: okComps,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simOk.components['lm'].pinVoltages['vout']).toBeCloseTo(0.4, 2);
    expect(simOk.diagnostics.some((d) => d.id === 'lm35-supply-lm')).toBe(false);
  });

  it('A4/A5/A6: store clamps uniformly, generates gap-reusing unique labels, and groups drag undo', () => {
    const store = useLabStore.getState();
    store.clearWorkspace();

    const r1 = store.addComponent('resistor', 10, 2, false)!;
    const r2 = store.addComponent('resistor', 20, 2, false)!;
    expect(r1.label).toBe('R1');
    expect(r2.label).toBe('R2');

    // A5: delete R1 -> adding next resistor reuses R1 and never duplicates R2
    store.removeComponent(r1.id);
    const rReuse = store.addComponent('resistor', 30, 2, false)!;
    expect(rReuse.label).toBe('R1');
    expect(generateUniqueComponentLabel('resistor', useLabStore.getState().components)).toBe('R3');

    // A4: overlap rejection without auto-offset
    const overlapReject = store.addComponent('resistor', 21, 2, false);
    expect(overlapReject).toBeNull();
    expect(store.moveComponent(rReuse.id, 20, 2, false)).toBe(false);

    // A4: off-board clamp keeps pins within 1..COLS
    const edgeR = store.addComponent('resistor', 99, 2, false)!;
    expect(edgeR.col).toBe(59); // 63 - 4 = 59

    // A6: whole drag sequence produces one undo entry
    const histBefore = useLabStore.getState().past.length;
    store.beginComponentDrag(rReuse.id);
    store.moveComponent(rReuse.id, 34, 2, true);
    store.moveComponent(rReuse.id, 38, 2, true);
    store.commitComponentDrag();
    expect(useLabStore.getState().components.find((c) => c.id === rReuse.id)?.col).toBe(38);
    expect(useLabStore.getState().past.length).toBe(histBefore + 1);
    store.undo();
    expect(useLabStore.getState().components.find((c) => c.id === rReuse.id)?.col).toBe(30);
  });

  it('A7/A8: DMM DCA supports diode series paths, warns when not in series, and Potentiometer defaults to 0.5 wiper', () => {
    // A7: DCA in series with Silicon Diode
    const components: PlacedComponent[] = [
      { id: 'bat', type: 'battery', label: 'V1', col: 5, row: 2, rotation: 0, props: { voltage: 5 } },
      { id: 'd1', type: 'diode_si', label: 'D1', col: 14, row: 2, rotation: 0, props: { vf: 0.7 } },
      { id: 'r1', type: 'resistor', label: 'R1', col: 22, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 30, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c18r3', to: 'c22r3', color: '#eab308' },
      { id: 'w2', from: 'c26r3', to: 'c30r3', color: '#1e293b' },
      { id: 'w3', from: 'c7r3', to: 'c30r4', color: '#1e293b' },
    ];
    const simDiodeSeries = runCircuitSimulation({
      components,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DCA', redProbe: 'c5r3', blackProbe: 'c14r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simDiodeSeries.dmm.warning).toBeUndefined();
    expect(simDiodeSeries.dmm.value!).toBeGreaterThan(0.004);
    expect(simDiodeSeries.dmm.value!).toBeLessThan(0.0046);

    // Floating hole warns "not in series path"
    const simNotSeries = runCircuitSimulation({
      components,
      wires,
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'DCA', redProbe: 'c50r8', blackProbe: 'c55r8', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simNotSeries.dmm.warning?.toLowerCase()).toContain('not in series path');

    // A8: Potentiometer without explicit wiper uses 0.5 in both DMM OHM and MNA divider
    const potComps: PlacedComponent[] = [
      { id: 'pot', type: 'potentiometer', label: 'POT1', col: 10, row: 2, rotation: 0, props: { resistance: 10000 } },
    ];
    const simPotOhm = runCircuitSimulation({
      components: potComps,
      wires: [],
      psu: { ...basePsu, enabled: false },
      fg: baseFg,
      dmm: { mode: 'OHM', redProbe: 'c10r3', blackProbe: 'c11r3', range: 'AUTO' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(simPotOhm.dmm.value!).toBeCloseTo(5000, -1);
  });
});

describe('Part B Footprint, Occupancy, Drag/Rotate/Drop & Tidy Layout', () => {
  it('verifies all 13 experiment presets, altPresets, and challenges load with zero collisions and zero off-board pins', () => {
    const checkPreset = (name: string, components: PlacedComponent[]) => {
      for (const comp of components) {
        const def = COMPONENT_LIBRARY[comp.type];
        expect(def, `Missing def for ${comp.type}`).toBeDefined();
        expect(
          isWithinBoardBounds(comp.col, comp.row, comp.rotation, def),
          `Off-board component ${comp.id} in ${name}`
        ).toBe(true);
        const overlap = findComponentOverlap(comp, components, COMPONENT_LIBRARY);
        expect(overlap, `Overlap in ${name} between ${comp.id} and ${overlap}`).toBeNull();
      }
    };
    for (const exp of EXPERIMENTS) {
      checkPreset(exp.id, exp.preset.components);
      if (exp.altPreset) checkPreset(`${exp.id}:alt`, exp.altPreset.components);
    }
    for (const ch of CHALLENGES) {
      checkPreset(`challenge:${ch.id}`, ch.starterPreset.components);
    }
  });

  it('rejects overlapping placements, allows 1-hole adjacent placements, snaps drop & updates occupancyIndex', () => {
    const store = useLabStore.getState();
    store.clearWorkspace();

    const r1 = store.addComponent('resistor', 10, 2, false)!; // cols 10..14, row 2
    expect(useLabStore.getState().occupancyIndex['c10r2']).toBe(r1.id);
    expect(useLabStore.getState().occupancyIndex['c15r2']).toBe(r1.id); // 1-hole clearance margin

    // Overlap & zero-gap adjacent rejected
    expect(store.addComponent('resistor', 12, 2, false)).toBeNull();
    expect(store.addComponent('resistor', 15, 2, false)).toBeNull();

    // Adjacent with 1-hole clearance (col 16 -> cols 16..20, row 2; or col 10, row 4) allowed
    const rAdjCol = store.addComponent('resistor', 16, 2, false);
    expect(rAdjCol).not.toBeNull();
    const rAdjRow = store.addComponent('resistor', 10, 4, false);
    expect(rAdjRow).not.toBeNull();

    // Drop with findFreeIfOccupied snaps to nearest free spot cleanly
    const dropped = store.addComponent('resistor', 10, 2, true)!;
    expect(dropped).not.toBeNull();
    expect(findComponentOverlap(dropped, useLabStore.getState().components.filter((c) => c.id !== dropped.id), COMPONENT_LIBRARY)).toBeNull();

    // Deleting frees occupancy holes immediately
    store.removeComponent(dropped.id);
    const holeKey = `c${dropped.col}r${dropped.row}`;
    expect(useLabStore.getState().occupancyIndex[holeKey]).not.toBe(dropped.id);
  });

  it('checks rotation collisions (finds next free rotation or rejects) and cancels drag on Escape', () => {
    const store = useLabStore.getState();
    store.clearWorkspace();

    // Place r1 vertically-free: block 90° below r1 by placing blocker at row 5
    const r1 = store.addComponent('resistor', 20, 2, false)!; // cols 20..24, row 2
    store.addComponent('resistor', 20, 5, false); // cols 20..24, row 5 (blocks rot=90 downward into row 4..6)
    // Rot=90 collides with blocker at row 5, so rotateComponent should skip 90 and advance to 180 (cols 16..20, row 2)!
    const rotated = store.rotateComponent(r1.id);
    expect(rotated).toBe(true);
    expect(useLabStore.getState().components.find((c) => c.id === r1.id)?.rotation).toBe(180);

    // Drag + Escape cancel restores original position and adds 0 undo entries
    const origCol = useLabStore.getState().components.find((c) => c.id === r1.id)!.col;
    const pastLen = useLabStore.getState().past.length;
    store.beginComponentDrag(r1.id);
    store.moveComponent(r1.id, 40, 2, true);
    expect(useLabStore.getState().components.find((c) => c.id === r1.id)?.col).toBe(40);
    store.cancelComponentDrag();
    expect(useLabStore.getState().components.find((c) => c.id === r1.id)?.col).toBe(origCol);
    expect(useLabStore.getState().past.length).toBe(pastLen);
  });

  it('tidies cluttered breadboard into non-overlapping rows while keeping electrical connections intact', () => {
    const store = useLabStore.getState();
    store.selectExperiment('exp-3', true, false);
    const vBefore = useLabStore.getState().simulation.dmm.value!;

    store.tidyLayout();
    const afterState = useLabStore.getState();
    for (const c of afterState.components) {
      expect(findComponentOverlap(c, afterState.components, COMPONENT_LIBRARY)).toBeNull();
    }
    expect(afterState.simulation.converged).toBe(true);
    expect(afterState.simulation.dmm.value!).toBeCloseTo(vBefore, 2);
  });
});
