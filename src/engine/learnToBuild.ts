import { buildBreadboardConnectivity } from './breadboard';
import { EXPERIMENTS } from '../data/experiments';
import { buildConnectionGuide, evaluateReplicateStep } from './connectionGuide';
import {
  DmmState,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  RichDiagnostic,
  SimulationResult,
  Wire,
} from './types';

export interface LearnToBuildStep {
  stepNumber: number; // 1..12
  id: string;
  title: string;
  phaseLabel: string;
  instruction: string;
  explanation: string;
  requiresAction: boolean;
  actionHint?: string;
  checkCompleted: (ctx: {
    components: PlacedComponent[];
    wires: Wire[];
    psu: PowerSupplyState;
    dmm: DmmState;
    scope: OscilloscopeState;
    sim: SimulationResult;
    diagnostics: RichDiagnostic[];
    observationsCount: number;
    hasViewedGraph: boolean;
    experimentId: string;
  }) => boolean;
}

export function getLearnToBuildSteps(experimentId: string): LearnToBuildStep[] {
  const exp = EXPERIMENTS.find((e) => e.id === experimentId) ?? EXPERIMENTS[2];
  const guide = buildConnectionGuide(exp, false);
  const placeSteps = guide.filter((s) => s.kind === 'place');
  const wireSteps = guide.filter((s) => s.kind === 'wire');

  return [
    {
      stepNumber: 1,
      id: 'ltb-1',
      title: 'Step 1 — Understand the Circuit Diagram',
      phaseLabel: 'Theory & Objective',
      instruction: `Review Exp ${exp.number} (${exp.shortTitle}) and trace the schematic flow from input source to load and ground return.`,
      explanation: `${exp.aim} Notice how schematic symbols connect at named electrical nodes (N1, N2, ..., N0/GND).`,
      requiresAction: false,
      checkCompleted: () => true,
    },
    {
      stepNumber: 2,
      id: 'ltb-2',
      title: 'Step 2 — Identify Required Components',
      phaseLabel: 'Parts Inspection',
      instruction: `Inspect the ${exp.requiredComponents.length} component type(s) required: ${exp.apparatus.slice(0, 4).join(', ')}.`,
      explanation:
        'Each schematic symbol maps to a physical breadboard package with exact pinouts: resistors are non-polarized, diodes have a Cathode band, BJTs use C-B-E, and DIP ICs straddle the central trench.',
      requiresAction: false,
      checkCompleted: () => true,
    },
    {
      stepNumber: 3,
      id: 'ltb-3',
      title: 'Step 3 — Understand Pin Roles & Strip Rules',
      phaseLabel: 'Pin Mapping',
      instruction:
        'Click any symbol in the Schematic view on the left to highlight its corresponding 3D component and pin holes on the breadboard.',
      explanation:
        'Vertical 5-hole strips (A–E and F–J) short vertically across 5 holes, while top and bottom horizontal power rails run continuously across the board.',
      requiresAction: false,
      checkCompleted: () => true,
    },
    {
      stepNumber: 4,
      id: 'ltb-4',
      title: 'Step 4 — Plan the Breadboard Layout',
      phaseLabel: 'Spatial Layout',
      instruction: `Plan non-overlapping columns for ${exp.preset.components.length} component(s) so inputs flow left-to-right toward output and GND.`,
      explanation:
        'Good layout discipline keeps input sources on the left, active stages in the center, and ground returns clean on the black GND rail.',
      requiresAction: false,
      checkCompleted: () => true,
    },
    {
      stepNumber: 5,
      id: 'ltb-5',
      title: 'Step 5 — Place Components on the 3D Board',
      phaseLabel: 'Interactive Placement',
      instruction: `Place the required components on the 3D breadboard (${placeSteps.map((p) => p.componentLabel).join(', ')}).`,
      explanation:
        'Every placed component must occupy valid columns (1–63) without overlapping another part’s 1-hole clearance box. DIP ICs must bridge rows E and F.',
      requiresAction: true,
      actionHint: 'Click "Auto-Complete Placements" or drag parts onto the highlighted 3D holes.',
      checkCompleted: ({ components }) => {
        if (placeSteps.length === 0) return components.length > 0;
        const doneCount = placeSteps.filter((st) => evaluateReplicateStep(st, components, []).done).length;
        return doneCount >= Math.max(1, Math.min(placeSteps.length, components.length)) && components.length >= exp.preset.components.length;
      },
    },
    {
      stepNumber: 6,
      id: 'ltb-6',
      title: 'Step 6 — Connect the Jumper Wires',
      phaseLabel: 'Interactive Wiring',
      instruction: `Use the Wire Tool (W) in 3D to route ${wireSteps.length} net connections—starting with +V supply (Red), GND returns (Black), then signal paths.`,
      explanation:
        'GND terminals only accept black GND wires; connecting a live +V signal into a GND hole is blocked to prevent direct shorts.',
      requiresAction: true,
      actionHint: 'Follow the glowing cyan target holes on the 3D breadboard (or check remaining wires in the guide).',
      checkCompleted: ({ components, wires }) => {
        if (wireSteps.length === 0) return wires.length > 0;
        const doneWires = wireSteps.filter((st) => evaluateReplicateStep(st, components, wires).done).length;
        return doneWires >= wireSteps.length;
      },
    },
    {
      stepNumber: 7,
      id: 'ltb-7',
      title: 'Step 7 — Verify the Circuit Diagnostics',
      phaseLabel: 'Live Checker',
      instruction: 'Confirm zero electrical errors (floating pins, polarity flips, shorts, or missing GND) in Live Diagnostics.',
      explanation:
        'Before turning on power, engineers inspect every net for accidental shorts and reversed polarized parts.',
      requiresAction: true,
      actionHint: 'Resolve any red Error cards shown in Diagnostics before energizing.',
      checkCompleted: ({ diagnostics }) =>
        diagnostics.filter((d) => d.severity === 'error').length === 0,
    },
    {
      stepNumber: 8,
      id: 'ltb-8',
      title: 'Step 8 — Power the Circuit Safely',
      phaseLabel: 'Power Up',
      instruction: 'Enable the Power Supply (or Function Generator for AC experiments) using the nominal experiment voltage.',
      explanation: `Nominal stimulus: ${exp.preset.powerSupply?.chAVoltage !== undefined ? `Ch A = ${exp.preset.powerSupply.chAVoltage} V` : exp.preset.powerSupply?.acTransformerEnabled ? '9-0-9 V 50 Hz AC' : 'Function Generator AC'}.`,
      requiresAction: true,
      actionHint: 'Toggle Power Supply OUT ON in the Instruments panel.',
      checkCompleted: ({ psu }) => psu.enabled || exp.preset.funcGen?.enabled === true,
    },
    {
      stepNumber: 9,
      id: 'ltb-9',
      title: 'Step 9 — Take Virtual Measurements',
      phaseLabel: 'Probing (DMM / CRO)',
      instruction: 'Attach DMM Red (+)/Black (−) probes or CRO CH1/CH2 probes in 3D to read live nodal voltages or waveforms.',
      explanation:
        'The DMM and CRO sample the actual solved MNA operating point and Backward-Euler transient waveforms at the probed nodes.',
      requiresAction: true,
      actionHint: 'Click "Place Red (+)" or "Place CH1" and click any connected breadboard hole.',
      checkCompleted: ({ dmm, scope }) =>
        Boolean((dmm.redProbe && dmm.blackProbe) || (scope.enabled && scope.ch1Probe)),
    },
    {
      stepNumber: 10,
      id: 'ltb-10',
      title: 'Step 10 — Record Experimental Readings',
      phaseLabel: 'Observation Table',
      instruction: 'Capture at least 2 readings (manual Record Reading or Auto-Sweep) into the observation log.',
      explanation: 'Recording multiple bias points reveals linear Ohm regions, diode knee voltages, and transistor transfer curves.',
      requiresAction: true,
      actionHint: 'Click "Auto-Sweep" or "Capture Readings" in this tutorial / Bottom Panel.',
      checkCompleted: ({ observationsCount }) => observationsCount >= 2,
    },
    {
      stepNumber: 11,
      id: 'ltb-11',
      title: 'Step 11 — Plot & Interpret Characteristic Graphs',
      phaseLabel: 'Graph Studio',
      instruction: 'Open the Graph preview or Graphing Studio to plot the measured characteristic curve and inspect extracted slope/knee values.',
      explanation: exp.expectedGraphDescription,
      requiresAction: true,
      actionHint: 'Click "Plot Graph" below once ≥ 2 readings are recorded.',
      checkCompleted: ({ hasViewedGraph, observationsCount }) => hasViewedGraph && observationsCount >= 2,
    },
    {
      stepNumber: 12,
      id: 'ltb-12',
      title: 'Step 12 — Understand the Physics & Result',
      phaseLabel: 'Conclusion',
      instruction: 'Review the physical conclusion and verify all learning outcomes for this circuit.',
      explanation: `${exp.expectedTrend} Result: ${exp.resultTemplate}`,
      requiresAction: false,
      checkCompleted: () => true,
    },
  ];
}
