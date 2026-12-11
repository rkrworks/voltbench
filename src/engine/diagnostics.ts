import { COMPONENT_LIBRARY } from '../data/components';
import {
  buildBreadboardConnectivity,
  formatHoleLabel,
  getComponentPinHoles,
  getIntrinsicStripKey,
  parseMainHoleId,
} from './breadboard';
import { formatCurrent, formatVoltage } from './colorCode';
import { findBestLowerGroundRailHole, getGroundDiagnostics } from './gnd';
import {
  ComponentType,
  HoleId,
  PlacedComponent,
  PowerSupplyState,
  RichDiagnostic,
  SimulationResult,
  Wire,
  WorkMode,
} from './types';

function isHoleWiredOrShared(
  holeId: HoleId,
  selfCompId: string,
  components: PlacedComponent[],
  wires: Wire[]
): boolean {
  const strip = getIntrinsicStripKey(holeId);
  for (const w of wires) {
    if (getIntrinsicStripKey(w.from) === strip || getIntrinsicStripKey(w.to) === strip) {
      return true;
    }
  }
  for (const other of components) {
    if (other.id === selfCompId) continue;
    const def = COMPONENT_LIBRARY[other.type];
    if (!def) continue;
    const pins = getComponentPinHoles(other, def);
    for (const h of Object.values(pins)) {
      if (getIntrinsicStripKey(h) === strip) return true;
    }
  }
  return false;
}

const SOURCE_TYPES = new Set<ComponentType>([
  'dc_supply_tap',
  'battery',
  'ac_transformer',
  'func_gen_tap',
]);

/**
 * General-purpose live electrical diagnostics engine for both Free Practice (Circuit Studio)
 * and Guided Curriculum modes. Strictly grounded in breadboard topology & MNA solver outputs.
 */
export function analyzeCircuitDiagnostics(params: {
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  sim: SimulationResult;
  workMode?: WorkMode;
  experimentId?: string;
}): RichDiagnostic[] {
  const { components, wires, psu, sim, workMode = 'independent', experimentId } = params;
  const results: RichDiagnostic[] = [];
  const isInspectionExperiment = workMode === 'guided' && (experimentId === 'exp-1' || experimentId === 'exp-2');

  if (components.length === 0) {
    results.push({
      id: 'diag-empty-board',
      severity: 'info',
      title: 'Empty Breadboard',
      category: 'Workspace',
      whyMatters: 'Place components from the Circuit Studio catalogue and wire them together to begin simulating.',
      suggestion: 'Drag a DC Power Supply Tap, Resistor, LED, and Ground onto the 3D board to build your first circuit.',
      certainty: 'high',
    });
    return results;
  }

  const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);
  const hasAnySource = components.some((c) => SOURCE_TYPES.has(c.type));
  const hasDcTap = components.some((c) => c.type === 'dc_supply_tap');

  // 1. Power Supply Disabled while dc_supply_tap is present & wired
  if (hasDcTap && !psu.enabled) {
    const tap = components.find((c) => c.type === 'dc_supply_tap');
    results.push({
      id: 'diag-psu-off',
      severity: 'warning',
      title: 'Bench DC Power Supply Is OFF',
      category: 'Supply',
      componentId: tap?.id,
      whyMatters: 'DC Supply Taps output 0 V while the bench power supply master output is turned OFF.',
      evidence: 'PSU Output State = OFF',
      suggestion: 'Turn ON the DC Power Supply output in the Instruments panel.',
      certainty: 'high',
      fix: {
        label: 'Enable DC Supply Output',
        description: 'Turn ON the main bench Power Supply output.',
        kind: 'enable_psu',
      },
    });
  }

  // 2. Conflicting ideal voltage sources connected directly to the same node pair
  const activePosNodes = new Map<number, PlacedComponent[]>();
  for (const comp of components) {
    if (!SOURCE_TYPES.has(comp.type)) continue;
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    const hotHole = pins['pos'] ?? pins['sig'] ?? pins['ac1'];
    if (!hotHole) continue;
    const node = conn.getNodeForHole(hotHole);
    if (node > 0) {
      const list = activePosNodes.get(node) ?? [];
      list.push(comp);
      activePosNodes.set(node, list);
    }
  }
  for (const [node, list] of activePosNodes.entries()) {
    if (list.length > 1) {
      results.push({
        id: `diag-conflict-src-${node}`,
        severity: 'error',
        title: `Conflicting Voltage Sources on Node N${node}`,
        category: 'Power Conflict',
        componentId: list[0].id,
        netNode: node,
        whyMatters: 'Connecting two independent voltage sources directly in parallel on the same node causes excessive circulating current.',
        evidence: `${list.map((c) => c.label).join(' & ')} both drive Node N${node}.`,
        suggestion: 'Remove one source or isolate them through series resistors.',
        certainty: 'high',
      });
    }
  }

  // 3. Per-component pin connectivity, polarity, ratings & operating-region diagnostics
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    const simC = sim.components[comp.id];

    // Check unconnected pins if component has >= 1 wired pin (or in wired circuit)
    const pinEntries = def.pins.map((p) => ({
      pin: p,
      hole: pins[p.id],
      connected: isHoleWiredOrShared(pins[p.id], comp.id, components, wires),
    }));
    const wiredCount = pinEntries.filter((p) => p.connected).length;

    if (!isInspectionExperiment && hasAnySource && wiredCount === 0 && comp.type !== 'ground') {
      results.push({
        id: `diag-unwired-${comp.id}`,
        severity: 'info',
        title: `${comp.label} Is Not Connected`,
        category: 'Topology',
        componentId: comp.id,
        holeIds: pinEntries.map((p) => p.hole),
        whyMatters: 'Unconnected components cannot carry current or influence node voltages.',
        suggestion: `Connect wires from ${comp.label}'s terminal strips into your circuit.`,
        certainty: 'high',
      });
      continue;
    }

    // Critical partially floating pins
    if (!isInspectionExperiment && wiredCount > 0) {
      const mandatoryIds =
        comp.type === 'opamp_741'
          ? ['p2', 'p3', 'p4', 'p6', 'p7']
          : comp.type === 'opamp_358'
            ? ['p1', 'p2', 'p3', 'p4', 'p8']
            : comp.type === 'ic_555'
              ? ['p1', 'p2', 'p3', 'p6', 'p8']
              : comp.type === 'lm35'
                ? ['vcc', 'vout', 'gnd']
                : def.pins.map((p) => p.id);

      const missingMandatory = pinEntries.filter(
        (pe) => mandatoryIds.includes(pe.pin.id) && !pe.connected
      );
      if (missingMandatory.length > 0 && missingMandatory.length < def.pins.length) {
        const firstMiss = missingMandatory[0];
        results.push({
          id: `diag-floating-pin-${comp.id}-${firstMiss.pin.id}`,
          severity: 'warning',
          title: `${comp.label} Pin "${firstMiss.pin.label}" Is Floating`,
          category: 'Floating Pin',
          componentId: comp.id,
          pinId: firstMiss.pin.id,
          holeIds: [firstMiss.hole],
          whyMatters: 'A floating IC supply or component pin leaves part of the branch open-circuit or undefined.',
          evidence: `Unconnected pins on ${comp.label}: ${missingMandatory.map((m) => m.pin.label).join(', ')}`,
          suggestion:
            firstMiss.pin.role === 'gnd'
              ? `Connect ${firstMiss.pin.label} downward to the Lower GND Rail (− / 0 V) with a black jumper wire.`
              : `Wire ${firstMiss.pin.label} to the appropriate signal or supply node.`,
          certainty: 'high',
          fix:
            firstMiss.pin.role === 'gnd'
              ? (() => {
                  const pMain = parseMainHoleId(firstMiss.hole);
                  const dest = findBestLowerGroundRailHole(pMain?.col ?? comp.col, components, wires);
                  return {
                    label: 'Route Down to Lower GND Rail',
                    description: `Add a black GND jumper downward from ${comp.label} ${firstMiss.pin.label} to ${formatHoleLabel(dest)}.`,
                    kind: 'connect_gnd' as const,
                    componentId: comp.id,
                    fromHole: firstMiss.hole,
                    toHole: dest,
                  };
                })()
              : undefined,
        });
      }
    }

    // Component electrical checks using solved operating point
    if (!simC || wiredCount === 0) continue;

    // Power rating check on resistors
    if (comp.type === 'resistor' || comp.type === 'variable_resistor') {
      const maxW = comp.props.powerRatingW ?? 0.25;
      if (simC.power > maxW) {
        results.push({
          id: `diag-power-${comp.id}`,
          severity: 'warning',
          title: `${comp.label} Exceeding Power Rating`,
          category: 'Over-Rating',
          componentId: comp.id,
          whyMatters: `Dissipating ${(simC.power * 1000).toFixed(0)} mW exceeds the ${(maxW * 1000).toFixed(0)} mW resistor rating.`,
          evidence: `P = ${(simC.power * 1000).toFixed(1)} mW, I = ${formatCurrent(simC.current)}`,
          suggestion: 'Increase resistor value, lower supply voltage, or increase power rating in the Inspector.',
          certainty: 'high',
        });
      }
    }

    // Reversed or over-voltage Electrolytic Capacitor
    if (comp.type === 'capacitor_electrolytic') {
      const vCap = (simC.pinVoltages['pos'] ?? 0) - (simC.pinVoltages['neg'] ?? 0);
      const maxV = comp.props.voltageRating ?? 25;
      if (vCap < -0.35 && wiredCount >= 2) {
        results.push({
          id: `diag-cap-rev-${comp.id}`,
          severity: 'error',
          title: `Electrolytic Capacitor ${comp.label} Reverse-Polarized`,
          category: 'Polarity',
          componentId: comp.id,
          holeIds: [pins['pos'], pins['neg']],
          whyMatters: 'Electrolytic capacitors are polarized; reverse DC bias above ~0.3 V can damage the dielectric.',
          evidence: `V(+) − V(−) = ${formatVoltage(vCap)}`,
          suggestion: `Rotate ${comp.label} 180° so Anode (+) is at the higher potential.`,
          certainty: 'high',
          fix: {
            label: `Rotate ${comp.label} 180°`,
            description: `Flip ${comp.label} orientation to match circuit polarity.`,
            kind: 'rotate_component',
            componentId: comp.id,
          },
        });
      } else if (Math.abs(vCap) > maxV) {
        results.push({
          id: `diag-cap-vrating-${comp.id}`,
          severity: 'warning',
          title: `${comp.label} Over-Voltage (${Math.abs(vCap).toFixed(1)} V > ${maxV} V)`,
          category: 'Over-Rating',
          componentId: comp.id,
          whyMatters: `Applied capacitor voltage exceeds its ${maxV} V rated working voltage.`,
          suggestion: 'Reduce supply voltage or choose a higher voltage rating in the Inspector.',
          certainty: 'high',
        });
      }
    }

    // Diode & LED reverse-bias check
    if (comp.type === 'led' && wiredCount >= 2) {
      const vd = (simC.pinVoltages['anode'] ?? 0) - (simC.pinVoltages['cathode'] ?? 0);
      if (vd < -0.5) {
        results.push({
          id: `diag-led-rev-${comp.id}`,
          severity: 'warning',
          title: `${comp.label} Is Reverse-Biased (Off)`,
          category: 'Polarity',
          componentId: comp.id,
          holeIds: [pins['anode'], pins['cathode']],
          whyMatters: 'LEDs only emit light when Anode (+) is more positive than Cathode (−) by ~1.8–3.0 V.',
          evidence: `Vd = ${formatVoltage(vd)}`,
          suggestion: `Rotate ${comp.label} 180° if you intended it to conduct.`,
          certainty: 'medium',
          fix: {
            label: `Flip ${comp.label} Polarity`,
            description: `Rotate ${comp.label} to forward bias orientation.`,
            kind: 'rotate_component',
            componentId: comp.id,
          },
        });
      }
    }

    // Op-Amp rail polarity check (V+ <= V-)
    if (comp.type === 'opamp_741' || comp.type === 'opamp_358') {
      const vPos = simC.pinVoltages[comp.type === 'opamp_741' ? 'p7' : 'p8'] ?? 0;
      const vNeg = simC.pinVoltages['p4'] ?? 0;
      if (wiredCount >= 2 && vPos <= vNeg + 0.5 && (Math.abs(vPos) > 0.1 || Math.abs(vNeg) > 0.1)) {
        results.push({
          id: `diag-opamp-rails-${comp.id}`,
          severity: 'error',
          title: `${comp.label} Supply Rails Invalid or Swapped`,
          category: 'IC Power',
          componentId: comp.id,
          whyMatters: 'Op-amp V+ must exceed V− by at least 2 V for linear amplification.',
          evidence: `V+ = ${formatVoltage(vPos)}, V− = ${formatVoltage(vNeg)}`,
          suggestion: 'Connect positive rail (+15 V / +5 V) to V+ and negative rail (−15 V / GND) to V− (Pin 4).',
          certainty: 'high',
        });
      }
    }

    // BJT Cutoff advisory when wired into a circuit
    if ((comp.type === 'bjt_npn' || comp.type === 'bjt_pnp') && wiredCount === 3) {
      if (simC.region === 'Cutoff' && Math.abs((simC.pinVoltages['c'] ?? 0) - (simC.pinVoltages['e'] ?? 0)) > 0.5) {
        results.push({
          id: `diag-bjt-cutoff-${comp.id}`,
          severity: 'info',
          title: `${comp.label} In Cutoff Region`,
          category: 'Operating Point',
          componentId: comp.id,
          whyMatters: 'Base-emitter junction is below ~0.6 V, so collector current IC ≈ 0.',
          evidence: `VBE = ${formatVoltage(Number(simC.extra?.vbe ?? 0))}`,
          suggestion: 'Apply base bias through a series base resistor (e.g., VBB > 0.7 V) to enter Active/Saturation.',
          certainty: 'medium',
        });
      }
    }
  }

  // 4. Forward existing solver & GND diagnostics without duplicates
  for (const d of sim.diagnostics) {
    const already = results.some((r) => r.id === d.id);
    if (!already) {
      results.push({
        id: d.id,
        severity: d.severity,
        title: d.title,
        category: d.id.includes('gnd') ? 'Ground' : d.id.includes('short') ? 'Short Circuit' : 'Solver',
        componentId: d.componentId,
        holeIds: d.holeIds,
        whyMatters: d.message,
        suggestion: d.message,
        certainty: 'high',
      });
    }
  }

  const gndDiags = getGroundDiagnostics(components, wires, conn);
  for (const gd of gndDiags) {
    if (!results.some((r) => r.id === gd.id)) {
      results.push({
        id: gd.id,
        severity: gd.severity,
        title: gd.title,
        category: 'Ground',
        componentId: gd.componentId,
        holeIds: gd.holeIds,
        whyMatters: gd.message,
        suggestion: 'Ensure dedicated GND pins and return paths terminate cleanly to GND (0 V).',
        certainty: 'high',
      });
    }
  }

  // 5. Healthy summary when active wired circuit has zero errors & zero warnings
  const errors = results.filter((r) => r.severity === 'error');
  const warnings = results.filter((r) => r.severity === 'warning');
  if (errors.length === 0 && warnings.length === 0 && sim.converged && wires.length > 0 && hasAnySource) {
    results.unshift({
      id: 'diag-healthy',
      severity: 'success',
      title: 'Circuit Electrically Healthy',
      category: 'Verified',
      whyMatters: `MNA solver converged cleanly in ${sim.iterations} iteration(s) with no polarity, ground, or over-current faults.`,
      evidence: `${Object.keys(sim.nodeVoltages).length - 1} active node(s) solved.`,
      suggestion: 'Probe nodes with the DMM or Oscilloscope, or capture measurements in the Graphing Studio.',
      certainty: 'high',
    });
  }

  return results;
}
