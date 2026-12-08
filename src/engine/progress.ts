import { EXPERIMENTS } from '../data/experiments';
import { EXPERIMENT_QUIZZES } from '../data/quizzes';
import { FaultDifficulty } from './faultLab';
import { ExperimentRecord, PlacedComponent, SimulationResult, Wire } from './types';
import { verifyExperimentCircuit } from './verifier';

export type ExperimentStatus = 'not_started' | 'attempted' | 'verified' | 'completed';

export interface ExperimentProgressEntry {
  experimentId: string;
  status: ExperimentStatus;
  attempts: number;
  bestVerificationScore: number;
  observationsRecorded: number;
  timeSpentSeconds: number;
  quizCorrect: number;
  quizTotal: number;
  lastPracticedAt?: string;
}

export interface FaultAttemptRecord {
  id: string;
  scenarioId: string;
  difficulty: FaultDifficulty;
  passed: boolean;
  score: number;
  measurementsUsed: number;
  hintsUsed: number;
  elapsedSeconds: number;
  timestamp: string;
}

export interface PracticalExamSpec {
  id: string;
  experimentId: string;
  difficulty: 'Standard' | 'Honors';
  title: string;
  prompt: string;
  requiredMetricLabel: string;
  requiredMetricUnit: string;
  tolerance: number;
  extractTruth: (components: PlacedComponent[], sim: SimulationResult) => number;
}

export interface PracticalExamAttempt {
  id: string;
  examSpecId: string;
  experimentId: string;
  startedAt: string;
  submittedAt: string;
  elapsedSeconds: number;
  circuitPassed: boolean;
  circuitScore: number;
  studentMetricValue: number;
  simulatedTruthValue: number;
  readingAccurate: boolean;
  finalScore: number;
  feedback: string;
}

export interface StudentProgressState {
  experiments: Record<string, ExperimentProgressEntry>;
  faultAttempts: FaultAttemptRecord[];
  examHistory: PracticalExamAttempt[];
  quizAnswers: Record<string, number>; // questionId -> chosen option index
  activeDates: string[]; // YYYY-MM-DD
  measurementAccuracyHits: number;
  measurementAccuracyTotal: number;
}

export function createDefaultProgress(): StudentProgressState {
  const experiments: Record<string, ExperimentProgressEntry> = {};
  for (const exp of EXPERIMENTS) {
    experiments[exp.id] = {
      experimentId: exp.id,
      status: 'not_started',
      attempts: 0,
      bestVerificationScore: 0,
      observationsRecorded: 0,
      timeSpentSeconds: 0,
      quizCorrect: 0,
      quizTotal: EXPERIMENT_QUIZZES.filter((q) => q.experimentId === exp.id).length,
    };
  }
  return {
    experiments,
    faultAttempts: [],
    examHistory: [],
    quizAnswers: {},
    activeDates: [],
    measurementAccuracyHits: 0,
    measurementAccuracyTotal: 0,
  };
}

export function computePracticeStreak(activeDates: string[]): number {
  if (activeDates.length === 0) return 0;
  const unique = Array.from(new Set(activeDates)).sort().reverse();
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (unique[0] !== today && unique[0] !== yesterday) return 0;

  let streak = 1;
  let prev = new Date(unique[0]).getTime();
  for (let i = 1; i < unique.length; i++) {
    const curr = new Date(unique[i]).getTime();
    const diffDays = Math.round((prev - curr) / 86400000);
    if (diffDays === 1) {
      streak++;
      prev = curr;
    } else {
      break;
    }
  }
  return streak;
}

export interface WeakAreaRecommendation {
  experimentId: string;
  label: string;
  reason: string;
  priority: 'high' | 'medium';
}

export function analyzeWeakAreas(progress: StudentProgressState): WeakAreaRecommendation[] {
  const recs: WeakAreaRecommendation[] = [];

  for (const exp of EXPERIMENTS) {
    const entry = progress.experiments[exp.id];
    if (!entry) continue;

    if (entry.status === 'not_started') {
      recs.push({
        experimentId: exp.id,
        label: `Exp ${exp.number}: ${exp.shortTitle}`,
        reason: 'Not attempted yet — build circuit, verify wiring, and record observations.',
        priority: 'medium',
      });
    } else if (entry.bestVerificationScore < 70) {
      recs.push({
        experimentId: exp.id,
        label: `Exp ${exp.number}: ${exp.shortTitle}`,
        reason: `Low verification score (${entry.bestVerificationScore}/100). Review pinout & polarity precautions.`,
        priority: 'high',
      });
    } else if (entry.quizTotal > 0 && entry.quizCorrect < Math.ceil(entry.quizTotal * 0.67) && entry.attempts > 0) {
      recs.push({
        experimentId: exp.id,
        label: `Exp ${exp.number}: ${exp.shortTitle}`,
        reason: `Quiz mastery ${entry.quizCorrect}/${entry.quizTotal}. Revisit governing formulae and Learn Mode.`,
        priority: 'high',
      });
    }
  }

  return recs.slice(0, 5);
}

export const PRACTICAL_EXAM_POOL: PracticalExamSpec[] = [
  {
    id: 'exam-exp3-si',
    experimentId: 'exp-3',
    difficulty: 'Standard',
    title: 'Practical Exam: Silicon Diode Forward Cut-In Voltage',
    prompt:
      'Construct a forward-biased BY127 Silicon Diode circuit with a 1 kΩ series limiting resistor, DC Supply Ch A set to 5.0 V, and GND. Measure the diode forward drop Vf across D1.',
    requiredMetricLabel: 'Diode Forward Voltage Vf (at Vs = 5 V)',
    requiredMetricUnit: 'V',
    tolerance: 0.15,
    extractTruth: (components, sim) => {
      const d = components.find((c) => c.type === 'diode_si');
      if (!d) return 0;
      const pv = sim.components[d.id]?.pinVoltages;
      return pv ? Math.abs(pv['anode'] - pv['cathode']) : 0;
    },
  },
  {
    id: 'exam-exp5-hwr',
    experimentId: 'exp-5',
    difficulty: 'Standard',
    title: 'Practical Exam: Unfiltered Half-Wave Rectifier Ripple',
    prompt:
      'Construct an unfiltered Half-Wave Rectifier using the 9-0-9 V 50 Hz AC Transformer, BY127 diode, RL = 1 kΩ, and Ground. Attach CRO CH2 across RL and determine the Ripple Factor r = Vac / Vdc.',
    requiredMetricLabel: 'Ripple Factor r (Vac / Vdc)',
    requiredMetricUnit: '',
    tolerance: 0.2,
    extractTruth: (_components, sim) => {
      const vdc = Math.abs(sim.scope.ch2Vdc);
      return vdc > 0.1 ? sim.scope.ch2VacRms / vdc : 0;
    },
  },
  {
    id: 'exam-exp7-zener',
    experimentId: 'exp-7',
    difficulty: 'Standard',
    title: 'Practical Exam: 5.6 V Zener Shunt Voltage Regulator',
    prompt:
      'Construct a 5.6 V Zener regulator (ECZ 5.6V reverse-biased) with Rs = 1 kΩ, RL = 1 kΩ, GND, and Ch A = 12.0 V. Measure the regulated load voltage VL across RL.',
    requiredMetricLabel: 'Regulated Load Voltage VL',
    requiredMetricUnit: 'V',
    tolerance: 0.35,
    extractTruth: (components, sim) => {
      const rl = components.find((c) => c.type === 'variable_resistor');
      if (!rl) return 0;
      const pv = sim.components[rl.id]?.pinVoltages;
      return pv ? Math.abs(pv['p1'] - pv['p2']) : 0;
    },
  },
  {
    id: 'exam-exp10-opamp',
    experimentId: 'exp-10',
    difficulty: 'Honors',
    title: 'Practical Exam: IC 741 Inverting Amplifier (Av = −10)',
    prompt:
      'Assemble an IC 741 Inverting Amplifier powered by ±15 V rails, Pin 3 grounded, Rin = 1 kΩ, Rf = 10 kΩ, and Vin = 0.5 V (Ch A). Measure output voltage Vo at Pin 6.',
    requiredMetricLabel: 'Output Voltage Vo (Pin 6)',
    requiredMetricUnit: 'V',
    tolerance: 0.3,
    extractTruth: (components, sim) => {
      const u1 = components.find((c) => c.type === 'opamp_741');
      return u1 ? sim.components[u1.id]?.pinVoltages['p6'] ?? 0 : 0;
    },
  },
  {
    id: 'exam-exp4-rc',
    experimentId: 'exp-4',
    difficulty: 'Honors',
    title: 'Practical Exam: 45° RC Phase-Shift Network',
    prompt:
      'Wire the Function Generator (1 kHz, 10 Vpp Sine) to a series RC network (R ≈ 1.6 kΩ, C = 0.1 µF) and GND. Probe Vi (CH1) and Vc (CH2) on the CRO and measure phase shift φ.',
    requiredMetricLabel: 'RC Phase Shift φ',
    requiredMetricUnit: 'deg',
    tolerance: 6.0,
    extractTruth: (_components, sim) => sim.scope.phaseShiftDeg,
  },
];

export function evaluatePracticalExam(params: {
  spec: PracticalExamSpec;
  exp: ExperimentRecord;
  components: PlacedComponent[];
  wires: Wire[];
  sim: SimulationResult;
  studentValue: number;
  elapsedSeconds: number;
}): PracticalExamAttempt {
  const { spec, exp, components, wires, sim, studentValue, elapsedSeconds } = params;
  const ver = verifyExperimentCircuit(exp, components, wires, sim);
  const truth = spec.extractTruth(components, sim);
  const readingAccurate =
    Number.isFinite(studentValue) && Math.abs(studentValue - truth) <= spec.tolerance && ver.passed;

  const circuitWeight = Math.round(ver.score * 0.6);
  const readingWeight = readingAccurate ? 40 : Math.abs(studentValue - truth) <= spec.tolerance * 2 && ver.passed ? 20 : 0;
  const finalScore = Math.min(100, circuitWeight + readingWeight);

  const feedback = !ver.passed
    ? `Circuit verification failed (${ver.score}/100): ${ver.summary}`
    : readingAccurate
      ? `Excellent practical work! Circuit verified (${ver.score}/100) and reading (${studentValue.toFixed(3)} ${spec.requiredMetricUnit}) matches simulated truth (${truth.toFixed(3)} ${spec.requiredMetricUnit}).`
      : `Circuit verified (${ver.score}/100), but entered value (${studentValue}) differs from simulated circuit reading (${truth.toFixed(3)} ${spec.requiredMetricUnit}).`;

  return {
    id: `exam-${Math.random().toString(36).slice(2, 8)}`,
    examSpecId: spec.id,
    experimentId: exp.id,
    startedAt: new Date(Date.now() - elapsedSeconds * 1000).toISOString(),
    submittedAt: new Date().toISOString(),
    elapsedSeconds,
    circuitPassed: ver.passed,
    circuitScore: ver.score,
    studentMetricValue: studentValue,
    simulatedTruthValue: Number(truth.toFixed(4)),
    readingAccurate,
    finalScore,
    feedback,
  };
}
