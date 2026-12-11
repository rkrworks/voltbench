import { describe, expect, it } from 'vitest';
import { COMPONENT_LIBRARY } from '../data/components';
import { useLabStore } from '../store/labStore';
import {
  buildBreadboardConnectivity,
  getComponentPinHoles,
  getRailSegmentHoles,
  getSplitAwareStripKey,
} from './breadboard';
import {
  findBestLowerGroundRailHole,
  GND_WIRE_COLOR,
  isDownwardGroundWire,
  traceGroundConnectionPath,
  validateWireConnection,
} from './gnd';
import { runCircuitSimulation } from './solver';
import { buildTerminalInspection, getComponentPinTerminalMeta } from './terminalTooltip';
import {
  ComponentType,
  DmmState,
  FunctionGeneratorState,
  MyRioState,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
} from './types';

const TEST_PSU: PowerSupplyState = {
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

const TEST_FG: FunctionGeneratorState = {
  enabled: false,
  waveform: 'sine',
  frequency: 1000,
  amplitudeVpp: 5,
  dcOffset: 0,
};

const TEST_DMM: DmmState = {
  mode: 'DCV',
  redProbe: null,
  blackProbe: null,
  range: 'AUTO',
};

const TEST_SCOPE: OscilloscopeState = {
  enabled: false,
  ch1Probe: null,
  ch2Probe: null,
  ch1VoltsPerDiv: 2,
  ch2VoltsPerDiv: 2,
  timePerDivMs: 2,
  ch1Coupling: 'DC',
  ch2Coupling: 'DC',
  xyMode: false,
  triggerLevel: 0,
  paused: false,
};

const TEST_MYRIO: MyRioState = {
  enabled: false,
  mode: 'ldr_pwm',
  thresholdTempC: 35,
  baudRate: 9600,
  uartLog: [],
};

describe('Smart Terminal Tooltips & Breadboard Ground Routing', () => {
  it('covers all component categories in COMPONENT_LIBRARY with accurate terminal metadata', () => {
    const categories = new Set<string>();
    const allTypes = Object.keys(COMPONENT_LIBRARY) as ComponentType[];

    for (const type of allTypes) {
      const def = COMPONENT_LIBRARY[type];
      categories.add(def.category);
      const comp: PlacedComponent = {
        id: `test-${type}`,
        type,
        label: def.shortName,
        col: 15,
        row: def.isDip ? 4 : 2,
        rotation: 0,
        props: { ...def.defaultProps },
      };
      const pinHoles = getComponentPinHoles(comp, def);
      const sim = runCircuitSimulation({
        components: [comp],
        wires: [],
        psu: TEST_PSU,
        fg: TEST_FG,
        dmm: TEST_DMM,
        scope: TEST_SCOPE,
        myrio: TEST_MYRIO,
      });

      for (const pin of def.pins) {
        const meta = getComponentPinTerminalMeta(comp, pin.id, [comp], [], TEST_PSU, TEST_FG);
        const inspection = buildTerminalInspection({
          holeId: pinHoles[pin.id],
          compPin: { comp, pinId: pin.id },
          components: [comp],
          wires: [],
          sim,
          psu: TEST_PSU,
          fg: TEST_FG,
        });

        expect(meta.pinNumber).toBeGreaterThanOrEqual(1);
        expect(meta.terminalName.length).toBeGreaterThan(0);
        expect(meta.polarityText.length).toBeGreaterThan(0);
        expect(meta.functionDescription.length).toBeGreaterThan(10);
        expect(inspection.coordinateLabel.length).toBeGreaterThan(0);
      }
    }

    expect(categories).toContain('passive');
    expect(categories).toContain('semiconductor');
    expect(categories).toContain('ic');
    expect(categories).toContain('source');
    expect(categories).toContain('control');
    expect(categories).toContain('sensor');
    expect(categories).toContain('output');
  });

  it('never assigns positive/negative polarity to non-polarized parts (R, ceramic C, L, pot)', () => {
    const nonPolarized: ComponentType[] = [
      'resistor',
      'variable_resistor',
      'potentiometer',
      'capacitor_ceramic',
      'inductor',
      'switch_spst',
      'switch_spdt',
      'push_button',
      'ldr',
      'thermistor_ntc',
      'lamp',
    ];

    for (const type of nonPolarized) {
      const def = COMPONENT_LIBRARY[type];
      const comp: PlacedComponent = {
        id: `np-${type}`,
        type,
        label: type.toUpperCase(),
        col: 10,
        row: 2,
        rotation: 0,
        props: { ...def.defaultProps },
      };
      for (const pin of def.pins) {
        const meta = getComponentPinTerminalMeta(comp, pin.id, [comp], [], TEST_PSU, TEST_FG);
        expect(meta.polarity).toBe('non_polarized');
        expect(meta.polarityText).toContain('Non-Polarized');
      }
    }
  });

  it('distinguishes Anode (+), Cathode (-), Electrolytic (+/-), BJT, MOSFET, and Op-Amp terminals accurately', () => {
    const led: PlacedComponent = {
      id: 'd-led',
      type: 'led',
      label: 'D1',
      col: 10,
      row: 2,
      rotation: 0,
      props: { ledColor: 'red', vf: 1.8 },
    };
    const ledAnode = getComponentPinTerminalMeta(led, 'anode', [led], []);
    const ledCathode = getComponentPinTerminalMeta(led, 'cathode', [led], []);
    expect(ledAnode.polarity).toBe('positive');
    expect(ledAnode.terminalName).toBe('Anode');
    expect(ledAnode.functionDescription.toLowerCase()).toContain('enters');
    expect(ledCathode.polarity).toBe('negative');
    expect(ledCathode.terminalName).toBe('Cathode');
    expect(ledCathode.functionDescription.toLowerCase()).toContain('exits');

    const cap: PlacedComponent = {
      id: 'c-el',
      type: 'capacitor_electrolytic',
      label: 'C1',
      col: 16,
      row: 2,
      rotation: 0,
      props: { capacitance: 470e-6 },
    };
    expect(getComponentPinTerminalMeta(cap, 'pos', [cap], []).polarity).toBe('positive');
    expect(getComponentPinTerminalMeta(cap, 'neg', [cap], []).polarity).toBe('negative');
    expect(getComponentPinTerminalMeta(cap, 'pos', [cap], []).configuredValue).toContain('470');

    const bjt: PlacedComponent = {
      id: 'q1',
      type: 'bjt_npn',
      label: 'Q1',
      col: 24,
      row: 2,
      rotation: 0,
      props: { beta: 110, partNumber: 'SL100' },
    };
    const bjtBase = getComponentPinTerminalMeta(bjt, 'b', [bjt], []);
    expect(bjtBase.terminalName).toContain('Base');
    expect(bjtBase.pinMappingText).toContain('NPN');
    expect(bjtBase.pinMappingText).toContain('1:C');

    const mosfet: PlacedComponent = {
      id: 'm1',
      type: 'mosfet_n',
      label: 'M1',
      col: 30,
      row: 2,
      rotation: 0,
      props: { partNumber: '2N7000', vth: 2.0 },
    };
    const mosGate = getComponentPinTerminalMeta(mosfet, 'g', [mosfet], []);
    expect(mosGate.terminalName).toContain('Gate');
    expect(mosGate.configuredValue).toContain('Vth');

    const op741: PlacedComponent = {
      id: 'u1',
      type: 'opamp_741',
      label: 'U1',
      col: 38,
      row: 4,
      rotation: 0,
      props: { partNumber: 'LM741' },
    };
    expect(getComponentPinTerminalMeta(op741, 'p3', [op741], []).polarity).toBe('positive');
    expect(getComponentPinTerminalMeta(op741, 'p2', [op741], []).polarity).toBe('negative');
    expect(getComponentPinTerminalMeta(op741, 'p6', [op741], []).polarity).toBe('output');
    expect(getComponentPinTerminalMeta(op741, 'p7', [op741], []).polarity).toBe('positive');
    expect(getComponentPinTerminalMeta(op741, 'p4', [op741], []).polarity).toBe('negative');
  });

  it('distinguishes continuous vs split power rail segments without false connectivity', () => {
    // Default continuous mode preserves existing strip continuity
    expect(getSplitAwareStripKey('rail:top+:3', false)).toBe(getSplitAwareStripKey('rail:top+:57', false));
    expect(getRailSegmentHoles('rail:top+:10', false)).toHaveLength(50);

    // Split rails mode separates left (3..31) and right (33..61) horizontally
    expect(getSplitAwareStripKey('rail:top+:3', true)).not.toBe(getSplitAwareStripKey('rail:top+:57', true));
    const leftSeg = getRailSegmentHoles('rail:top+:10', true);
    const rightSeg = getRailSegmentHoles('rail:top+:45', true);
    expect(leftSeg).toHaveLength(25);
    expect(rightSeg).toHaveLength(25);
    expect(leftSeg).not.toContain('rail:top+:45');

    // In split mode, unbridged right-half negative rail stays isolated (not grounded!)
    const splitConn = buildBreadboardConnectivity([], [], COMPONENT_LIBRARY, [], true);
    expect(splitConn.getNodeForHole('rail:bot-:10')).toBe(0);
    expect(splitConn.getNodeForHole('rail:bot-:45')).not.toBe(0);

    const sim = runCircuitSimulation({
      components: [],
      wires: [],
      psu: TEST_PSU,
      fg: TEST_FG,
      dmm: TEST_DMM,
      scope: TEST_SCOPE,
      myrio: TEST_MYRIO,
      splitRails: true,
    });
    const isolatedInfo = buildTerminalInspection({
      holeId: 'rail:bot-:45',
      components: [],
      wires: [],
      sim,
      psu: TEST_PSU,
      fg: TEST_FG,
      conn: splitConn,
      splitRails: true,
    });
    expect(isolatedInfo.connectedToGround).toBe(false);
    expect(isolatedInfo.railInfo?.segment).toBe('right');
  });

  it('keeps component coordinates, attached wires, and pin tooltips synchronized on move and rotation', () => {
    const store = useLabStore.getState();
    store.startFreePractice();
    const res = store.addComponent('resistor', 12, 2)!;
    const w = store.addWire('c12r4', 'rail:top+:12', '#ef4444', 'Feed')!;
    expect(w).toBeTruthy();

    // Move component and verify both coordinate tooltip and connected wire follow cleanly
    store.beginComponentDrag(res.id);
    const moved = store.moveComponent(res.id, 20, 2, true);
    store.commitComponentDrag();
    expect(moved).toBe(true);

    // Rotate 90 deg (p2 shifts vertically to col 20 row 6)
    const rotOk = store.rotateComponent(res.id);
    expect(rotOk).toBe(true);

    const next = useLabStore.getState();
    const updatedRes = next.components.find((c) => c.id === res.id)!;
    const pinHoles = getComponentPinHoles(updatedRes, COMPONENT_LIBRARY.resistor);
    const info = buildTerminalInspection({
      holeId: pinHoles['p1'],
      compPin: { comp: updatedRes, pinId: 'p1' },
      components: next.components,
      wires: next.wires,
      sim: next.simulation,
      psu: next.psu,
      fg: next.fg,
    });
    expect(info.coordinateLabel).toBe('C20');
    expect(info.polarity).toBe('non_polarized');
    expect(info.connectedWires.length).toBeGreaterThanOrEqual(1);
    expect(info.connectedWireIds).toContain(w.id);
  });

  it('routes dedicated ground pins cleanly downward to Lower GND Rail without joining unrelated nets', () => {
    const store = useLabStore.getState();
    store.startFreePractice();
    const psuTap = store.addComponent('dc_supply_tap', 10, 2)!;
    const rLoad = store.addComponent('resistor', 16, 2)!;
    const led = store.addComponent('led', 24, 2)!;

    // Positive feed: PSU(+) -> R1(p1), R1(p2) -> LED(Anode)
    store.addWire('c10r3', 'c16r3', '#ef4444', '+5V');
    store.addWire('c20r3', 'c24r3', '#eab308');

    // Floating unrelated resistor R2 on col 40..44 (should remain isolated!)
    const rIso = store.addComponent('resistor', 40, 2)!;

    // Route LED Cathode downward to Lower GND Rail explicitly
    const gndWire = store.routeHoleToLowerGroundRail('c26r4', 'LED GND')!;
    expect(gndWire).toBeTruthy();
    expect(gndWire.color).toBe(GND_WIRE_COLOR);
    expect(gndWire.to.startsWith('rail:bot-:')).toBe(true);
    expect(isDownwardGroundWire(gndWire)).toBe(true);

    // Best lower ground hole chooser avoids already-occupied holes
    const nextLower = findBestLowerGroundRailHole(
      26,
      useLabStore.getState().components,
      useLabStore.getState().wires
    );
    expect(nextLower).not.toBe(gndWire.to);
    expect(nextLower.startsWith('rail:bot-:')).toBe(true);

    // Trace ground path highlights the downward ground wire accurately
    const st = useLabStore.getState();
    const gndTrace = traceGroundConnectionPath('c26r3', st.components, st.wires, false);
    expect(gndTrace.connectedToGnd).toBe(true);
    expect(gndTrace.reachesLowerGndRail).toBe(true);
    expect(gndTrace.pathWireIds).toContain(gndWire.id);

    // Unrelated resistor R2 stays floating (never silently grounded!)
    const isoPin = getComponentPinHoles(rIso, COMPONENT_LIBRARY.resistor)['p1'];
    const isoInfo = buildTerminalInspection({
      holeId: isoPin,
      compPin: { comp: rIso, pinId: 'p1' },
      components: st.components,
      wires: st.wires,
      sim: st.simulation,
      psu: st.psu,
      fg: st.fg,
    });
    expect(isoInfo.isFloating).toBe(true);
    expect(isoInfo.connectedToGround).toBe(false);

    // Supply (+) wire to GND rail must still be strictly blocked by validateWireConnection
    const shortTry = validateWireConnection('c10r3', 'rail:bot-:10', '#ef4444', st.components, st.wires);
    expect(shortTry.allowed).toBe(false);
    expect(psuTap.id).toBeTruthy();
    expect(rLoad.id).toBeTruthy();
    expect(led.id).toBeTruthy();
  });
});
