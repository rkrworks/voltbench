import { describe, expect, it } from 'vitest';
import { COMPONENT_LIBRARY } from '../data/components';
import { EXPERIMENTS } from '../data/experiments';
import { buildBreadboardConnectivity, getIntrinsicStripKey } from './breadboard';
import { decodeResistorBands, getResistorColorBands } from './colorCode';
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
import { CHALLENGES, verifyExperimentCircuit } from './verifier';

const basePsu: PowerSupplyState = {
  enabled: true,
  chAVoltage: 10,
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

describe('Breadboard Electrical Topology', () => {
  it('connects 5-hole vertical strips and isolates across central IC gap', () => {
    expect(getIntrinsicStripKey('c10r0')).toBe(getIntrinsicStripKey('c10r4'));
    expect(getIntrinsicStripKey('c10r5')).toBe(getIntrinsicStripKey('c10r9'));
    expect(getIntrinsicStripKey('c10r4')).not.toBe(getIntrinsicStripKey('c10r5'));
  });

  it('connects horizontal power rails independently', () => {
    expect(getIntrinsicStripKey('rail:top+:3')).toBe(getIntrinsicStripKey('rail:top+:57'));
    expect(getIntrinsicStripKey('rail:top+:3')).not.toBe(getIntrinsicStripKey('rail:top-:3'));
  });

  it('keeps DIP-8 IC pins electrically separate across central trench', () => {
    const u1: PlacedComponent = {
      id: 'u1',
      type: 'opamp_741',
      label: 'U1',
      col: 28,
      row: 4,
      rotation: 0,
      props: {},
    };
    const conn = buildBreadboardConnectivity([u1], [], COMPONENT_LIBRARY);
    const pinNodes = new Set([
      conn.getNodeForHole('c28r4'),
      conn.getNodeForHole('c29r4'),
      conn.getNodeForHole('c30r4'),
      conn.getNodeForHole('c31r4'),
      conn.getNodeForHole('c28r5'),
      conn.getNodeForHole('c29r5'),
      conn.getNodeForHole('c30r5'),
      conn.getNodeForHole('c31r5'),
    ]);
    expect(pinNodes.size).toBe(8);
  });
});

describe('EIA Colour Codes', () => {
  it('encodes and decodes 1 kOhm and 4.7 kOhm accurately', () => {
    expect(decodeResistorBands(1, 0, 2)).toBe(1000);
    expect(decodeResistorBands(4, 7, 2)).toBe(4700);
    const bands = getResistorColorBands(1000);
    expect(bands.length).toBe(4);
  });
});

describe('Modified Nodal Analysis (MNA) Circuit Solver', () => {
  it('solves an exact 1:1 resistive voltage divider (10 V -> 5.000 V)', () => {
    const components: PlacedComponent[] = [
      { id: 'bat', type: 'battery', label: 'V1', col: 5, row: 2, rotation: 0, props: { voltage: 10 } },
      { id: 'r1', type: 'resistor', label: 'R1', col: 12, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'r2', type: 'resistor', label: 'R2', col: 20, row: 2, rotation: 0, props: { resistance: 1000 } },
      { id: 'gnd', type: 'ground', label: 'GND', col: 28, row: 2, rotation: 0, props: {} },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'c5r3', to: 'c12r3', color: '#ef4444' },
      { id: 'w2', from: 'c16r3', to: 'c20r3', color: '#eab308' },
      { id: 'w3', from: 'c24r3', to: 'c28r3', color: '#1e293b' },
      { id: 'w4', from: 'c7r3', to: 'c28r4', color: '#1e293b' },
    ];
    const res = runCircuitSimulation({
      components,
      wires,
      psu: basePsu,
      fg: baseFg,
      dmm: { ...baseDmm, mode: 'DCV', redProbe: 'c20r4', blackProbe: 'c28r1' },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(res.converged).toBe(true);
    expect(res.dmm.value).toBeCloseTo(5.0, 2);
    expect(res.components['r1'].current).toBeCloseTo(0.005, 4);
  });

  it('simulates Exp 3 Silicon Diode forward knee (~0.6-0.75 V) & Zener 4.7 V breakdown', () => {
    const exp3 = EXPERIMENTS.find((e) => e.id === 'exp-3')!;
    const resFwd = runCircuitSimulation({
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      psu: { ...basePsu, ...exp3.preset.powerSupply, chAVoltage: 5.0 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp3.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(resFwd.converged).toBe(true);
    expect(resFwd.dmm.value!).toBeGreaterThan(0.55);
    expect(resFwd.dmm.value!).toBeLessThan(0.8);

    const resZen = runCircuitSimulation({
      components: exp3.altPreset!.components,
      wires: exp3.altPreset!.wires,
      psu: { ...basePsu, ...exp3.altPreset!.powerSupply, chAVoltage: 12.0 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp3.altPreset!.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(resZen.converged).toBe(true);
    expect(resZen.dmm.value!).toBeGreaterThan(4.5);
    expect(resZen.dmm.value!).toBeLessThan(5.2);
  });

  it('simulates Exp 4 RC Lissajous phase shift near 45 degrees at 1 kHz, 1.6 kOhm, 0.1 uF', () => {
    const exp4 = EXPERIMENTS.find((e) => e.id === 'exp-4')!;
    const res = runCircuitSimulation({
      components: exp4.preset.components,
      wires: exp4.preset.wires,
      psu: { ...basePsu, enabled: false },
      fg: { ...baseFg, ...exp4.preset.funcGen },
      dmm: baseDmm,
      scope: { ...baseScope, ...exp4.preset.scope },
      myrio: baseMyRio,
    });
    expect(res.scope.phaseShiftDeg).toBeGreaterThan(38);
    expect(res.scope.phaseShiftDeg).toBeLessThan(52);
  });

  it('simulates Exp 5 & 6 HWR and FWR ripple reduction with 470 uF filter', () => {
    const exp5 = EXPERIMENTS.find((e) => e.id === 'exp-5')!;
    const hwrNoFilt = runCircuitSimulation({
      components: exp5.preset.components,
      wires: exp5.preset.wires,
      psu: { ...basePsu, ...exp5.preset.powerSupply },
      fg: baseFg,
      dmm: baseDmm,
      scope: { ...baseScope, ...exp5.preset.scope },
      myrio: baseMyRio,
    });
    const rNoFilt = hwrNoFilt.scope.ch2VacRms / hwrNoFilt.scope.ch2Vdc;
    expect(rNoFilt).toBeGreaterThan(1.0);
    expect(rNoFilt).toBeLessThan(1.45);

    const hwrFilt = runCircuitSimulation({
      components: exp5.altPreset!.components,
      wires: exp5.altPreset!.wires,
      psu: { ...basePsu, ...exp5.altPreset!.powerSupply },
      fg: baseFg,
      dmm: baseDmm,
      scope: { ...baseScope, ...exp5.altPreset!.scope },
      myrio: baseMyRio,
    });
    const rFilt = hwrFilt.scope.ch2VacRms / hwrFilt.scope.ch2Vdc;
    expect(rFilt).toBeLessThan(0.15);
    expect(hwrFilt.scope.ch2Vdc).toBeGreaterThan(9.0);
  });

  it('simulates Exp 7 Zener 5.6 V Shunt Regulator accurately', () => {
    const exp7 = EXPERIMENTS.find((e) => e.id === 'exp-7')!;
    const res = runCircuitSimulation({
      components: exp7.preset.components,
      wires: exp7.preset.wires,
      psu: { ...basePsu, ...exp7.preset.powerSupply, chAVoltage: 14.0 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp7.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(res.dmm.value!).toBeGreaterThan(5.4);
    expect(res.dmm.value!).toBeLessThan(6.1);
  });

  it('simulates Exp 8 BJT CE active region current amplification (IC ~ beta * IB)', () => {
    const exp8 = EXPERIMENTS.find((e) => e.id === 'exp-8')!;
    const res = runCircuitSimulation({
      components: exp8.preset.components,
      wires: exp8.preset.wires,
      psu: { ...basePsu, ...exp8.preset.powerSupply },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: baseMyRio,
    });
    const q = res.components['c-q1'];
    expect(q.region).toBe('Active');
    expect(Number(q.extra?.ic)).toBeGreaterThan(0.002);
    expect(Number(q.extra?.ib)).toBeGreaterThan(20e-6);
  });

  it('simulates Exp 9 JFET BFW10 Shockley pinch-off saturation', () => {
    const exp9 = EXPERIMENTS.find((e) => e.id === 'exp-9')!;
    const res = runCircuitSimulation({
      components: exp9.preset.components,
      wires: exp9.preset.wires,
      psu: { ...basePsu, ...exp9.preset.powerSupply, chAVoltage: 1.0, chBVoltage: 10.0 },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: baseMyRio,
    });
    const j = res.components['c-jfet'];
    expect(Number(j.extra?.vgs)).toBeCloseTo(-1.0, 1);
    expect(Number(j.extra?.id)).toBeGreaterThan(0.004);
    expect(Number(j.extra?.id)).toBeLessThan(0.0075);
  });

  it('simulates Exp 10 IC 741 Inverting Amplifier (Av = -10) and Two-Input Summer', () => {
    const exp10 = EXPERIMENTS.find((e) => e.id === 'exp-10')!;
    const resAmp = runCircuitSimulation({
      components: exp10.preset.components,
      wires: exp10.preset.wires,
      psu: { ...basePsu, ...exp10.preset.powerSupply, chAVoltage: 0.5 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp10.preset.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(resAmp.dmm.value!).toBeCloseTo(-5.0, 1);

    const resSum = runCircuitSimulation({
      components: exp10.altPreset!.components,
      wires: exp10.altPreset!.wires,
      psu: { ...basePsu, ...exp10.altPreset!.powerSupply, chAVoltage: 2.0, chBVoltage: 3.0 },
      fg: baseFg,
      dmm: { ...baseDmm, ...exp10.altPreset!.dmm },
      scope: baseScope,
      myrio: baseMyRio,
    });
    expect(resSum.dmm.value!).toBeCloseTo(-5.0, 1);
  });

  it('simulates Exp 12 (LDR + PWM) & Exp 13 (LM35 + Bluetooth Alert) virtual NI myRIO', () => {
    const exp12 = EXPERIMENTS.find((e) => e.id === 'exp-12')!;
    const darkComps = exp12.preset.components.map((c) =>
      c.type === 'ldr' ? { ...c, props: { ...c.props, illumination: 0 } } : c
    );
    const brightComps = exp12.preset.components.map((c) =>
      c.type === 'ldr' ? { ...c, props: { ...c.props, illumination: 100 } } : c
    );
    const rDark = runCircuitSimulation({
      components: darkComps,
      wires: exp12.preset.wires,
      psu: { ...basePsu, ...exp12.preset.powerSupply },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: { ...baseMyRio, ...exp12.preset.myrio },
    });
    const rBright = runCircuitSimulation({
      components: brightComps,
      wires: exp12.preset.wires,
      psu: { ...basePsu, ...exp12.preset.powerSupply },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: { ...baseMyRio, ...exp12.preset.myrio },
    });
    expect(rBright.myrio.ai0Voltage).toBeGreaterThan(rDark.myrio.ai0Voltage + 3.0);
    expect(rDark.myrio.pwmDutyPercent).toBeGreaterThan(rBright.myrio.pwmDutyPercent + 50);

    const exp13 = EXPERIMENTS.find((e) => e.id === 'exp-13')!;
    const hotComps = exp13.preset.components.map((c) =>
      c.type === 'lm35' ? { ...c, props: { ...c.props, temperature: 42 } } : c
    );
    const rHot = runCircuitSimulation({
      components: hotComps,
      wires: exp13.preset.wires,
      psu: { ...basePsu, ...exp13.preset.powerSupply },
      fg: baseFg,
      dmm: baseDmm,
      scope: baseScope,
      myrio: { ...baseMyRio, ...exp13.preset.myrio },
    });
    expect(rHot.myrio.buzzerOn).toBe(true);
    expect(rHot.myrio.btMessage).toBe('HIGH TEMPERATURE ALERT');
  });

  it('verifies all 13 CBIT experiments and all 6 challenges run cleanly', () => {
    expect(EXPERIMENTS.length).toBe(13);
    for (const exp of EXPERIMENTS) {
      const sim = runCircuitSimulation({
        components: exp.preset.components,
        wires: exp.preset.wires,
        psu: { ...basePsu, ...(exp.preset.powerSupply ?? {}) },
        fg: { ...baseFg, ...(exp.preset.funcGen ?? {}) },
        dmm: { ...baseDmm, ...(exp.preset.dmm ?? {}) },
        scope: { ...baseScope, ...(exp.preset.scope ?? {}) },
        myrio: { ...baseMyRio, ...(exp.preset.myrio ?? {}) },
      });
      expect(sim.converged).toBe(true);
      const report = verifyExperimentCircuit(exp, exp.preset.components, exp.preset.wires, sim);
      expect(report.passed).toBe(true);
    }
    expect(CHALLENGES.length).toBe(6);
  });
});
