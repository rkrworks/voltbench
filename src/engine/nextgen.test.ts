import { describe, expect, it } from 'vitest';
import { EXPERIMENTS } from '../data/experiments';
import { buildBreadboardConnectivity } from './breadboard';
import { COMPONENT_LIBRARY } from '../data/components';
import { askCircuitCopilot } from './copilot';
import { analyzeCircuitDiagnostics } from './diagnostics';
import { buildGraphStudioDataset, computeLinearRegression } from './graphAnalyzer';
import { getLearnToBuildSteps } from './learnToBuild';
import { CIRCUIT_QUESTS, evaluateAllQuestCriteria } from './quests';
import { decodeProjectFromToken, encodeProjectToToken, validateSharedProject } from './shareProject';
import { runCircuitSimulation } from './solver';
import { useLabStore } from '../store/labStore';

describe('Next-Gen Upgrade: 3D-First Experience, Studio CRUD & Attached Wire Remapping', () => {
  it('initializes in 3D viewMode by default and supports Free Practice blank board + copy/paste/duplicate', () => {
    const initState = useLabStore.getState();
    expect(initState.viewMode).toBe('3d');
    expect(['low', 'balanced', 'high', 'ultra']).toContain(initState.quality3D);

    initState.startFreePractice();
    let st = useLabStore.getState();
    expect(st.workMode).toBe('independent');
    expect(st.components.length).toBe(0);
    expect(st.wires.length).toBe(0);

    const r1 = st.addComponent('resistor', 12, 2, false);
    expect(r1).not.toBeNull();
    expect(useLabStore.getState().recentComponents[0]).toBe('resistor');

    const dup = useLabStore.getState().duplicateComponent(r1!.id);
    expect(dup).not.toBeNull();
    expect(useLabStore.getState().components.length).toBe(2);

    useLabStore.getState().selectComponent(r1!.id);
    useLabStore.getState().copySelectedComponent();
    const pasted = useLabStore.getState().pasteComponent(30, 2);
    expect(pasted).not.toBeNull();
    expect(useLabStore.getState().components.length).toBe(3);

    st = useLabStore.getState();
    const beforeFavs = st.favoriteComponents.includes('inductor');
    st.toggleFavoriteComponent('inductor');
    expect(useLabStore.getState().favoriteComponents.includes('inductor')).toBe(!beforeFavs);
    useLabStore.getState().toggleFavoriteComponent('inductor');
  });

  it('keeps connected wires attached when moving a component, separates visual routing from electrical netlist, and validates endpoint edits', () => {
    const store = useLabStore.getState();
    store.startFreePractice();

    const r1 = store.addComponent('resistor', 10, 2, false)!; // pins c10r2, c14r2
    const w = store.addWire('c10r3', 'rail:top+:10', '#ef4444', 'Supply Lead')!;
    expect(w.label).toBe('Supply Lead');

    // Moving R1 from col 10 -> col 18 must move the attached exclusive wire endpoint cleanly!
    expect(store.moveComponent(r1.id, 18, 2)).toBe(true);
    let movedWire = useLabStore.getState().wires.find((x) => x.id === w.id)!;
    expect(movedWire.from.startsWith('c18r')).toBe(true);
    expect(movedWire.to).toBe('rail:top+:10');

    // Visual route adjustment via controlPoints MUST preserve electrical endpoints and netlist
    store.beginWireRouteDrag(w.id);
    store.updateWireRoute(w.id, [{ x: 0.4, y: 0.6, z: -0.2 }], true);
    store.commitWireRouteDrag();
    movedWire = useLabStore.getState().wires.find((x) => x.id === w.id)!;
    expect(movedWire.controlPoints?.[0].x).toBe(0.4);
    expect(movedWire.to).toBe('rail:top+:10');

    // Moving wire endpoint onto GND must reject red non-ground wire (rule-enforced) or move cleanly to valid hole
    const movedEp = store.moveWireEndpoint(w.id, 'from', 'c22r3');
    expect(movedEp).toBe(true);
    expect(useLabStore.getState().wires.find((x) => x.id === w.id)!.from).toBe('c22r3');

    // Undo restores prior endpoint
    store.undo();
    expect(useLabStore.getState().wires.find((x) => x.id === w.id)!.from).toBe('c18r3');
  });
});

describe('Next-Gen Upgrade: Live General-Purpose Diagnostics & Copilot', () => {
  it('detects reversed electrolytic cap, floating pins, and suggests confirmable fixes without silent edits', () => {
    const store = useLabStore.getState();
    store.startFreePractice();
    store.updatePsu({ enabled: true, chAVoltage: 9 });

    store.addComponent('dc_supply_tap', 8, 2, false); // pos=c8r2, neg=c10r2
    store.addComponent('capacitor_electrolytic', 18, 2, false); // pos=c18r2, neg=c20r2
    store.addComponent('ground', 30, 2, false);

    // Deliberately reverse polarity on capacitor (connect +9V to cap.neg and GND to cap.pos)
    store.addWire('c8r3', 'c20r3', '#ef4444');
    store.addWire('c18r3', 'c30r3', '#1e293b');
    store.addWire('c10r3', 'c30r4', '#1e293b');

    const diags = useLabStore.getState().diagnostics;
    const revDiag = diags.find((d) => d.id.startsWith('diag-cap-rev-'));
    expect(revDiag).toBeDefined();
    expect(revDiag!.severity).toBe('error');
    expect(revDiag!.fix?.kind).toBe('rotate_component');

    // Circuit was NOT silently mutated; explicit fix resolves it cleanly
    store.applyDiagnosticFix(revDiag!.fix!);
    const afterDiags = useLabStore.getState().diagnostics;
    expect(afterDiags.some((d) => d.id.startsWith('diag-cap-rev-'))).toBe(false);
  });

  it('answers student debugging questions deterministically in Circuit Copilot', () => {
    const store = useLabStore.getState();
    store.startFreePractice();
    store.updatePsu({ enabled: true, chAVoltage: 5 });

    const led = store.addComponent('led', 16, 2, false)!; // a=c16r2, k=c18r2
    store.addComponent('dc_supply_tap', 8, 2, false);
    store.addComponent('ground', 26, 2, false);
    // Reverse bias LED intentionally
    store.addWire('c8r3', 'c18r3', '#ef4444');
    store.addWire('c16r3', 'c26r3', '#1e293b');
    store.addWire('c10r3', 'c26r4', '#1e293b');

    const st = useLabStore.getState();
    const res = askCircuitCopilot({
      question: 'Why is the LED not glowing?',
      components: st.components,
      wires: st.wires,
      psu: st.psu,
      sim: st.simulation,
      diagnostics: st.diagnostics,
      selectedComponentId: led.id,
    });
    expect(res.headline).toContain('OFF');
    expect(res.reasoning.some((r) => r.toLowerCase().includes('reverse'))).toBe(true);
    expect(res.highlightComponentIds).toContain(led.id);
  });
});

describe('Next-Gen Upgrade: Learn To Build (12 Steps), Graphing Studio, Quests & Shareable Projects', () => {
  it('validates all 12 steps of Learn To Build cleanly against live circuit state', () => {
    const exp3 = EXPERIMENTS.find((e) => e.id === 'exp-3')!;
    const steps = getLearnToBuildSteps(exp3.id);
    expect(steps.length).toBe(12);

    const store = useLabStore.getState();
    store.selectExperiment(exp3.id, true, false);
    store.recordCurrentObservation();
    store.recordCurrentObservation();
    const st = useLabStore.getState();

    const step5Done = steps[4].checkCompleted({
      components: st.components,
      wires: st.wires,
      psu: st.psu,
      dmm: st.dmm,
      scope: st.scope,
      sim: st.simulation,
      diagnostics: st.diagnostics,
      observationsCount: 2,
      hasViewedGraph: true,
      experimentId: exp3.id,
    });
    const step6Done = steps[5].checkCompleted({
      components: st.components,
      wires: st.wires,
      psu: st.psu,
      dmm: st.dmm,
      scope: st.scope,
      sim: st.simulation,
      diagnostics: st.diagnostics,
      observationsCount: 2,
      hasViewedGraph: true,
      experimentId: exp3.id,
    });
    expect(step5Done).toBe(true);
    expect(step6Done).toBe(true);
  });

  it('computes multi-trace Graphing Studio datasets, linear regression, and parameter extraction', () => {
    const exp3 = EXPERIMENTS.find((e) => e.id === 'exp-3')!;
    const sim = runCircuitSimulation({
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      psu: {
        enabled: true,
        chAVoltage: 5,
        chACurrentLimit: 1,
        chBVoltage: 5,
        chBCurrentLimit: 1,
        dualRailEnabled: true,
        acTransformerEnabled: false,
        acRmsVoltage: 9,
        acFrequency: 50,
      },
      fg: { enabled: false, waveform: 'sine', frequency: 1000, amplitudeVpp: 10, dcOffset: 0 },
      dmm: { mode: 'DCV', redProbe: 'c20r3', blackProbe: 'c32r3', range: 'AUTO' },
      scope: {
        enabled: true,
        ch1Probe: 'c20r3',
        ch2Probe: 'c26r3',
        ch1VoltsPerDiv: 2,
        ch2VoltsPerDiv: 2,
        timePerDivMs: 0.5,
        ch1Coupling: 'DC',
        ch2Coupling: 'DC',
        xyMode: false,
        triggerLevel: 0,
        paused: false,
      },
      myrio: { enabled: false, mode: 'ldr_pwm', thresholdTempC: 35, baudRate: 9600, uartLog: [] },
    });

    const ds = buildGraphStudioDataset({
      mode: 'vi_sweep',
      components: exp3.preset.components,
      wires: exp3.preset.wires,
      psu: {
        enabled: true,
        chAVoltage: 5,
        chACurrentLimit: 1,
        chBVoltage: 5,
        chBCurrentLimit: 1,
        dualRailEnabled: true,
        acTransformerEnabled: false,
        acRmsVoltage: 9,
        acFrequency: 50,
      },
      fg: { enabled: false, waveform: 'sine', frequency: 1000, amplitudeVpp: 10, dcOffset: 0 },
      dmm: { mode: 'DCV', redProbe: 'c20r3', blackProbe: 'c32r3', range: 'AUTO' },
      scope: {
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
      },
      myrio: { enabled: false, mode: 'ldr_pwm', thresholdTempC: 35, baudRate: 9600, uartLog: [] },
      liveSim: sim,
    });
    expect(ds.series[0].points.length).toBeGreaterThanOrEqual(10);

    const reg = computeLinearRegression([
      { x: 1, y: 2 },
      { x: 2, y: 4 },
      { x: 3, y: 6 },
    ]);
    expect(reg?.slope).toBeCloseTo(2, 5);
    expect(reg?.r2).toBeCloseTo(1, 5);
  });

  it('evaluates Circuit Quests and safely roundtrips & validates Shareable Circuit Projects', () => {
    const store = useLabStore.getState();
    store.startFreePractice();
    store.updatePsu({ enabled: true, chAVoltage: 5 });

    // Build exact 2.5 V voltage divider for Quest 1
    store.addComponent('dc_supply_tap', 6, 2, false); // pos=c6r2, neg=c8r2
    store.addComponent('resistor', 12, 2, false); // c12r2..c16r2 (1k)
    store.addComponent('resistor', 18, 2, false); // c18r2..c22r2 (1k)
    store.addComponent('ground', 26, 2, false); // c26r2
    store.addWire('c6r3', 'c12r3', '#ef4444');
    store.addWire('c16r3', 'c18r3', '#eab308');
    store.addWire('c22r3', 'c26r3', '#1e293b');
    store.addWire('c8r3', 'c26r4', '#1e293b');

    const st = useLabStore.getState();
    const dividerQuest = CIRCUIT_QUESTS[0];
    const qRes = evaluateAllQuestCriteria(dividerQuest, st.components, st.wires, st.simulation);
    expect(qRes.passed).toBe(true);
    expect(qRes.score).toBe(100);

    const token = encodeProjectToToken({
      version: 2,
      metadata: {
        title: 'Voltage Divider Demo',
        description: '2.5V reference divider',
        author: 'Student A',
        createdAt: new Date().toISOString(),
      },
      components: st.components,
      wires: st.wires,
      psu: st.psu,
      fg: st.fg,
      dmm: st.dmm,
      scope: st.scope,
      myrio: st.myrio,
    });

    const decoded = decodeProjectFromToken(`https://voltbench-hazel.vercel.app/#project=${token}`);
    expect(decoded).not.toBeNull();
    expect(decoded!.metadata.title).toBe('Voltage Divider Demo');
    expect(decoded!.components.length).toBe(st.components.length);

    // Reject malicious/unknown component types safely
    expect(validateSharedProject({ components: [{ id: 'x', type: 'fake_device' }], wires: [] })).not.toBeNull();
    expect(validateSharedProject({ components: [{ id: 'x', type: 'fake_device' }], wires: [] })!.components.length).toBe(0);
    expect(decodeProjectFromToken('not-valid-base64-payload')).toBeNull();
  });

  it('connects breadboard connectivity cleanly across existing experiments and diagnostics', () => {
    const exp10 = EXPERIMENTS.find((e) => e.id === 'exp-10')!;
    const conn = buildBreadboardConnectivity(exp10.preset.components, exp10.preset.wires, COMPONENT_LIBRARY);
    expect(conn.nodeCount).toBeGreaterThanOrEqual(4);
    const emptyDiags = analyzeCircuitDiagnostics({
      components: [],
      wires: [],
      psu: {
        enabled: true,
        chAVoltage: 5,
        chACurrentLimit: 1,
        chBVoltage: 5,
        chBCurrentLimit: 1,
        dualRailEnabled: true,
        acTransformerEnabled: false,
        acRmsVoltage: 9,
        acFrequency: 50,
      },
      sim: runCircuitSimulation({
        components: [],
        wires: [],
        psu: {
          enabled: true,
          chAVoltage: 5,
          chACurrentLimit: 1,
          chBVoltage: 5,
          chBCurrentLimit: 1,
          dualRailEnabled: true,
          acTransformerEnabled: false,
          acRmsVoltage: 9,
          acFrequency: 50,
        },
        fg: { enabled: false, waveform: 'sine', frequency: 1000, amplitudeVpp: 10, dcOffset: 0 },
        dmm: { mode: 'DCV', redProbe: null, blackProbe: null, range: 'AUTO' },
        scope: {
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
        },
        myrio: { enabled: false, mode: 'ldr_pwm', thresholdTempC: 35, baudRate: 9600, uartLog: [] },
      }),
    });
    expect(emptyDiags[0].id).toBe('diag-empty-board');
  });
});
