import React, { useEffect } from 'react';
import {
  Activity,
  BookOpen,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Cpu,
  GraduationCap,
  ShieldAlert,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useLabStore } from '../../store/labStore';

interface TutorialStep {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: { label: string; detail: string }[];
  shortcutHint?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    badge: 'Step 1 of 8 • Overview',
    title: 'Welcome to VoltBench (CBIT R-26 Lab)',
    subtitle: 'A real MNA & transient circuit simulator built for all 13 CBIT Basic Electronics experiments.',
    description:
      'VoltBench combines an 840-point interactive breadboard, live schematic view, synchronized 3D workbench, and functional virtual instruments so you can build, test, and verify circuits right in your browser.',
    highlights: [
      { label: 'Left Sidebar', detail: 'Switch between the 13 CBIT R-26 Experiments, 32-part Component Library, and Saved Circuits.' },
      { label: 'Center Canvas', detail: 'Switch seamlessly between 2D Board, Schematic, and 3D View—every edit stays in sync.' },
      { label: 'Right Sidebar', detail: 'Operate Bench Instruments, inspect selected components, or follow the Lab Guide.' },
      { label: 'Bottom Panel', detail: 'Record live Observations, plot interactive characteristic Graphs, and inspect diagnostics.' },
    ],
    shortcutHint: 'Tip: Press Ctrl + K anytime to open the Command Palette.',
    icon: GraduationCap,
  },
  {
    id: 'experiments',
    badge: 'Step 2 of 8 • Curriculum',
    title: 'Pick an Experiment & Choose Your Mode',
    subtitle: 'All 13 CBIT R-26 experiments come with exact part numbers, formulas, and reference presets.',
    description:
      'Open the Experiments tab on the left to load any lab from Exp 1 (Colour Codes) through Exp 13 (myRIO LM35 + HC-05 Bluetooth). You can also switch between three distinct learning modes in the top bar:',
    highlights: [
      { label: 'Guided Mode', detail: 'Loads the working reference circuit with step-by-step explanations and Learn Mode notes.' },
      { label: 'Replicate Mode', detail: 'Clears the board and guides you hole-by-hole with glowing targets for exam practice.' },
      { label: 'Free Build', detail: 'Hides the connection guide so you can wire circuits independently from memory.' },
    ],
    shortcutHint: 'Use the Reset button in the top bar anytime to reload the nominal CBIT preset.',
    icon: BookOpen,
  },
  {
    id: 'building',
    badge: 'Step 3 of 8 • Breadboard Controls',
    title: 'Place, Move, Rotate & Wire Components',
    subtitle: 'Authentic 840-point electrical strips: horizontal rails, 5-hole vertical strips, and central DIP trench.',
    description:
      'Drag any part from the Components tab onto the breadboard. Hovering a hole highlights every hole electrically connected to that strip or node so you never misalign a pin.',
    highlights: [
      { label: 'Select & Move (V)', detail: 'Click a component to inspect or drag it. Double-click to rotate 90° or toggle switches.' },
      { label: 'Wire Tool (W)', detail: 'Pick a wire colour, click a starting hole, then click the destination hole to route a jumper.' },
      { label: 'DIP ICs (LM741 / 555 / myRIO)', detail: 'Automatically straddle the central isolation trench so rows A–E and F–J stay isolated.' },
      { label: 'Pan & Zoom', detail: 'Scroll to zoom, hold Shift + Drag to pan, and use Ctrl+Z / Ctrl+Y for Undo/Redo.' },
    ],
    shortcutHint: 'Shortcuts: V (Select) • W (Wire) • R (Rotate) • Del (Remove) • Esc (Cancel wire)',
    icon: Cpu,
  },
  {
    id: 'gnd-rule',
    badge: 'Step 4 of 8 • Safety & Topology',
    title: 'Strict GND-Only Terminals & Black Wire Rule',
    subtitle: 'Zero accidental ground shorts—just like proper lab bench discipline.',
    description:
      'Every ground terminal—both negative power rails, bench GND, Ground symbols, and 0 V return pins (LM35 GND, NE555 Pin 1, HC-05/myRIO GND)—belongs to one canonical 0 V GND net marked with a black "GND" badge in 2D and 3D.',
    highlights: [
      { label: 'Blocked Signal-to-GND', detail: 'Attempting to wire a live +V or signal node into a GND terminal is blocked with an immediate alert.' },
      { label: 'Black = GND Only', detail: 'All GND return wires automatically turn Black; non-ground wires cannot be Black.' },
      { label: 'Live GND Diagnostics', detail: 'The solver warns you if a required GND pin is floating or accidentally shorted to a live supply.' },
    ],
    shortcutHint: 'Hover any GND rail or pin to see the ⏚ GND reference badge.',
    icon: ShieldAlert,
  },
  {
    id: 'hover-explanations',
    badge: 'Step 5 of 8 • Interactive Learning',
    title: 'Hover Explanations & Current Flow Animation',
    subtitle: 'Understand what every single wire and component is doing right now.',
    description:
      'Hover over any wire or component (or press-and-hold on touch screens) to open a live telemetry card computed directly from the active circuit topology and MNA solver.',
    highlights: [
      { label: 'Wire Cards', detail: 'Shows connected endpoints, Net name, voltages at both ends, live wire current, Role (Supply / Ground Return / Signal / Feedback), plain-language explanation, and common mistakes.' },
      { label: 'Component Cards', detail: 'Displays each pin voltage, branch current, power dissipation (mW), and operating region (e.g. Forward Active, Pinch-Off, Breakdown).' },
      { label: 'Show Current Flow', detail: 'Toggle animated Conventional (+→−) or Electron (−→+) current flow right in the breadboard toolbar.' },
    ],
    shortcutHint: 'Combine "Voltages" overlay + "Show current flow" to visualize nodal behaviour instantly.',
    icon: Zap,
  },
  {
    id: 'instruments',
    badge: 'Step 6 of 8 • Virtual Bench',
    title: 'Virtual Instruments, Auto-Sweep & Graphs',
    subtitle: 'Operate real lab equipment without leaving your screen.',
    description:
      'Open the Bench tab on the right sidebar to control your power supplies, probes, and signal sources, then capture live measurements directly into the bottom Observation Table.',
    highlights: [
      { label: 'Digital Multimeter', detail: 'Place Red (+) and Black (−) probes on any hole for DCV, ACV, DCA, Ω, Diode, Continuity, Cap, or Inductance.' },
      { label: 'Dual-Trace CRO', detail: 'Attach CH1/CH2 probes, adjust V/div and Time/div, or switch to X–Y Lissajous mode for RC phase shift.' },
      { label: 'Power & Signal Sources', detail: 'Dual DC Supply (Ch A/B), ±15 V op-amp rails, 9-0-9 V 50 Hz transformer, Function Generator, and NI myRIO-1900.' },
      { label: 'Auto-Sweep & Plotter', detail: 'Click Auto-Sweep in the Bottom Panel to sweep bias voltages and plot live V–I or transfer curves.' },
    ],
    icon: Activity,
  },
  {
    id: 'replicate-exam',
    badge: 'Step 7 of 8 • Exam Preparation',
    title: 'Replicate Mode, Check My Wiring & Exam Sheets',
    subtitle: 'Practice exam wiring step-by-step and export a printable lab reference.',
    description:
      'Preparing for your CBIT external practical? Switch to Replicate Mode to build any of the 13 experiments from a blank board with instant feedback on every placement and wire.',
    highlights: [
      { label: 'Hole-by-Hole Targets', detail: 'Active target holes pulse in both 2D and 3D; completed steps automatically get a green checkmark.' },
      { label: 'Instant Mistake Hints', detail: 'Miswired leads trigger a hint immediately. Skipping requires confirming "I know what I\'m doing".' },
      { label: 'Check My Wiring', detail: 'Compares your circuit to the reference netlist and lists exact missing components, missing wires, and extra wires.' },
      { label: 'Exam Sheet Export', detail: 'Exports a printable HTML / Print-to-PDF sheet with a labelled breadboard diagram, part list, wire table, and expected readings.' },
    ],
    icon: ClipboardCheck,
  },
  {
    id: '3d-view',
    badge: 'Step 8 of 8 • 3D Workbench',
    title: 'Synchronized 3D Breadboard & Quality Tiers',
    subtitle: 'Inspect realistic 3D parts, pinouts, and polarity from every angle.',
    description:
      'Click "3D View" in the top bar to inspect all 32 detailed 3D components—complete with EIA resistor colour bands, electrolytic polarity stripes, TO-92 pin labels, DIP-8 Pin 1 notches, NI myRIO-1900, and HC-05 Bluetooth module.',
    highlights: [
      { label: 'Camera Controls', detail: 'Drag to orbit, Shift/Right-drag to pan, scroll to zoom, or click Top / Front / Side / Reset presets.' },
      { label: 'Exploded View', detail: 'Toggle Exploded View to lift components vertically off the board and verify exact pin-to-hole alignment.' },
      { label: 'Quality Tiers', detail: 'Switch between Low (phones/fast), Standard (PBR + soft shadows), and High (normal maps + reflections).' },
    ],
    shortcutHint: 'You can replay this tutorial anytime using the "Tutorial" button in the top bar.',
    icon: Box,
  },
];

export const TutorialModal: React.FC = () => {
  const {
    tutorialOpen,
    tutorialStepIndex,
    setTutorialStepIndex,
    closeTutorial,
    startReplicateMode,
  } = useLabStore();

  useEffect(() => {
    if (!tutorialOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTutorial(true);
      } else if (e.key === 'ArrowRight') {
        if (tutorialStepIndex < TUTORIAL_STEPS.length - 1) {
          setTutorialStepIndex(tutorialStepIndex + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (tutorialStepIndex > 0) {
          setTutorialStepIndex(tutorialStepIndex - 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tutorialOpen, tutorialStepIndex, setTutorialStepIndex, closeTutorial]);

  if (!tutorialOpen) return null;

  const step = TUTORIAL_STEPS[Math.min(tutorialStepIndex, TUTORIAL_STEPS.length - 1)];
  const Icon = step.icon;
  const isFirst = tutorialStepIndex === 0;
  const isLast = tutorialStepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="VoltBench Interactive Tutorial"
      onClick={() => closeTutorial(true)}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-bench-border-strong bg-bench-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress Bar */}
        <div className="h-1 w-full bg-bench-panel">
          <div
            className="h-full bg-bench-accent transition-all duration-300"
            style={{ width: `${((tutorialStepIndex + 1) / TUTORIAL_STEPS.length) * 100}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-bench-border px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sharp border border-bench-accent/40 bg-bench-accent-soft text-bench-accent">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-bench-accent">
                {step.badge}
              </div>
              <h2 className="mt-0.5 text-base font-semibold text-bench-ink sm:text-lg">
                {step.title}
              </h2>
              <p className="text-xs text-bench-muted">{step.subtitle}</p>
            </div>
          </div>

          <button
            onClick={() => closeTutorial(true)}
            className="flex shrink-0 items-center gap-1 rounded-sharp border border-bench-border px-2.5 py-1 text-[11px] font-medium text-bench-muted hover:border-bench-ink hover:text-bench-ink"
            title="Skip Tutorial (Esc)"
          >
            <span>Skip tutorial</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs sm:text-[13px]">
          <p className="leading-relaxed text-bench-ink">{step.description}</p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {step.highlights.map((item) => (
              <div
                key={item.label}
                className="rounded-panel border border-bench-border bg-bench-panel p-3"
              >
                <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-bench-accent" />
                  <span>{item.label}</span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-bench-muted">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>

          {step.shortcutHint && (
            <div className="flex items-center gap-2 rounded-sharp border border-bench-accent/30 bg-bench-accent-soft px-3 py-2 font-mono text-[11px] text-bench-ink">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-bench-accent" />
              <span>{step.shortcutHint}</span>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-bench-border bg-bench-panel px-5 py-3">
          {/* Step Dots */}
          <div className="flex items-center gap-1.5">
            {TUTORIAL_STEPS.map((st, idx) => (
              <button
                key={st.id}
                onClick={() => setTutorialStepIndex(idx)}
                aria-label={`Go to step ${idx + 1}: ${st.title}`}
                className={`h-2 rounded-full transition-all ${
                  idx === tutorialStepIndex
                    ? 'w-6 bg-bench-accent'
                    : idx < tutorialStepIndex
                      ? 'w-2 bg-bench-accent/50 hover:bg-bench-accent'
                      : 'w-2 bg-bench-border-strong hover:bg-bench-muted'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => closeTutorial(true)}
              className="rounded-sharp px-2.5 py-1.5 text-xs font-medium text-bench-muted hover:text-bench-ink"
            >
              Skip
            </button>

            <button
              onClick={() => setTutorialStepIndex(Math.max(0, tutorialStepIndex - 1))}
              disabled={isFirst}
              className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-3 py-1.5 text-xs font-medium text-bench-ink hover:border-bench-accent disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back
            </button>

            {isLast ? (
              <>
                <button
                  onClick={() => {
                    closeTutorial(true);
                    startReplicateMode();
                  }}
                  className="rounded-sharp border border-bench-accent bg-bench-accent-soft px-3 py-1.5 text-xs font-semibold text-bench-accent hover:bg-bench-accent hover:text-white"
                >
                  Try Replicate Mode
                </button>
                <button
                  onClick={() => closeTutorial(true)}
                  className="rounded-sharp bg-bench-accent px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-bench-accent-hover"
                >
                  Start Using VoltBench
                </button>
              </>
            ) : (
              <button
                onClick={() => setTutorialStepIndex(tutorialStepIndex + 1)}
                className="flex items-center gap-1 rounded-sharp bg-bench-accent px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-bench-accent-hover"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
