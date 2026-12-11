import { create } from 'zustand';
import { COMPONENT_LIBRARY } from '../data/components';
import { EXPERIMENTS } from '../data/experiments';
import { EXPERIMENT_QUIZZES } from '../data/quizzes';
import { detectDefaultQuality3D } from '../components/three/componentModels3D';
import {
  buildOccupancyIndex,
  clampComponentAnchor,
  computeTidyLayout,
  findComponentOverlap,
  findNearestFreePlacement,
  formatHoleLabel,
  parseMainHoleId,
  remapWiresAndProbesForMovedComponent,
} from '../engine/breadboard';
import {
  buildConnectionGuide,
  diffCircuitAgainstPreset,
  evaluateReplicateStep,
} from '../engine/connectionGuide';
import { generateExamSheetHtml } from '../engine/examSheet';
import {
  computeDownwardGroundControlPoints,
  findBestLowerGroundRailHole,
  GND_WIRE_COLOR,
  validateWireConnection,
} from '../engine/gnd';
import { analyzeCircuitDiagnostics } from '../engine/diagnostics';
import { TerminalInspectionData } from '../engine/terminalTooltip';
import { decodeProjectFromToken, SharedProjectPayload } from '../engine/shareProject';
import {
  ActiveFaultSession,
  buildFaultPreset,
  FAULT_SCENARIOS,
  FaultCategoryId,
  FaultDifficulty,
  gradeFaultDiagnosis,
  pickRandomFaultScenario,
} from '../engine/faultLab';
import { createNotebookSnapshot, NotebookSession } from '../engine/notebook';
import {
  createDefaultProgress,
  evaluatePracticalExam,
  PracticalExamAttempt,
  PRACTICAL_EXAM_POOL,
  PracticalExamSpec,
  StudentProgressState,
} from '../engine/progress';
import { getLdrResistance, runCircuitSimulation } from '../engine/solver';
import {
  CircuitProjectMetadata,
  ComponentProperties,
  ComponentType,
  CurrentFlowMode,
  DiagnosticSuggestedFix,
  DmmState,
  ExperimentPreset,
  FunctionGeneratorState,
  HeatmapMode,
  HoleId,
  MyRioState,
  NetlistDiff,
  ObservationRow,
  OscilloscopeState,
  PlacedComponent,
  PowerSupplyState,
  Quality3D,
  RichDiagnostic,
  SimulationResult,
  ThemeMode,
  ViewMode,
  Wire,
  WireColor,
  WireRoutePoint,
  WorkMode,
} from '../engine/types';
import { CHALLENGES, VerificationReport, verifyExperimentCircuit } from '../engine/verifier';
import {
  CircuitVersion,
  parseImportedCircuitJson,
  serializeCircuitExport,
} from '../engine/versioning';

export type ActiveTool =
  | 'select'
  | 'wire'
  | 'probe_red'
  | 'probe_black'
  | 'scope_ch1'
  | 'scope_ch2';

export type WorkspaceView =
  | 'bench'
  | 'learntobuild'
  | 'graphs'
  | 'quests'
  | 'notebook'
  | 'faultlab'
  | 'explorer'
  | 'compare'
  | 'progress';

export interface SavedCircuit {
  id: string;
  name: string;
  savedAt: string;
  experimentId: string;
  components: PlacedComponent[];
  wires: Wire[];
  psu?: PowerSupplyState;
  fg?: FunctionGeneratorState;
  dmm?: DmmState;
  scope?: OscilloscopeState;
  myrio?: MyRioState;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

interface CircuitSnapshot {
  components: PlacedComponent[];
  wires: Wire[];
  dmm?: DmmState;
  scope?: OscilloscopeState;
}

export interface ActiveExamSession {
  spec: PracticalExamSpec;
  startedAt: number;
  result: PracticalExamAttempt | null;
}

const DEFAULT_PSU: PowerSupplyState = {
  enabled: true,
  chAVoltage: 5.0,
  chACurrentLimit: 1.0,
  chBVoltage: 5.0,
  chBCurrentLimit: 1.0,
  dualRailEnabled: true,
  acTransformerEnabled: false,
  acRmsVoltage: 9,
  acFrequency: 50,
};

const DEFAULT_FG: FunctionGeneratorState = {
  enabled: false,
  waveform: 'sine',
  frequency: 1000,
  amplitudeVpp: 10,
  dcOffset: 0,
};

const DEFAULT_DMM: DmmState = {
  mode: 'DCV',
  redProbe: null,
  blackProbe: null,
  range: 'AUTO',
};

const DEFAULT_SCOPE: OscilloscopeState = {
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

const DEFAULT_MYRIO: MyRioState = {
  enabled: false,
  mode: 'ldr_pwm',
  thresholdTempC: 35,
  baudRate: 9600,
  uartLog: [],
};

const STORAGE_SAVED_KEY = 'voltbench_saved_circuits_v1';
const STORAGE_THEME_KEY = 'voltbench_theme_v1';
const STORAGE_OBS_KEY = 'voltbench_observations_v1';
const STORAGE_NOTEBOOK_KEY = 'voltbench_notebook_sessions_v1';
const STORAGE_NOTES_KEY = 'voltbench_notebook_notes_v1';
const STORAGE_VERSIONS_KEY = 'voltbench_circuit_versions_v1';
const STORAGE_PROGRESS_KEY = 'voltbench_progress_v1';
const STORAGE_CHALLENGES_KEY = 'voltbench_completed_challenges_v1';
const STORAGE_PANELS_KEY = 'voltbench_panel_sizes_v1';
const STORAGE_QUALITY3D_KEY = 'voltbench_quality3d_v1';
const STORAGE_TUTORIAL_SEEN_KEY = 'voltbench_tutorial_seen_v1';
const STORAGE_RECENTS_KEY = 'voltbench_recent_components_v1';
const STORAGE_FAVORITES_KEY = 'voltbench_favorite_components_v1';
const STORAGE_QUESTS_KEY = 'voltbench_completed_quests_v1';
const STORAGE_AUTOSAVE_KEY = 'voltbench_autosave_v1';

interface AutosaveDraft {
  savedAt: string;
  experimentId: string;
  workMode: WorkMode;
  components: PlacedComponent[];
  wires: Wire[];
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
}

function loadUrlSharedProject(): SharedProjectPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const hash = window.location.hash;
    if (hash && hash.includes('project=')) {
      return decodeProjectFromToken(hash);
    }
  } catch {
    // ignore malformed URL hash
  }
  return null;
}

function shouldAutoOpenTutorial(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.hash && window.location.hash.includes('project=')) return false;
  try {
    return localStorage.getItem(STORAGE_TUTORIAL_SEEN_KEY) !== 'true';
  } catch {
    return false;
  }
}

function loadSavedQuality3D(): Quality3D {
  try {
    if (typeof localStorage === 'undefined') return detectDefaultQuality3D();
    const q = localStorage.getItem(STORAGE_QUALITY3D_KEY);
    if (q === 'standard') return 'balanced';
    if (q === 'low' || q === 'balanced' || q === 'high' || q === 'ultra') return q;
  } catch {
    // ignore storage errors
  }
  return detectDefaultQuality3D();
}

function safeLoadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeSaveJson(
  key: string,
  value: unknown,
  onError?: (msg: string) => void
): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Browser storage quota exceeded. Export or delete older saved sessions.'
        : 'Unable to persist data to browser storage.';
    onError?.(msg);
    return false;
  }
}

function loadSavedTheme(): ThemeMode {
  try {
    if (typeof localStorage === 'undefined') return 'light';
    const t = localStorage.getItem(STORAGE_THEME_KEY) as ThemeMode | null;
    if (t === 'light' || t === 'dark' || t === 'system') return t;
  } catch {
    // ignore
  }
  return 'light';
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

const INITIAL_EXP = EXPERIMENTS[2];

function buildInitialInstruments(preset: ExperimentPreset) {
  return {
    psu: { ...DEFAULT_PSU, ...(preset.powerSupply ?? {}) },
    fg: { ...DEFAULT_FG, ...(preset.funcGen ?? {}) },
    dmm: { ...DEFAULT_DMM, ...(preset.dmm ?? {}) },
    scope: { ...DEFAULT_SCOPE, ...(preset.scope ?? {}) },
    myrio: { ...DEFAULT_MYRIO, ...(preset.myrio ?? {}) },
  };
}

export function generateUniqueComponentLabel(
  type: ComponentType,
  existingComponents: PlacedComponent[]
): string {
  const def = COMPONENT_LIBRARY[type];
  const prefixMap: Partial<Record<ComponentType, string>> = {
    resistor: 'R',
    variable_resistor: 'RL',
    potentiometer: 'POT',
    capacitor_ceramic: 'C',
    capacitor_electrolytic: 'C',
    inductor: 'L',
    diode_si: 'D',
    diode_zener: 'Z',
    led: 'LED',
    photodiode: 'PD',
    bjt_npn: 'Q',
    bjt_pnp: 'Q',
    jfet_n: 'J',
    mosfet_n: 'M',
    opamp_741: 'U',
    opamp_358: 'U',
    ic_555: 'U',
    battery: 'B',
    dc_supply_tap: 'VS',
    ac_transformer: 'T',
    func_gen_tap: 'FG',
    ground: 'GND',
    switch_spst: 'S',
    switch_spdt: 'S',
    push_button: 'PB',
    ldr: 'LDR',
    thermistor_ntc: 'TH',
    lm35: 'LM',
    lamp: 'LP',
    buzzer: 'BZ',
    myrio: 'RIO',
    hc05: 'BT',
  };
  const prefix = prefixMap[type] ?? (def?.shortName.replace(/[^A-Za-z0-9]/g, '') || 'X');
  const used = new Set(existingComponents.map((c) => c.label.trim().toLowerCase()));
  let idx = 1;
  while (used.has(`${prefix}${idx}`.toLowerCase())) {
    idx++;
  }
  return `${prefix}${idx}`;
}

const initOccIndex = buildOccupancyIndex(INITIAL_EXP.preset.components, COMPONENT_LIBRARY);
const initInst = buildInitialInstruments(INITIAL_EXP.preset);
const initSim = runCircuitSimulation({
  components: INITIAL_EXP.preset.components,
  wires: INITIAL_EXP.preset.wires,
  ...initInst,
});

interface LabState {
  // Layout & Theme
  theme: ThemeMode;
  workspaceView: WorkspaceView;
  viewMode: ViewMode;
  workMode: WorkMode;
  currentFlowMode: CurrentFlowMode;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  bottomPanelOpen: boolean;
  panelSizes: { leftWidth: number; rightWidth: number; bottomHeight: number };
  leftTab: 'experiments' | 'components' | 'saved';
  rightTab: 'instruments' | 'inspector' | 'diagnostics' | 'manual';
  bottomTab: 'observations' | 'graphs' | 'console';
  commandPaletteOpen: boolean;
  learnModeOpen: boolean;

  // Curriculum & Challenges
  activeExperimentId: string;
  activeAltPreset: boolean;
  guidedStepIndex: number;
  activeChallengeId: string | null;
  completedChallenges: string[];
  challengeResult: { passed: boolean; score: number; feedback: string } | null;

  // Circuit State
  components: PlacedComponent[];
  wires: Wire[];
  occupancyIndex: Record<HoleId, string>;
  dragSession: { componentId: string; snapshot: CircuitSnapshot } | null;
  selectedComponentId: string | null;
  selectedWireId: string | null;
  activeTool: ActiveTool;
  wireColor: WireColor;
  pendingWireStart: HoleId | null;
  hoveredHole: HoleId | null;
  showVoltageOverlay: boolean;

  // History
  past: CircuitSnapshot[];
  future: CircuitSnapshot[];

  // Instruments
  psu: PowerSupplyState;
  fg: FunctionGeneratorState;
  dmm: DmmState;
  scope: OscilloscopeState;
  myrio: MyRioState;

  // Simulation & Verification
  simulation: SimulationResult;
  verification: VerificationReport | null;
  diagnostics: RichDiagnostic[];
  heatmapMode: HeatmapMode;
  splitRails: boolean;
  inspectedTerminal: TerminalInspectionData | null;
  focusedMode: boolean;
  cameraCommand: { type: 'fit' | 'focus' | 'top' | 'front' | 'side' | 'reset'; seq: number } | null;

  // Circuit Studio Catalog, Multi-select, Clipboard, Wire Routing & Sharing
  selectedComponentIds: string[];
  recentComponents: ComponentType[];
  favoriteComponents: ComponentType[];
  draggedCatalogType: ComponentType | null;
  clipboardComponent: Omit<PlacedComponent, 'id' | 'label'> | null;
  wireDragSession: { wireId: string; snapshot: CircuitSnapshot } | null;
  copilotHighlightComponentIds: string[];
  copilotHighlightHoles: HoleId[];
  completedQuests: string[];
  projectMetadata: CircuitProjectMetadata;
  sharedPreviewProject: SharedProjectPayload | null;
  autosaveDraft: AutosaveDraft | null;

  // Part 1 & 3: 3D Quality, Exploded View, Replicate Mode & Check My Wiring
  quality3D: Quality3D;
  exploded3D: boolean;
  replicateStepIndex: number;
  replicateSkippedSteps: string[];
  replicateWrongHint: string | null;
  wiringDiff: NetlistDiff | null;

  // Interactive Tutorial
  tutorialOpen: boolean;
  tutorialStepIndex: number;

  // Observations & Saved Circuits
  observations: Record<string, ObservationRow[]>;
  savedCircuits: SavedCircuit[];
  toasts: ToastItem[];

  // Feature 1: Lab Notebook
  notebookSessions: NotebookSession[];
  notebookNotes: Record<string, { studentName: string; rollNumber: string; notes: string; customResult: string }>;

  // Feature 2: Fault Injection Lab
  activeFaultSession: ActiveFaultSession | null;

  // Feature 4: Circuit Versioning & A/B Comparison
  circuitVersions: CircuitVersion[];

  // Feature 5: Personal Progress, Quizzes & Practical Exam
  progress: StudentProgressState;
  activeExam: ActiveExamSession | null;

  // Actions
  setTheme: (t: ThemeMode) => void;
  setWorkspaceView: (v: WorkspaceView) => void;
  setViewMode: (v: ViewMode) => void;
  setWorkMode: (m: WorkMode) => void;
  setCurrentFlowMode: (m: CurrentFlowMode) => void;
  setLeftSidebarOpen: (v: boolean) => void;
  setRightSidebarOpen: (v: boolean) => void;
  setBottomPanelOpen: (v: boolean) => void;
  setPanelSizes: (patch: Partial<{ leftWidth: number; rightWidth: number; bottomHeight: number }>) => void;
  setLeftTab: (t: 'experiments' | 'components' | 'saved') => void;
  setRightTab: (t: 'instruments' | 'inspector' | 'diagnostics' | 'manual') => void;
  setBottomTab: (t: 'observations' | 'graphs' | 'console') => void;
  setCommandPaletteOpen: (v: boolean) => void;
  setLearnModeOpen: (v: boolean) => void;
  setShowVoltageOverlay: (v: boolean) => void;

  selectExperiment: (expId: string, loadPreset?: boolean, useAlt?: boolean) => void;
  loadCurrentExperimentPreset: (useAlt?: boolean) => void;
  clearWorkspace: () => void;
  setGuidedStepIndex: (idx: number) => void;

  startChallenge: (challengeId: string) => void;
  evaluateActiveChallenge: () => void;

  setActiveTool: (tool: ActiveTool) => void;
  setWireColor: (color: WireColor) => void;
  setHoveredHole: (hole: HoleId | null) => void;
  selectComponent: (id: string | null) => void;
  toggleMultiSelectComponent: (id: string) => void;
  clearMultiSelect: () => void;
  selectWire: (id: string | null) => void;
  startFreePractice: () => void;
  toggleFavoriteComponent: (type: ComponentType) => void;
  setDraggedCatalogType: (t: ComponentType | null) => void;
  setHeatmapMode: (m: HeatmapMode) => void;
  toggleSplitRails: () => void;
  setInspectedTerminal: (t: TerminalInspectionData | null) => void;
  routeHoleToLowerGroundRail: (holeId: HoleId, label?: string) => Wire | null;
  setFocusedMode: (v: boolean) => void;
  triggerCameraCommand: (type: 'fit' | 'focus' | 'top' | 'front' | 'side' | 'reset') => void;
  setCopilotHighlights: (compIds: string[], holes: HoleId[]) => void;

  addComponent: (
    type: ComponentType,
    col: number,
    row: number,
    findFreeIfOccupied?: boolean
  ) => PlacedComponent | null;
  duplicateComponent: (id: string) => PlacedComponent | null;
  copySelectedComponent: () => void;
  pasteComponent: (col?: number, row?: number) => PlacedComponent | null;
  beginComponentDrag: (componentId?: string) => void;
  moveComponent: (id: string, col: number, row: number, skipHistory?: boolean) => boolean;
  commitComponentDrag: () => void;
  cancelComponentDrag: () => void;
  rotateComponent: (id: string) => boolean;
  tidyLayout: () => void;
  updateComponentProps: (id: string, patch: Partial<ComponentProperties>) => void;
  removeComponent: (id: string) => void;

  handleHoleClick: (hole: HoleId) => void;
  addWire: (from: HoleId, to: HoleId, color?: WireColor, label?: string) => Wire | null;
  moveWireEndpoint: (wireId: string, end: 'from' | 'to', newHole: HoleId) => boolean;
  beginWireRouteDrag: (wireId: string) => void;
  updateWireRoute: (wireId: string, controlPoints: WireRoutePoint[], skipHistory?: boolean) => void;
  commitWireRouteDrag: () => void;
  cancelWireRouteDrag: () => void;
  updateWireProps: (wireId: string, patch: { color?: WireColor; label?: string }) => void;
  duplicateWire: (wireId: string) => Wire | null;
  cancelWire: () => void;
  removeWire: (id: string) => void;
  applyDiagnosticFix: (fix: DiagnosticSuggestedFix) => void;
  recordQuestCompletion: (questId: string) => void;
  updateProjectMetadata: (patch: Partial<CircuitProjectMetadata>) => void;
  cloneSharedPreview: () => void;
  dismissSharedPreview: () => void;
  openSharedPreview: (payload: SharedProjectPayload) => void;
  restoreAutosaveDraft: () => void;
  discardAutosaveDraft: () => void;

  undo: () => void;
  redo: () => void;

  updatePsu: (patch: Partial<PowerSupplyState>) => void;
  updateFg: (patch: Partial<FunctionGeneratorState>) => void;
  updateDmm: (patch: Partial<DmmState>) => void;
  updateScope: (patch: Partial<OscilloscopeState>) => void;
  updateMyRio: (patch: Partial<MyRioState>) => void;

  runCheckCircuit: () => void;
  recordCurrentObservation: () => void;
  runAutoSweep: () => void;
  updateObservationCell: (expId: string, rowId: string, key: string, value: string | number) => void;
  deleteObservationRow: (expId: string, rowId: string) => void;
  clearObservations: (expId: string) => void;

  saveCurrentCircuit: (name: string) => void;
  loadSavedCircuit: (id: string) => void;
  deleteSavedCircuit: (id: string) => void;
  exportActiveCircuitJson: (name?: string) => string;
  importCircuitJson: (raw: string) => boolean;

  // Feature 1 Actions
  setNotebookNote: (expId: string, patch: Partial<{ studentName: string; rollNumber: string; notes: string; customResult: string }>) => void;
  saveNotebookSession: (title?: string) => void;
  restoreNotebookSession: (sessionId: string) => void;
  deleteNotebookSession: (sessionId: string) => void;

  // Feature 2 Actions
  startFaultScenario: (scenarioId?: string, difficulty?: FaultDifficulty) => void;
  requestFaultHint: () => void;
  submitFaultDiagnosis: (componentId: string, category: FaultCategoryId) => void;
  revealAndRepairFault: () => void;
  exitFaultLab: () => void;

  // Feature 4 Actions
  saveCircuitVersion: (name: string, notes?: string) => void;
  restoreCircuitVersion: (versionId: string) => void;
  deleteCircuitVersion: (versionId: string) => void;

  // Feature 5 Actions
  answerQuizQuestion: (questionId: string, optionIndex: number) => void;
  recordStudySeconds: (seconds: number) => void;
  startPracticalExam: (specId?: string) => void;
  submitPracticalExam: (studentMetricValue: number) => void;
  exitPracticalExam: () => void;

  // 3D & Replicate Mode Actions
  setQuality3D: (q: Quality3D) => void;
  setExploded3D: (v: boolean) => void;
  startReplicateMode: () => void;
  setReplicateStepIndex: (idx: number) => void;
  skipReplicateStep: (stepId: string) => void;
  runCheckMyWiring: () => void;
  exportExamSheet: () => void;
  clearWiringDiff: () => void;
  openTutorial: (stepIndex?: number) => void;
  setTutorialStepIndex: (idx: number) => void;
  closeTutorial: (markSeen?: boolean) => void;

  pushToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

export const useLabStore = create<LabState>((set, get) => {
  const recompute = (
    components: PlacedComponent[],
    wires: Wire[],
    psu: PowerSupplyState,
    fg: FunctionGeneratorState,
    dmm: DmmState,
    scope: OscilloscopeState,
    myrio: MyRioState,
    splitRailsOverride?: boolean
  ): SimulationResult => {
    const sr = splitRailsOverride ?? (typeof get === 'function' ? get()?.splitRails : false) ?? false;
    return runCircuitSimulation({ components, wires, psu, fg, dmm, scope, myrio, splitRails: sr });
  };

  const checkReplicateProgress = (components: PlacedComponent[], wires: Wire[]) => {
    const s = get();
    if (s.workMode !== 'replicate') return;
    const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
    if (!exp) return;
    const guide = buildConnectionGuide(exp, s.activeAltPreset);
    const step = guide[s.replicateStepIndex];
    if (!step) return;
    const evalRes = evaluateReplicateStep(step, components, wires);
    if (evalRes.done) {
      let nextIdx = s.replicateStepIndex + 1;
      while (nextIdx < guide.length) {
        const st = guide[nextIdx];
        if (!s.replicateSkippedSteps.includes(st.id) && !evaluateReplicateStep(st, components, wires).done) {
          break;
        }
        nextIdx++;
      }
      set({ replicateStepIndex: Math.min(nextIdx, guide.length), replicateWrongHint: null });
      if (nextIdx >= guide.length) {
        s.pushToast('success', 'All Replicate Mode steps completed! Click "Check my wiring" to verify.');
      } else {
        s.pushToast('success', `Step ${step.index} complete.`);
      }
    } else if (evalRes.wrongHint) {
      set({ replicateWrongHint: evalRes.wrongHint });
      s.pushToast('warning', evalRes.wrongHint);
    }
  };

  const pushHistory = (overrideSnap?: CircuitSnapshot): CircuitSnapshot[] => {
    const s = get();
    const snap: CircuitSnapshot = overrideSnap ?? {
      components: JSON.parse(JSON.stringify(s.components)),
      wires: JSON.parse(JSON.stringify(s.wires)),
      dmm: JSON.parse(JSON.stringify(s.dmm)),
      scope: JSON.parse(JSON.stringify(s.scope)),
    };
    return [...s.past.slice(-29), snap];
  };

  const computeDiagnostics = (
    components: PlacedComponent[],
    wires: Wire[],
    psu: PowerSupplyState,
    sim: SimulationResult,
    workMode?: WorkMode,
    experimentId?: string
  ): RichDiagnostic[] =>
    analyzeCircuitDiagnostics({
      components,
      wires,
      psu,
      sim,
      workMode: workMode ?? get?.()?.workMode ?? 'guided',
      experimentId: experimentId ?? get?.()?.activeExperimentId,
    });

  const persistAutosave = (
    components: PlacedComponent[],
    wires: Wire[],
    psu: PowerSupplyState,
    fg: FunctionGeneratorState,
    dmm: DmmState,
    scope: OscilloscopeState
  ) => {
    if (typeof window === 'undefined') return;
    const s = get?.();
    if (!s || s.activeFaultSession || s.activeExam) return;
    const draft: AutosaveDraft = {
      savedAt: new Date().toISOString(),
      experimentId: s.activeExperimentId,
      workMode: s.workMode,
      components,
      wires,
      psu,
      fg,
      dmm,
      scope,
    };
    try {
      localStorage.setItem(STORAGE_AUTOSAVE_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota
    }
  };

  const buildCircuitPatch = (
    components: PlacedComponent[],
    wires: Wire[],
    psu: PowerSupplyState,
    fg: FunctionGeneratorState,
    dmm: DmmState,
    scope: OscilloscopeState,
    myrio: MyRioState,
    workModeOverride?: WorkMode,
    expIdOverride?: string
  ) => {
    const simulation = recompute(components, wires, psu, fg, dmm, scope, myrio);
    const diagnostics = computeDiagnostics(components, wires, psu, simulation, workModeOverride, expIdOverride);
    persistAutosave(components, wires, psu, fg, dmm, scope);
    return {
      components,
      wires,
      occupancyIndex: buildOccupancyIndex(components, COMPONENT_LIBRARY),
      simulation,
      diagnostics,
    };
  };

  const persistProgress = (nextProgress: StudentProgressState) => {
    set({ progress: nextProgress });
    safeSaveJson(STORAGE_PROGRESS_KEY, nextProgress);
  };

  const markTodayActive = (p: StudentProgressState): string[] => {
    const today = new Date().toISOString().slice(0, 10);
    return p.activeDates.includes(today) ? p.activeDates : [...p.activeDates, today];
  };

  const initialProgress = (() => {
    const loaded = safeLoadJson<StudentProgressState | null>(STORAGE_PROGRESS_KEY, null);
    if (!loaded || !loaded.experiments) return createDefaultProgress();
    const base = createDefaultProgress();
    return {
      ...base,
      ...loaded,
      experiments: { ...base.experiments, ...loaded.experiments },
    };
  })();

  return {
    theme: loadSavedTheme(),
    workspaceView: 'bench',
    viewMode: '3d',
    workMode: 'guided',
    currentFlowMode: 'conventional',
    leftSidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    rightSidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    bottomPanelOpen: true,
    panelSizes: safeLoadJson(STORAGE_PANELS_KEY, {
      leftWidth: 256,
      rightWidth: 320,
      bottomHeight: 224,
    }),
    leftTab: 'experiments',
    rightTab: 'instruments',
    bottomTab: 'observations',
    commandPaletteOpen: false,
    learnModeOpen: false,

    activeExperimentId: INITIAL_EXP.id,
    activeAltPreset: false,
    guidedStepIndex: 0,
    activeChallengeId: null,
    completedChallenges: safeLoadJson<string[]>(STORAGE_CHALLENGES_KEY, []),
    challengeResult: null,

    components: JSON.parse(JSON.stringify(INITIAL_EXP.preset.components)),
    wires: JSON.parse(JSON.stringify(INITIAL_EXP.preset.wires)),
    occupancyIndex: initOccIndex,
    dragSession: null,
    selectedComponentId: null,
    selectedWireId: null,
    activeTool: 'select',
    wireColor: '#ef4444',
    pendingWireStart: null,
    hoveredHole: null,
    showVoltageOverlay: false,

    past: [],
    future: [],

    ...initInst,
    simulation: initSim,
    verification: null,
    diagnostics: analyzeCircuitDiagnostics({
      components: INITIAL_EXP.preset.components,
      wires: INITIAL_EXP.preset.wires,
      psu: initInst.psu,
      sim: initSim,
      workMode: 'guided',
      experimentId: INITIAL_EXP.id,
    }),
    heatmapMode: 'off',
    splitRails: false,
    inspectedTerminal: null,
    focusedMode: false,
    cameraCommand: null,
    selectedComponentIds: [],
    recentComponents: safeLoadJson<ComponentType[]>(STORAGE_RECENTS_KEY, ['resistor', 'led', 'dc_supply_tap', 'ground']),
    favoriteComponents: safeLoadJson<ComponentType[]>(STORAGE_FAVORITES_KEY, ['resistor', 'capacitor_ceramic', 'diode_si', 'bjt_npn', 'opamp_741']),
    draggedCatalogType: null,
    clipboardComponent: null,
    wireDragSession: null,
    copilotHighlightComponentIds: [],
    copilotHighlightHoles: [],
    completedQuests: safeLoadJson<string[]>(STORAGE_QUESTS_KEY, []),
    projectMetadata: {
      title: `Exp ${INITIAL_EXP.number}: ${INITIAL_EXP.shortTitle}`,
      description: INITIAL_EXP.aim,
      author: 'CBIT ECE Student',
      createdAt: new Date().toISOString(),
    },
    sharedPreviewProject: loadUrlSharedProject(),
    autosaveDraft: safeLoadJson<AutosaveDraft | null>(STORAGE_AUTOSAVE_KEY, null),
    quality3D: loadSavedQuality3D(),
    exploded3D: false,
    replicateStepIndex: 0,
    replicateSkippedSteps: [],
    replicateWrongHint: null,
    wiringDiff: null,
    tutorialOpen: shouldAutoOpenTutorial(),
    tutorialStepIndex: 0,

    observations: safeLoadJson<Record<string, ObservationRow[]>>(STORAGE_OBS_KEY, {}),
    savedCircuits: safeLoadJson<SavedCircuit[]>(STORAGE_SAVED_KEY, []),
    toasts: [],

    notebookSessions: safeLoadJson<NotebookSession[]>(STORAGE_NOTEBOOK_KEY, []),
    notebookNotes: safeLoadJson(STORAGE_NOTES_KEY, {}),

    activeFaultSession: null,
    circuitVersions: safeLoadJson<CircuitVersion[]>(STORAGE_VERSIONS_KEY, []),
    progress: initialProgress,
    activeExam: null,

    setTheme: (theme) => {
      try {
        localStorage.setItem(STORAGE_THEME_KEY, theme);
      } catch {
        // ignore theme storage error
      }
      set({ theme });
    },
    setWorkspaceView: (workspaceView) => set({ workspaceView }),
    setViewMode: (viewMode) => set({ viewMode }),
    setWorkMode: (workMode) => set({ workMode }),
    setCurrentFlowMode: (currentFlowMode) => set({ currentFlowMode }),
    setLeftSidebarOpen: (leftSidebarOpen) => set({ leftSidebarOpen }),
    setRightSidebarOpen: (rightSidebarOpen) => set({ rightSidebarOpen }),
    setBottomPanelOpen: (bottomPanelOpen) => set({ bottomPanelOpen }),
    setPanelSizes: (patch) => {
      const next = { ...get().panelSizes, ...patch };
      set({ panelSizes: next });
      safeSaveJson(STORAGE_PANELS_KEY, next);
    },
    setLeftTab: (leftTab) => set({ leftTab }),
    setRightTab: (rightTab) => set({ rightTab }),
    setBottomTab: (bottomTab) => set({ bottomTab }),
    setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    setLearnModeOpen: (learnModeOpen) => set({ learnModeOpen }),
    setShowVoltageOverlay: (showVoltageOverlay) => set({ showVoltageOverlay }),

    selectExperiment: (expId, loadPreset = true, useAlt = false) => {
      const s = get();
      if (s.activeExam && !s.activeExam.result) {
        s.pushToast('warning', 'Practical Exam is active — submit or exit the exam before switching labs.');
        return;
      }
      const exp = EXPERIMENTS.find((e) => e.id === expId);
      if (!exp) return;
      const preset = useAlt && exp.altPreset ? exp.altPreset : exp.preset;
      if (!loadPreset) {
        set({
          activeExperimentId: expId,
          activeChallengeId: null,
          activeFaultSession: null,
          guidedStepIndex: 0,
          verification: null,
          workspaceView: 'bench',
        });
        return;
      }
      const inst = buildInitialInstruments(preset);
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(preset.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(preset.wires));
      const circuitPatch = buildCircuitPatch(components, wires, inst.psu, inst.fg, inst.dmm, inst.scope, inst.myrio);

      const entry = s.progress.experiments[expId];
      if (entry) {
        persistProgress({
          ...s.progress,
          activeDates: markTodayActive(s.progress),
          experiments: {
            ...s.progress.experiments,
            [expId]: {
              ...entry,
              status: entry.status === 'not_started' ? 'attempted' : entry.status,
              attempts: entry.attempts + 1,
              lastPracticedAt: new Date().toISOString(),
            },
          },
        });
      }

      set({
        activeExperimentId: expId,
        activeAltPreset: useAlt && Boolean(exp.altPreset),
        activeChallengeId: null,
        activeFaultSession: null,
        challengeResult: null,
        guidedStepIndex: 0,
        past: [],
        future: [],
        dragSession: null,
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
        verification: null,
        replicateStepIndex: 0,
        replicateSkippedSteps: [],
        replicateWrongHint: null,
        wiringDiff: null,
        workspaceView: 'bench',
        ...inst,
        ...circuitPatch,
      });
      get().pushToast('info', `Loaded Exp ${exp.number}: ${useAlt && exp.altPresetName ? exp.altPresetName : exp.shortTitle}`);
    },

    loadCurrentExperimentPreset: (useAlt = false) => {
      const s = get();
      if (s.activeExam && !s.activeExam.result) {
        s.pushToast('warning', 'Reference presets are disabled during a Practical Examination.');
        return;
      }
      s.selectExperiment(s.activeExperimentId, true, useAlt);
    },

    clearWorkspace: () => {
      const s = get();
      const past = pushHistory();
      const circuitPatch = buildCircuitPatch([], [], s.psu, s.fg, s.dmm, s.scope, s.myrio);
      set({
        past,
        future: [],
        dragSession: null,
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
        verification: null,
        activeFaultSession: null,
        ...circuitPatch,
      });
      s.pushToast('info', 'Breadboard cleared. Drag components from the library to build independently.');
    },

    setGuidedStepIndex: (guidedStepIndex) => set({ guidedStepIndex }),

    startChallenge: (challengeId) => {
      const ch = CHALLENGES.find((c) => c.id === challengeId);
      if (!ch) return;
      const inst = buildInitialInstruments(ch.starterPreset);
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(ch.starterPreset.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(ch.starterPreset.wires));
      const circuitPatch = buildCircuitPatch(components, wires, inst.psu, inst.fg, inst.dmm, inst.scope, inst.myrio);
      set({
        workspaceView: 'bench',
        workMode: 'challenge',
        activeChallengeId: challengeId,
        activeFaultSession: null,
        challengeResult: null,
        past: [],
        future: [],
        dragSession: null,
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
        ...inst,
        ...circuitPatch,
      });
      get().pushToast('info', `Challenge started: ${ch.title}`);
    },

    evaluateActiveChallenge: () => {
      const s = get();
      const ch = CHALLENGES.find((c) => c.id === s.activeChallengeId);
      if (!ch) return;
      const res = ch.evaluate(s.components, s.wires, s.simulation);
      const completed = res.passed
        ? Array.from(new Set([...s.completedChallenges, ch.id]))
        : s.completedChallenges;
      if (res.passed) {
        safeSaveJson(STORAGE_CHALLENGES_KEY, completed);
      }
      set({ challengeResult: res, completedChallenges: completed });
      s.pushToast(res.passed ? 'success' : 'warning', res.feedback);
    },

    setActiveTool: (activeTool) => set({ activeTool, pendingWireStart: null }),
    setWireColor: (wireColor) => set({ wireColor }),
    setHoveredHole: (hoveredHole) => set({ hoveredHole }),
    selectComponent: (id) =>
      set((s) => ({
        selectedComponentId: id,
        selectedComponentIds: id ? [id] : [],
        selectedWireId: null,
        rightTab: id ? 'inspector' : s.rightTab,
      })),
    toggleMultiSelectComponent: (id) =>
      set((s) => {
        const exists = s.selectedComponentIds.includes(id);
        const nextIds = exists
          ? s.selectedComponentIds.filter((x) => x !== id)
          : [...s.selectedComponentIds, id];
        return {
          selectedComponentIds: nextIds,
          selectedComponentId: nextIds[nextIds.length - 1] ?? null,
          selectedWireId: null,
        };
      }),
    clearMultiSelect: () => set({ selectedComponentIds: [], selectedComponentId: null }),
    selectWire: (id) =>
      set((s) => ({
        selectedWireId: id,
        selectedComponentId: null,
        selectedComponentIds: [],
        rightTab: id ? 'inspector' : s.rightTab,
      })),
    setHeatmapMode: (heatmapMode) => set({ heatmapMode }),
    toggleSplitRails: () => {
      const s = get();
      const next = !s.splitRails;
      const simulation = recompute(s.components, s.wires, s.psu, s.fg, s.dmm, s.scope, s.myrio, next);
      const diagnostics = computeDiagnostics(s.components, s.wires, s.psu, simulation);
      set({ splitRails: next, inspectedTerminal: null, simulation, diagnostics });
      s.pushToast(
        'info',
        next
          ? 'Split Power Rails ON — Left (Cols 3–31) and Right (Cols 33–61) segments are now isolated.'
          : 'Continuous Power Rails ON — Top/Bottom bus strips span full width.'
      );
    },
    setInspectedTerminal: (inspectedTerminal) => set({ inspectedTerminal }),
    routeHoleToLowerGroundRail: (holeId, label) => {
      const s = get();
      const main = parseMainHoleId(holeId);
      const nearCol = main?.col ?? 25;
      const targetRailHole = findBestLowerGroundRailHole(nearCol, s.components, s.wires);
      const w = s.addWire(holeId, targetRailHole, GND_WIRE_COLOR, label ?? 'GND');
      if (w) {
        s.pushToast('success', `Routed ${formatHoleLabel(holeId)} down to Lower GND Rail (${formatHoleLabel(targetRailHole)}).`);
      }
      return w;
    },
    setFocusedMode: (focusedMode) =>
      set((s) => ({
        focusedMode,
        leftSidebarOpen: focusedMode ? false : s.leftSidebarOpen,
        bottomPanelOpen: focusedMode ? false : s.bottomPanelOpen,
      })),
    triggerCameraCommand: (type) =>
      set((s) => ({ cameraCommand: { type, seq: (s.cameraCommand?.seq ?? 0) + 1 } })),
    setCopilotHighlights: (copilotHighlightComponentIds, copilotHighlightHoles) =>
      set({ copilotHighlightComponentIds, copilotHighlightHoles }),
    toggleFavoriteComponent: (type) => {
      const s = get();
      const next = s.favoriteComponents.includes(type)
        ? s.favoriteComponents.filter((t) => t !== type)
        : [type, ...s.favoriteComponents];
      safeSaveJson(STORAGE_FAVORITES_KEY, next);
      set({ favoriteComponents: next });
    },
    setDraggedCatalogType: (draggedCatalogType) => set({ draggedCatalogType }),
    startFreePractice: () => {
      const s = get();
      if (s.activeExam && !s.activeExam.result) {
        s.pushToast('warning', 'Finish or exit Practical Exam before entering Free Practice.');
        return;
      }
      const past = pushHistory();
      const circuitPatch = buildCircuitPatch([], [], s.psu, s.fg, s.dmm, s.scope, s.myrio, 'independent', s.activeExperimentId);
      set({
        past,
        future: [],
        dragSession: null,
        wireDragSession: null,
        workspaceView: 'bench',
        workMode: 'independent',
        activeChallengeId: null,
        activeFaultSession: null,
        selectedComponentId: null,
        selectedComponentIds: [],
        selectedWireId: null,
        pendingWireStart: null,
        verification: null,
        leftTab: 'components',
        leftSidebarOpen: true,
        ...circuitPatch,
      });
      s.pushToast('info', 'Circuit Studio Free Practice opened with a clean blank breadboard.');
    },

    addComponent: (type, col, row, findFreeIfOccupied = false) => {
      const s = get();
      const def = COMPONENT_LIBRARY[type];
      if (!def) return null;
      const newId = uid('c');
      const clamped = clampComponentAnchor(col, row, 0, def);
      let finalPos: { col: number; row: number } | null = clamped;
      const conflict = findComponentOverlap(
        { id: newId, type, col: clamped.col, row: clamped.row, rotation: 0 },
        s.components,
        COMPONENT_LIBRARY,
        s.occupancyIndex
      );
      if (conflict) {
        if (!findFreeIfOccupied) {
          s.pushToast('warning', `Cannot place ${def.shortName}: overlaps existing component.`);
          return null;
        }
        finalPos = findNearestFreePlacement(
          { id: newId, type, rotation: 0 },
          clamped.col,
          clamped.row,
          s.components,
          COMPONENT_LIBRARY,
          s.occupancyIndex
        );
        if (!finalPos) {
          s.pushToast('warning', `No non-overlapping space left on breadboard for ${def.shortName}.`);
          return null;
        }
      }

      const past = pushHistory();
      const label = generateUniqueComponentLabel(type, s.components);
      const newComp: PlacedComponent = {
        id: newId,
        type,
        label,
        col: finalPos.col,
        row: finalPos.row,
        rotation: 0,
        props: { ...def.defaultProps },
      };
      const components = [...s.components, newComp];
      const nextRecents = [type, ...s.recentComponents.filter((t) => t !== type)].slice(0, 8);
      safeSaveJson(STORAGE_RECENTS_KEY, nextRecents);
      const circuitPatch = buildCircuitPatch(components, s.wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
      set({
        past,
        future: [],
        selectedComponentId: newComp.id,
        selectedComponentIds: [newComp.id],
        recentComponents: nextRecents,
        rightTab: s.workMode === 'replicate' ? 'manual' : 'inspector',
        ...circuitPatch,
      });
      checkReplicateProgress(components, s.wires);
      return newComp;
    },

    duplicateComponent: (id) => {
      const s = get();
      const src = s.components.find((c) => c.id === id);
      if (!src) return null;
      const copy = s.addComponent(src.type, src.col + 2, src.row, true);
      if (copy) {
        const components = get().components.map((c) =>
          c.id === copy.id ? { ...c, rotation: src.rotation, props: { ...src.props } } : c
        );
        const circuitPatch = buildCircuitPatch(components, get().wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
        set({ ...circuitPatch, selectedComponentId: copy.id, selectedComponentIds: [copy.id] });
      }
      return copy;
    },

    copySelectedComponent: () => {
      const s = get();
      const src = s.components.find((c) => c.id === s.selectedComponentId);
      if (!src) return;
      set({
        clipboardComponent: {
          type: src.type,
          col: src.col,
          row: src.row,
          rotation: src.rotation,
          props: JSON.parse(JSON.stringify(src.props)),
        },
      });
      s.pushToast('info', `Copied ${src.label} to clipboard (Ctrl+V to paste).`);
    },

    pasteComponent: (col, row) => {
      const s = get();
      if (!s.clipboardComponent) return null;
      const pasted = s.addComponent(
        s.clipboardComponent.type,
        col ?? s.clipboardComponent.col + 2,
        row ?? s.clipboardComponent.row,
        true
      );
      if (pasted) {
        const components = get().components.map((c) =>
          c.id === pasted.id
            ? { ...c, props: JSON.parse(JSON.stringify(s.clipboardComponent!.props)) }
            : c
        );
        const circuitPatch = buildCircuitPatch(components, get().wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
        set({ ...circuitPatch });
      }
      return pasted;
    },

    beginComponentDrag: (componentId) => {
      const s = get();
      const targetId = componentId ?? s.selectedComponentId ?? '';
      if (s.dragSession) return;
      set({
        dragSession: {
          componentId: targetId,
          snapshot: {
            components: JSON.parse(JSON.stringify(s.components)),
            wires: JSON.parse(JSON.stringify(s.wires)),
          },
        },
      });
    },

    moveComponent: (id, col, row, skipHistory = false) => {
      const s = get();
      const target = s.components.find((c) => c.id === id);
      if (!target) return false;
      const def = COMPONENT_LIBRARY[target.type];
      if (!def) return false;
      const clamped = clampComponentAnchor(col, row, target.rotation, def);
      if (target.col === clamped.col && target.row === clamped.row) return true;
      const conflict = findComponentOverlap(
        { id: target.id, type: target.type, col: clamped.col, row: clamped.row, rotation: target.rotation },
        s.components,
        COMPONENT_LIBRARY,
        s.occupancyIndex
      );
      if (conflict) {
        return false;
      }
      const inGroupedDrag = skipHistory || s.dragSession !== null;
      const past = inGroupedDrag ? s.past : pushHistory();
      const future = inGroupedDrag ? s.future : [];
      const newComp = { ...target, col: clamped.col, row: clamped.row };
      const components = s.components.map((c) => (c.id === id ? newComp : c));
      const remapped = remapWiresAndProbesForMovedComponent(
        target,
        newComp,
        s.components,
        COMPONENT_LIBRARY,
        s.wires,
        s.dmm,
        s.scope
      );
      const circuitPatch = buildCircuitPatch(
        components,
        remapped.wires,
        s.psu,
        s.fg,
        remapped.dmm,
        remapped.scope,
        s.myrio
      );
      set({ past, future, dmm: remapped.dmm, scope: remapped.scope, ...circuitPatch });
      checkReplicateProgress(components, remapped.wires);
      return true;
    },

    commitComponentDrag: () => {
      const s = get();
      if (!s.dragSession) return;
      const { snapshot, componentId } = s.dragSession;
      const before = snapshot.components.find((c) => c.id === componentId);
      const after = s.components.find((c) => c.id === componentId);
      const changed =
        !before || !after
          ? JSON.stringify(snapshot.components) !== JSON.stringify(s.components)
          : before.col !== after.col || before.row !== after.row || before.rotation !== after.rotation;
      if (changed) {
        set({
          past: pushHistory(snapshot),
          future: [],
          dragSession: null,
        });
      } else {
        set({ dragSession: null });
      }
    },

    cancelComponentDrag: () => {
      const s = get();
      if (!s.dragSession) return;
      const { snapshot } = s.dragSession;
      const circuitPatch = buildCircuitPatch(
        snapshot.components,
        snapshot.wires,
        s.psu,
        s.fg,
        s.dmm,
        s.scope,
        s.myrio
      );
      set({
        dragSession: null,
        ...circuitPatch,
      });
    },

    rotateComponent: (id) => {
      const s = get();
      const target = s.components.find((c) => c.id === id);
      if (!target || COMPONENT_LIBRARY[target.type]?.isDip) return false;
      const def = COMPONENT_LIBRARY[target.type];
      if (!def) return false;
      for (let step = 1; step <= 3; step++) {
        const nextRot = ((target.rotation + step * 90) % 360) as 0 | 90 | 180 | 270;
        const clamped = clampComponentAnchor(target.col, target.row, nextRot, def);
        const conflict = findComponentOverlap(
          { id: target.id, type: target.type, col: clamped.col, row: clamped.row, rotation: nextRot },
          s.components,
          COMPONENT_LIBRARY,
          s.occupancyIndex
        );
        if (!conflict) {
          const past = pushHistory();
          const newComp = { ...target, rotation: nextRot, col: clamped.col, row: clamped.row };
          const components = s.components.map((c) => (c.id === id ? newComp : c));
          const remapped = remapWiresAndProbesForMovedComponent(
            target,
            newComp,
            s.components,
            COMPONENT_LIBRARY,
            s.wires,
            s.dmm,
            s.scope
          );
          const circuitPatch = buildCircuitPatch(
            components,
            remapped.wires,
            s.psu,
            s.fg,
            remapped.dmm,
            remapped.scope,
            s.myrio
          );
          set({ past, future: [], dmm: remapped.dmm, scope: remapped.scope, ...circuitPatch });
          return true;
        }
      }
      s.pushToast('warning', `Cannot rotate ${target.label}: every 90° orientation overlaps another component.`);
      return false;
    },

    tidyLayout: () => {
      const s = get();
      if (s.components.length === 0) return;
      const past = pushHistory();
      const tidied = computeTidyLayout(s.components, s.wires, s.dmm, s.scope, COMPONENT_LIBRARY);
      const circuitPatch = buildCircuitPatch(
        tidied.components,
        tidied.wires,
        s.psu,
        s.fg,
        tidied.dmm,
        tidied.scope,
        s.myrio
      );
      set({
        past,
        future: [],
        dragSession: null,
        dmm: tidied.dmm,
        scope: tidied.scope,
        ...circuitPatch,
      });
      s.pushToast('success', 'Tidied layout into non-overlapping rows while keeping connections intact.');
    },

    updateComponentProps: (id, patch) => {
      const s = get();
      const past = pushHistory();
      const components = s.components.map((c) =>
        c.id === id ? { ...c, props: { ...c.props, ...patch } } : c
      );
      const simulation = recompute(components, s.wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
      const diagnostics = computeDiagnostics(components, s.wires, s.psu, simulation);
      persistAutosave(components, s.wires, s.psu, s.fg, s.dmm, s.scope);
      set({ past, future: [], components, simulation, diagnostics });
    },

    removeComponent: (id) => {
      const s = get();
      const past = pushHistory();
      const components = s.components.filter((c) => c.id !== id);
      const circuitPatch = buildCircuitPatch(components, s.wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
      set({
        past,
        future: [],
        dragSession: null,
        selectedComponentId: s.selectedComponentId === id ? null : s.selectedComponentId,
        ...circuitPatch,
      });
    },

    handleHoleClick: (hole) => {
      const s = get();
      const bumpFaultMeasure = () =>
        s.activeFaultSession && !s.activeFaultSession.submitted
          ? {
              activeFaultSession: {
                ...s.activeFaultSession,
                measurementsUsed: s.activeFaultSession.measurementsUsed + 1,
              },
            }
          : {};

      if (s.activeTool === 'probe_red') {
        const past = pushHistory();
        const dmm = { ...s.dmm, redProbe: hole };
        const simulation = recompute(s.components, s.wires, s.psu, s.fg, dmm, s.scope, s.myrio);
        set({ past, future: [], dmm, simulation, activeTool: 'select', ...bumpFaultMeasure() });
        s.pushToast('info', 'DMM Red (+) probe placed.');
        return;
      }
      if (s.activeTool === 'probe_black') {
        const past = pushHistory();
        const dmm = { ...s.dmm, blackProbe: hole };
        const simulation = recompute(s.components, s.wires, s.psu, s.fg, dmm, s.scope, s.myrio);
        set({ past, future: [], dmm, simulation, activeTool: 'select', ...bumpFaultMeasure() });
        s.pushToast('info', 'DMM Black (−) probe placed.');
        return;
      }
      if (s.activeTool === 'scope_ch1') {
        const past = pushHistory();
        const scope = { ...s.scope, enabled: true, ch1Probe: hole };
        const simulation = recompute(s.components, s.wires, s.psu, s.fg, s.dmm, scope, s.myrio);
        set({ past, future: [], scope, simulation, activeTool: 'select', ...bumpFaultMeasure() });
        s.pushToast('info', 'CRO CH1 probe attached.');
        return;
      }
      if (s.activeTool === 'scope_ch2') {
        const past = pushHistory();
        const scope = { ...s.scope, enabled: true, ch2Probe: hole };
        const simulation = recompute(s.components, s.wires, s.psu, s.fg, s.dmm, scope, s.myrio);
        set({ past, future: [], scope, simulation, activeTool: 'select', ...bumpFaultMeasure() });
        s.pushToast('info', 'CRO CH2 probe attached.');
        return;
      }

      if (s.activeTool === 'wire' || s.pendingWireStart) {
        if (!s.pendingWireStart) {
          set({ pendingWireStart: hole });
        } else if (s.pendingWireStart === hole) {
          set({ pendingWireStart: null });
        } else {
          s.addWire(s.pendingWireStart, hole, s.wireColor);
          set({ pendingWireStart: null });
        }
      }
    },

    addWire: (from, to, color, label) => {
      const s = get();
      if (from === to) return null;
      const validation = validateWireConnection(
        from,
        to,
        color ?? s.wireColor,
        s.components,
        s.wires
      );
      if (!validation.allowed) {
        s.pushToast('error', validation.errorMessage ?? 'Invalid GND connection.');
        return null;
      }
      if (validation.colorNotice) {
        s.pushToast('info', validation.colorNotice);
      }
      const past = pushHistory();
      const downwardCtrl = computeDownwardGroundControlPoints(from, to);
      const newWire: Wire = {
        id: uid('w'),
        from,
        to,
        color: validation.enforcedColor,
        ...(label ? { label } : {}),
        ...(downwardCtrl ? { controlPoints: downwardCtrl } : {}),
      };
      const wires = [...s.wires, newWire];
      const simulation = recompute(s.components, wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
      const diagnostics = computeDiagnostics(s.components, wires, s.psu, simulation);
      persistAutosave(s.components, wires, s.psu, s.fg, s.dmm, s.scope);
      set({ past, future: [], wires, pendingWireStart: null, simulation, diagnostics, selectedWireId: newWire.id, selectedComponentId: null });
      checkReplicateProgress(s.components, wires);
      return newWire;
    },

    moveWireEndpoint: (wireId, end, newHole) => {
      const s = get();
      const target = s.wires.find((w) => w.id === wireId);
      if (!target) return false;
      const nextFrom = end === 'from' ? newHole : target.from;
      const nextTo = end === 'to' ? newHole : target.to;
      if (nextFrom === nextTo) return false;
      if (target.from === nextFrom && target.to === nextTo) return true;
      const validation = validateWireConnection(nextFrom, nextTo, target.color, s.components, s.wires.filter((w) => w.id !== wireId));
      if (!validation.allowed) {
        s.pushToast('error', validation.errorMessage ?? 'Cannot terminate non-ground wire onto a GND hole.');
        return false;
      }
      const past = pushHistory();
      const wires = s.wires.map((w) =>
        w.id === wireId ? { ...w, from: nextFrom, to: nextTo, color: validation.enforcedColor } : w
      );
      const simulation = recompute(s.components, wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
      const diagnostics = computeDiagnostics(s.components, wires, s.psu, simulation);
      persistAutosave(s.components, wires, s.psu, s.fg, s.dmm, s.scope);
      set({ past, future: [], wires, simulation, diagnostics });
      checkReplicateProgress(s.components, wires);
      return true;
    },

    beginWireRouteDrag: (wireId) => {
      const s = get();
      if (s.wireDragSession) return;
      set({
        wireDragSession: {
          wireId,
          snapshot: {
            components: JSON.parse(JSON.stringify(s.components)),
            wires: JSON.parse(JSON.stringify(s.wires)),
          },
        },
      });
    },

    updateWireRoute: (wireId, controlPoints, skipHistory = false) => {
      const s = get();
      const inGrouped = skipHistory || s.wireDragSession !== null;
      const past = inGrouped ? s.past : pushHistory();
      const future = inGrouped ? s.future : [];
      const wires = s.wires.map((w) =>
        w.id === wireId ? { ...w, controlPoints: controlPoints.length > 0 ? controlPoints : undefined } : w
      );
      persistAutosave(s.components, wires, s.psu, s.fg, s.dmm, s.scope);
      // Note: visual routing does NOT change electrical endpoints, so no MNA recompute is required!
      set({ past, future, wires });
    },

    commitWireRouteDrag: () => {
      const s = get();
      if (!s.wireDragSession) return;
      const { snapshot, wireId } = s.wireDragSession;
      const before = snapshot.wires.find((w) => w.id === wireId);
      const after = s.wires.find((w) => w.id === wireId);
      const changed = JSON.stringify(before?.controlPoints ?? null) !== JSON.stringify(after?.controlPoints ?? null);
      if (changed) {
        set({ past: pushHistory(snapshot), future: [], wireDragSession: null });
      } else {
        set({ wireDragSession: null });
      }
    },

    cancelWireRouteDrag: () => {
      const s = get();
      if (!s.wireDragSession) return;
      set({ wires: s.wireDragSession.snapshot.wires, wireDragSession: null });
    },

    updateWireProps: (wireId, patch) => {
      const s = get();
      const target = s.wires.find((w) => w.id === wireId);
      if (!target) return;
      let nextColor = patch.color ?? target.color;
      if (patch.color) {
        const validation = validateWireConnection(target.from, target.to, patch.color, s.components, s.wires.filter((w) => w.id !== wireId));
        if (validation.colorNotice) {
          s.pushToast('info', validation.colorNotice);
        }
        nextColor = validation.enforcedColor;
      }
      const past = pushHistory();
      const wires = s.wires.map((w) =>
        w.id === wireId
          ? {
              ...w,
              color: nextColor,
              label: patch.label !== undefined ? (patch.label.trim() || undefined) : w.label,
            }
          : w
      );
      persistAutosave(s.components, wires, s.psu, s.fg, s.dmm, s.scope);
      set({ past, future: [], wires });
    },

    duplicateWire: (wireId) => {
      const s = get();
      const src = s.wires.find((w) => w.id === wireId);
      if (!src) return null;
      return s.addWire(src.from, src.to, src.color, src.label ? `${src.label} (copy)` : undefined);
    },

    cancelWire: () => set({ pendingWireStart: null }),

    removeWire: (id) => {
      const s = get();
      const past = pushHistory();
      const wires = s.wires.filter((w) => w.id !== id);
      const simulation = recompute(s.components, wires, s.psu, s.fg, s.dmm, s.scope, s.myrio);
      const diagnostics = computeDiagnostics(s.components, wires, s.psu, simulation);
      persistAutosave(s.components, wires, s.psu, s.fg, s.dmm, s.scope);
      set({
        past,
        future: [],
        wires,
        selectedWireId: s.selectedWireId === id ? null : s.selectedWireId,
        simulation,
        diagnostics,
      });
    },

    applyDiagnosticFix: (fix) => {
      const s = get();
      if (fix.kind === 'enable_psu') {
        s.updatePsu({ enabled: true });
        s.pushToast('success', 'Applied fix: Power supply output enabled.');
      } else if (fix.kind === 'rotate_component' && fix.componentId) {
        const ok = s.rotateComponent(fix.componentId);
        if (ok) s.pushToast('success', 'Applied fix: Component rotated.');
      } else if (fix.kind === 'connect_gnd' && fix.fromHole && fix.toHole) {
        const w = s.addWire(fix.fromHole, fix.toHole, '#1e293b', 'GND Fix');
        if (w) s.pushToast('success', 'Applied fix: Connected missing GND wire.');
      } else if (fix.kind === 'remove_wire' && fix.wireId) {
        s.removeWire(fix.wireId);
        s.pushToast('success', 'Applied fix: Removed conflicting wire.');
      }
    },

    recordQuestCompletion: (questId) => {
      const s = get();
      const next = Array.from(new Set([...s.completedQuests, questId]));
      safeSaveJson(STORAGE_QUESTS_KEY, next);
      set({ completedQuests: next });
    },

    updateProjectMetadata: (patch) =>
      set((s) => ({ projectMetadata: { ...s.projectMetadata, ...patch } })),

    openSharedPreview: (payload) => set({ sharedPreviewProject: payload }),

    cloneSharedPreview: () => {
      const s = get();
      if (!s.sharedPreviewProject) return;
      const p = s.sharedPreviewProject;
      const past = pushHistory();
      const circuitPatch = buildCircuitPatch(p.components, p.wires, p.psu, p.fg, p.dmm, p.scope, p.myrio, 'independent', s.activeExperimentId);
      set({
        past,
        future: [],
        workspaceView: 'bench',
        workMode: 'independent',
        psu: p.psu,
        fg: p.fg,
        dmm: p.dmm,
        scope: p.scope,
        myrio: p.myrio,
        projectMetadata: p.metadata,
        sharedPreviewProject: null,
        ...circuitPatch,
      });
      if (typeof window !== 'undefined' && window.location.hash.includes('project=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      s.pushToast('success', `Cloned shared project "${p.metadata.title}" into your workspace.`);
    },

    dismissSharedPreview: () => {
      if (typeof window !== 'undefined' && window.location.hash.includes('project=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      set({ sharedPreviewProject: null });
    },

    restoreAutosaveDraft: () => {
      const s = get();
      if (!s.autosaveDraft) return;
      const d = s.autosaveDraft;
      const circuitPatch = buildCircuitPatch(d.components, d.wires, d.psu, d.fg, d.dmm, d.scope, s.myrio, d.workMode, d.experimentId);
      set({
        activeExperimentId: d.experimentId,
        workMode: d.workMode,
        psu: d.psu,
        fg: d.fg,
        dmm: d.dmm,
        scope: d.scope,
        autosaveDraft: null,
        ...circuitPatch,
      });
      s.pushToast('success', 'Restored your previous autosaved workbench session.');
    },

    discardAutosaveDraft: () => {
      try {
        localStorage.removeItem(STORAGE_AUTOSAVE_KEY);
      } catch {
        // ignore
      }
      set({ autosaveDraft: null });
    },

    undo: () => {
      const s = get();
      if (s.past.length === 0) return;
      const prev = s.past[s.past.length - 1];
      const currentSnap: CircuitSnapshot = {
        components: JSON.parse(JSON.stringify(s.components)),
        wires: JSON.parse(JSON.stringify(s.wires)),
        dmm: JSON.parse(JSON.stringify(s.dmm)),
        scope: JSON.parse(JSON.stringify(s.scope)),
      };
      const nextDmm = prev.dmm ?? s.dmm;
      const nextScope = prev.scope ?? s.scope;
      const circuitPatch = buildCircuitPatch(prev.components, prev.wires, s.psu, s.fg, nextDmm, nextScope, s.myrio);
      set({
        past: s.past.slice(0, -1),
        future: [currentSnap, ...s.future.slice(0, 29)],
        dragSession: null,
        wireDragSession: null,
        dmm: nextDmm,
        scope: nextScope,
        ...circuitPatch,
      });
    },

    redo: () => {
      const s = get();
      if (s.future.length === 0) return;
      const next = s.future[0];
      const currentSnap: CircuitSnapshot = {
        components: JSON.parse(JSON.stringify(s.components)),
        wires: JSON.parse(JSON.stringify(s.wires)),
        dmm: JSON.parse(JSON.stringify(s.dmm)),
        scope: JSON.parse(JSON.stringify(s.scope)),
      };
      const nextDmm = next.dmm ?? s.dmm;
      const nextScope = next.scope ?? s.scope;
      const circuitPatch = buildCircuitPatch(next.components, next.wires, s.psu, s.fg, nextDmm, nextScope, s.myrio);
      set({
        past: [...s.past, currentSnap],
        future: s.future.slice(1),
        dragSession: null,
        wireDragSession: null,
        dmm: nextDmm,
        scope: nextScope,
        ...circuitPatch,
      });
    },

    updatePsu: (patch) => {
      const s = get();
      const psu = { ...s.psu, ...patch };
      const simulation = recompute(s.components, s.wires, psu, s.fg, s.dmm, s.scope, s.myrio);
      const diagnostics = computeDiagnostics(s.components, s.wires, psu, simulation);
      set({ psu, simulation, diagnostics });
    },

    updateFg: (patch) => {
      const s = get();
      const fg = { ...s.fg, ...patch };
      const simulation = recompute(s.components, s.wires, s.psu, fg, s.dmm, s.scope, s.myrio);
      const diagnostics = computeDiagnostics(s.components, s.wires, s.psu, simulation);
      set({ fg, simulation, diagnostics });
    },

    updateDmm: (patch) => {
      const s = get();
      const dmm = { ...s.dmm, ...patch };
      const simulation = recompute(s.components, s.wires, s.psu, s.fg, dmm, s.scope, s.myrio);
      const faultUpdate =
        s.activeFaultSession && !s.activeFaultSession.submitted && patch.mode && patch.mode !== s.dmm.mode
          ? {
              activeFaultSession: {
                ...s.activeFaultSession,
                measurementsUsed: s.activeFaultSession.measurementsUsed + 1,
              },
            }
          : {};
      set({ dmm, simulation, ...faultUpdate });
    },

    updateScope: (patch) => {
      const s = get();
      const scope = { ...s.scope, ...patch };
      const simulation = recompute(s.components, s.wires, s.psu, s.fg, s.dmm, scope, s.myrio);
      set({ scope, simulation });
    },

    updateMyRio: (patch) => {
      const s = get();
      const myrio = { ...s.myrio, ...patch };
      const simulation = recompute(s.components, s.wires, s.psu, s.fg, s.dmm, s.scope, myrio);
      set({ myrio, simulation });
    },

    setQuality3D: (quality3D) => {
      try {
        localStorage.setItem(STORAGE_QUALITY3D_KEY, quality3D);
      } catch {
        // ignore
      }
      set({ quality3D });
    },
    setExploded3D: (exploded3D) => set({ exploded3D }),

    startReplicateMode: () => {
      const s = get();
      if (s.activeExam && !s.activeExam.result) {
        s.pushToast('warning', 'Replicate Mode is disabled during a Practical Examination.');
        return;
      }
      const past = pushHistory();
      const circuitPatch = buildCircuitPatch([], [], s.psu, s.fg, s.dmm, s.scope, s.myrio);
      set({
        past,
        future: [],
        dragSession: null,
        workspaceView: 'bench',
        workMode: 'replicate',
        selectedComponentId: null,
        selectedWireId: null,
        pendingWireStart: null,
        replicateStepIndex: 0,
        replicateSkippedSteps: [],
        replicateWrongHint: null,
        wiringDiff: null,
        verification: null,
        rightTab: 'manual',
        rightSidebarOpen: true,
        ...circuitPatch,
      });
      s.pushToast('info', 'Replicate Mode started. Follow the highlighted holes step by step.');
    },

    setReplicateStepIndex: (replicateStepIndex) =>
      set({ replicateStepIndex, replicateWrongHint: null }),

    skipReplicateStep: (stepId) => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      const guide = exp ? buildConnectionGuide(exp, s.activeAltPreset) : [];
      const skipped = Array.from(new Set([...s.replicateSkippedSteps, stepId]));
      const nextIdx = Math.min(guide.length, s.replicateStepIndex + 1);
      set({
        replicateSkippedSteps: skipped,
        replicateStepIndex: nextIdx,
        replicateWrongHint: null,
      });
      s.pushToast('warning', 'Step skipped after confirmation.');
    },

    runCheckMyWiring: () => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      if (!exp) return;
      const preset = s.activeAltPreset && exp.altPreset ? exp.altPreset : exp.preset;
      const diff = diffCircuitAgainstPreset(s.components, s.wires, preset);
      set({ wiringDiff: diff, rightTab: 'manual', rightSidebarOpen: true });
      s.pushToast(diff.passed ? 'success' : 'warning', diff.summary);
    },

    clearWiringDiff: () => set({ wiringDiff: null }),

    exportExamSheet: () => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      if (!exp) return;
      const html = generateExamSheetHtml(exp, s.activeAltPreset);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `voltbench-exp-${exp.number.replace(/[^a-zA-Z0-9]/g, '')}-exam-sheet.html`;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      s.pushToast('success', `Exam Sheet generated for Exp ${exp.number} (Print → Save as PDF).`);
    },

    openTutorial: (stepIndex = 0) =>
      set({ tutorialOpen: true, tutorialStepIndex: stepIndex }),

    setTutorialStepIndex: (tutorialStepIndex) => set({ tutorialStepIndex }),

    closeTutorial: (markSeen = true) => {
      if (markSeen) {
        try {
          localStorage.setItem(STORAGE_TUTORIAL_SEEN_KEY, 'true');
        } catch {
          // ignore
        }
      }
      set({ tutorialOpen: false });
    },

    runCheckCircuit: () => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      if (!exp) return;
      const report = verifyExperimentCircuit(exp, s.components, s.wires, s.simulation);

      const entry = s.progress.experiments[exp.id];
      if (entry) {
        const nextScore = Math.max(entry.bestVerificationScore, report.score);
        const nextStatus =
          report.passed
            ? entry.observationsRecorded > 0
              ? 'completed'
              : 'verified'
            : entry.status === 'not_started'
              ? 'attempted'
              : entry.status;
        persistProgress({
          ...s.progress,
          activeDates: markTodayActive(s.progress),
          experiments: {
            ...s.progress.experiments,
            [exp.id]: {
              ...entry,
              bestVerificationScore: nextScore,
              status: nextStatus,
              lastPracticedAt: new Date().toISOString(),
            },
          },
        });
      }

      set({ verification: report, rightTab: 'manual', rightSidebarOpen: true });
      s.pushToast(report.passed ? 'success' : 'error', report.summary);
    },

    recordCurrentObservation: () => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      if (!exp) return;
      const sim = s.simulation;
      let values: Record<string, number | string> = {};

      if (exp.id === 'exp-1') {
        const comp = s.components.find((c) => c.id === s.selectedComponentId) ?? s.components[0];
        values = {
          label: comp?.label ?? 'R1',
          bands: comp?.type === 'resistor' ? '4-Band EIA' : comp?.type ?? '-',
          value: comp?.props.resistance ?? comp?.props.capacitance ?? 0,
          tolerance: '±5%',
        };
      } else if (exp.id === 'exp-2') {
        values = {
          device: s.dmm.redProbe && s.dmm.blackProbe ? `${s.dmm.redProbe} → ${s.dmm.blackProbe}` : 'DUT',
          mode: s.dmm.mode,
          reading: sim.dmm.display,
          status: sim.dmm.overRange ? 'Open / Rev' : 'Good',
        };
      } else if (exp.id === 'exp-3') {
        const diode = s.components.find((c) => c.type === 'diode_si' || c.type === 'diode_zener');
        const dr = diode ? sim.components[diode.id] : undefined;
        const vd = dr ? Math.abs(dr.pinVoltages['anode'] - dr.pinVoltages['cathode']) : Math.abs(sim.dmm.value ?? 0);
        const idMa = dr ? Math.abs(dr.current) * 1000 : 0;
        values = {
          vs: Number(s.psu.chAVoltage.toFixed(2)),
          vd: Number(vd.toFixed(3)),
          id_ma: Number(idMa.toFixed(3)),
          r_static: idMa > 0.005 ? Number((vd / (idMa / 1000)).toFixed(1)) : '∞',
        };
      } else if (exp.id === 'exp-4') {
        const vr = s.components.find((c) => c.type === 'variable_resistor');
        const cap = s.components.find((c) => c.type === 'capacitor_ceramic');
        const rVal = vr?.props.resistance ?? 1600;
        const cVal = cap?.props.capacitance ?? 1e-7;
        const phiTh = (Math.atan(2 * Math.PI * s.fg.frequency * rVal * cVal) * 180) / Math.PI;
        const phiPrac = sim.scope.phaseShiftDeg;
        const err = phiTh > 0.1 ? (Math.abs(phiPrac - phiTh) / phiTh) * 100 : 0;
        values = {
          r_ohm: Math.round(rVal),
          freq: s.fg.frequency,
          phi_prac: Number(phiPrac.toFixed(1)),
          phi_th: Number(phiTh.toFixed(1)),
          err: Number(err.toFixed(1)),
        };
      } else if (exp.id === 'exp-5' || exp.id === 'exp-6') {
        const rl = s.components.find((c) => c.type === 'variable_resistor');
        const vdc = Math.abs(sim.scope.ch2Vdc);
        const vac = sim.scope.ch2VacRms;
        const r = vdc > 0.05 ? vac / vdc : 0;
        values = {
          rl: Math.round(rl?.props.resistance ?? 1000),
          vdc: Number(vdc.toFixed(3)),
          vac: Number(vac.toFixed(3)),
          ripple: Number(r.toFixed(4)),
        };
      } else if (exp.id === 'exp-7') {
        const rl = s.components.find((c) => c.type === 'variable_resistor');
        const rVal = rl?.props.resistance ?? 1000;
        const rRes = rl ? sim.components[rl.id] : undefined;
        const vl = rRes ? Math.abs(rRes.pinVoltages['p1'] - rRes.pinVoltages['p2']) : 0;
        const ilMa = (vl / rVal) * 1000;
        values = {
          vs: Number(s.psu.chAVoltage.toFixed(2)),
          rl: Math.round(rVal),
          il_ma: Number(ilMa.toFixed(2)),
          vl: Number(vl.toFixed(3)),
        };
      } else if (exp.id === 'exp-8') {
        const q = s.components.find((c) => c.type === 'bjt_npn');
        const qr = q ? sim.components[q.id] : undefined;
        values = {
          vce: Number(Number(qr?.extra?.vce ?? 0).toFixed(2)),
          ib_ua: Number((Number(qr?.extra?.ib ?? 0) * 1e6).toFixed(1)),
          ic_ma: Number((Number(qr?.extra?.ic ?? 0) * 1e3).toFixed(2)),
          vbe: Number(Number(qr?.extra?.vbe ?? 0).toFixed(3)),
        };
      } else if (exp.id === 'exp-9') {
        const j = s.components.find((c) => c.type === 'jfet_n');
        const jr = j ? sim.components[j.id] : undefined;
        values = {
          vgs: Number(Number(jr?.extra?.vgs ?? 0).toFixed(2)),
          vds: Number(Number(jr?.extra?.vds ?? 0).toFixed(2)),
          id_ma: Number((Number(jr?.extra?.id ?? 0) * 1e3).toFixed(2)),
          region: jr?.region ?? '-',
        };
      } else if (exp.id === 'exp-10') {
        const u1 = s.components.find((c) => c.type === 'opamp_741');
        const vo = u1 ? sim.components[u1.id]?.pinVoltages['p6'] ?? 0 : 0;
        const rf = s.components.find((c) => c.id === 'c-rf')?.props.resistance ?? 10000;
        const rin = s.components.find((c) => c.id === 'c-rin')?.props.resistance ?? 1000;
        const r1 = s.components.find((c) => c.id === 'c-r1')?.props.resistance ?? 1000;
        const r2 = s.components.find((c) => c.id === 'c-r2')?.props.resistance ?? 1000;
        const vin = s.psu.chAVoltage;
        const vth = s.activeAltPreset
          ? -rf * (s.psu.chAVoltage / r1 + s.psu.chBVoltage / r2)
          : -(rf / rin) * vin;
        const err = Math.abs(vth) > 0.01 ? (Math.abs(vo - vth) / Math.abs(vth)) * 100 : 0;
        values = {
          vin: Number(vin.toFixed(2)),
          vout_th: Number(vth.toFixed(2)),
          vout_prac: Number(vo.toFixed(2)),
          err: Number(err.toFixed(2)),
        };
      } else if (exp.id === 'exp-11') {
        values = {
          circuit: s.activeAltPreset ? 'Differentiator' : 'Integrator',
          freq: s.fg.frequency,
          vin_pp: Number(sim.scope.ch1Vpp.toFixed(2)),
          vout_pp: Number(sim.scope.ch2Vpp.toFixed(2)),
          shape: s.activeAltPreset ? 'Inverted Spikes' : 'Inverted Triangle',
        };
      } else if (exp.id === 'exp-12') {
        const ldr = s.components.find((c) => c.type === 'ldr');
        const illum = ldr?.props.illumination ?? 50;
        values = {
          illum,
          r_ldr: Number((getLdrResistance(illum) / 1000).toFixed(2)),
          v_ai0: Number(sim.myrio.ai0Voltage.toFixed(2)),
          adc: sim.myrio.ai0Adc12Bit,
          pwm: sim.myrio.pwmDutyPercent,
        };
      } else if (exp.id === 'exp-13') {
        values = {
          vout: Number(sim.myrio.ai0Voltage.toFixed(3)),
          temp: Number(sim.myrio.tempC.toFixed(1)),
          buzzer: sim.myrio.buzzerOn ? 'ON' : 'OFF',
          bt: sim.myrio.btMessage,
        };
      }

      const row: ObservationRow = { id: uid('obs'), values };
      const existing = s.observations[exp.id] ?? [];
      const nextObs = { ...s.observations, [exp.id]: [...existing, row] };
      safeSaveJson(STORAGE_OBS_KEY, nextObs);

      const entry = s.progress.experiments[exp.id];
      if (entry) {
        persistProgress({
          ...s.progress,
          activeDates: markTodayActive(s.progress),
          experiments: {
            ...s.progress.experiments,
            [exp.id]: {
              ...entry,
              observationsRecorded: existing.length + 1,
              status: entry.bestVerificationScore >= 70 ? 'completed' : 'attempted',
              lastPracticedAt: new Date().toISOString(),
            },
          },
        });
      }

      set({
        observations: nextObs,
        bottomPanelOpen: true,
      });
      s.pushToast('success', `Recorded reading #${existing.length + 1} from live simulation.`);
    },

    runAutoSweep: () => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      if (!exp) return;
      const rows: ObservationRow[] = [];

      const runPoint = (
        components: PlacedComponent[],
        psu: PowerSupplyState,
        fg: FunctionGeneratorState
      ) => runCircuitSimulation({ components, wires: s.wires, psu, fg, dmm: s.dmm, scope: s.scope, myrio: s.myrio });

      if (exp.id === 'exp-3') {
        const vsSteps = s.activeAltPreset
          ? [0, 1, 2, 3, 4, 4.5, 5, 6, 8, 10, 12, 15]
          : [0, 0.2, 0.4, 0.5, 0.6, 0.7, 1.0, 2.0, 4.0, 6.0, 8.0, 10.0];
        for (const vs of vsSteps) {
          const sim = runPoint(s.components, { ...s.psu, enabled: true, chAVoltage: vs }, s.fg);
          const diode = s.components.find((c) => c.type === 'diode_si' || c.type === 'diode_zener');
          const dr = diode ? sim.components[diode.id] : undefined;
          const vd = dr ? Math.abs(dr.pinVoltages['anode'] - dr.pinVoltages['cathode']) : 0;
          const idMa = dr ? Math.abs(dr.current) * 1000 : 0;
          rows.push({
            id: uid('obs'),
            values: {
              vs,
              vd: Number(vd.toFixed(3)),
              id_ma: Number(idMa.toFixed(3)),
              r_static: idMa > 0.01 ? Number((vd / (idMa / 1000)).toFixed(1)) : '∞',
            },
          });
        }
      } else if (exp.id === 'exp-4') {
        const cap = s.components.find((c) => c.type === 'capacitor_ceramic');
        const cVal = cap?.props.capacitance ?? 1e-7;
        const rSteps = [500, 1000, 1600, 2200, 4700, 8200];
        for (const rVal of rSteps) {
          const comps = s.components.map((c) =>
            c.type === 'variable_resistor' ? { ...c, props: { ...c.props, resistance: rVal } } : c
          );
          const sim = runPoint(comps, s.psu, { ...s.fg, enabled: true });
          const phiTh = (Math.atan(2 * Math.PI * s.fg.frequency * rVal * cVal) * 180) / Math.PI;
          const phiPrac = sim.scope.phaseShiftDeg;
          const err = phiTh > 0.1 ? (Math.abs(phiPrac - phiTh) / phiTh) * 100 : 0;
          rows.push({
            id: uid('obs'),
            values: {
              r_ohm: rVal,
              freq: s.fg.frequency,
              phi_prac: Number(phiPrac.toFixed(1)),
              phi_th: Number(phiTh.toFixed(1)),
              err: Number(err.toFixed(1)),
            },
          });
        }
      } else if (exp.id === 'exp-5' || exp.id === 'exp-6') {
        const rlSteps = [220, 470, 1000, 2200, 4700, 10000];
        for (const rlVal of rlSteps) {
          const comps = s.components.map((c) =>
            c.type === 'variable_resistor' ? { ...c, props: { ...c.props, resistance: rlVal } } : c
          );
          const sim = runPoint(comps, { ...s.psu, enabled: true, acTransformerEnabled: true }, s.fg);
          const vdc = Math.abs(sim.scope.ch2Vdc);
          const vac = sim.scope.ch2VacRms;
          rows.push({
            id: uid('obs'),
            values: {
              rl: rlVal,
              vdc: Number(vdc.toFixed(3)),
              vac: Number(vac.toFixed(3)),
              ripple: Number((vdc > 0.05 ? vac / vdc : 0).toFixed(4)),
            },
          });
        }
      } else if (exp.id === 'exp-7') {
        const vsSteps = [2, 4, 6, 8, 10, 11, 12, 13, 14, 15];
        for (const vs of vsSteps) {
          const sim = runPoint(s.components, { ...s.psu, enabled: true, chAVoltage: vs }, s.fg);
          const rl = s.components.find((c) => c.type === 'variable_resistor');
          const rVal = rl?.props.resistance ?? 1000;
          const rRes = rl ? sim.components[rl.id] : undefined;
          const vl = rRes ? Math.abs(rRes.pinVoltages['p1'] - rRes.pinVoltages['p2']) : 0;
          rows.push({
            id: uid('obs'),
            values: {
              vs,
              rl: rVal,
              il_ma: Number(((vl / rVal) * 1000).toFixed(2)),
              vl: Number(vl.toFixed(3)),
            },
          });
        }
      } else if (exp.id === 'exp-8') {
        const vceSteps = [0, 0.2, 0.5, 1, 2, 4, 6, 8, 10];
        for (const vcc of vceSteps) {
          const sim = runPoint(s.components, { ...s.psu, enabled: true, chBVoltage: vcc }, s.fg);
          const q = s.components.find((c) => c.type === 'bjt_npn');
          const qr = q ? sim.components[q.id] : undefined;
          rows.push({
            id: uid('obs'),
            values: {
              vce: Number(Number(qr?.extra?.vce ?? 0).toFixed(2)),
              ib_ua: Number((Number(qr?.extra?.ib ?? 0) * 1e6).toFixed(1)),
              ic_ma: Number((Number(qr?.extra?.ic ?? 0) * 1e3).toFixed(2)),
              vbe: Number(Number(qr?.extra?.vbe ?? 0).toFixed(3)),
            },
          });
        }
      } else if (exp.id === 'exp-9') {
        const vddSteps = [0, 1, 2, 4, 6, 8, 10, 12, 14];
        for (const vdd of vddSteps) {
          const sim = runPoint(s.components, { ...s.psu, enabled: true, chBVoltage: vdd }, s.fg);
          const j = s.components.find((c) => c.type === 'jfet_n');
          const jr = j ? sim.components[j.id] : undefined;
          rows.push({
            id: uid('obs'),
            values: {
              vgs: Number(Number(jr?.extra?.vgs ?? 0).toFixed(2)),
              vds: Number(Number(jr?.extra?.vds ?? 0).toFixed(2)),
              id_ma: Number((Number(jr?.extra?.id ?? 0) * 1e3).toFixed(2)),
              region: jr?.region ?? '-',
            },
          });
        }
      } else if (exp.id === 'exp-10') {
        const rf = s.components.find((c) => c.id === 'c-rf')?.props.resistance ?? 10000;
        const rin = s.components.find((c) => c.id === 'c-rin')?.props.resistance ?? 1000;
        const r1 = s.components.find((c) => c.id === 'c-r1')?.props.resistance ?? 1000;
        const r2 = s.components.find((c) => c.id === 'c-r2')?.props.resistance ?? 1000;
        const vinSteps = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.5];
        for (const vin of vinSteps) {
          const sim = runPoint(s.components, { ...s.psu, enabled: true, chAVoltage: vin, dualRailEnabled: true }, s.fg);
          const u1 = s.components.find((c) => c.type === 'opamp_741');
          const vo = u1 ? sim.components[u1.id]?.pinVoltages['p6'] ?? 0 : 0;
          const vth = s.activeAltPreset
            ? -rf * (vin / r1 + s.psu.chBVoltage / r2)
            : -(rf / rin) * vin;
          rows.push({
            id: uid('obs'),
            values: {
              vin,
              vout_th: Number(vth.toFixed(2)),
              vout_prac: Number(vo.toFixed(2)),
              err: Number((Math.abs(vth) > 0.01 ? (Math.abs(vo - vth) / Math.abs(vth)) * 100 : 0).toFixed(2)),
            },
          });
        }
      } else if (exp.id === 'exp-12') {
        const illumSteps = [0, 25, 50, 75, 100];
        for (const illum of illumSteps) {
          const comps = s.components.map((c) =>
            c.type === 'ldr' ? { ...c, props: { ...c.props, illumination: illum } } : c
          );
          const sim = runPoint(comps, { ...s.psu, enabled: true }, s.fg);
          rows.push({
            id: uid('obs'),
            values: {
              illum,
              r_ldr: Number((getLdrResistance(illum) / 1000).toFixed(2)),
              v_ai0: Number(sim.myrio.ai0Voltage.toFixed(2)),
              adc: sim.myrio.ai0Adc12Bit,
              pwm: sim.myrio.pwmDutyPercent,
            },
          });
        }
      } else if (exp.id === 'exp-13') {
        const tempSteps = [25, 30, 34, 36, 40, 45];
        for (const temp of tempSteps) {
          const comps = s.components.map((c) =>
            c.type === 'lm35' ? { ...c, props: { ...c.props, temperature: temp } } : c
          );
          const sim = runPoint(comps, { ...s.psu, enabled: true }, s.fg);
          rows.push({
            id: uid('obs'),
            values: {
              vout: Number(sim.myrio.ai0Voltage.toFixed(3)),
              temp: Number(sim.myrio.tempC.toFixed(1)),
              buzzer: sim.myrio.buzzerOn ? 'ON' : 'OFF',
              bt: sim.myrio.btMessage,
            },
          });
        }
      } else {
        s.recordCurrentObservation();
        return;
      }

      const nextObs = { ...s.observations, [exp.id]: rows };
      safeSaveJson(STORAGE_OBS_KEY, nextObs);
      const entry = s.progress.experiments[exp.id];
      if (entry) {
        persistProgress({
          ...s.progress,
          activeDates: markTodayActive(s.progress),
          experiments: {
            ...s.progress.experiments,
            [exp.id]: {
              ...entry,
              observationsRecorded: rows.length,
              status: entry.bestVerificationScore >= 70 ? 'completed' : 'attempted',
              lastPracticedAt: new Date().toISOString(),
            },
          },
        });
      }

      set({
        observations: nextObs,
        bottomPanelOpen: true,
        bottomTab: 'graphs',
      });
      s.pushToast('success', `Generated ${rows.length} live simulated readings & updated plot.`);
    },

    updateObservationCell: (expId, rowId, key, value) => {
      const s = get();
      const nextRows = (s.observations[expId] ?? []).map((r) =>
        r.id === rowId ? { ...r, values: { ...r.values, [key]: value } } : r
      );
      const nextObs = { ...s.observations, [expId]: nextRows };
      safeSaveJson(STORAGE_OBS_KEY, nextObs);
      set({ observations: nextObs });
    },

    deleteObservationRow: (expId, rowId) => {
      const s = get();
      const nextObs = {
        ...s.observations,
        [expId]: (s.observations[expId] ?? []).filter((r) => r.id !== rowId),
      };
      safeSaveJson(STORAGE_OBS_KEY, nextObs);
      set({ observations: nextObs });
    },

    clearObservations: (expId) => {
      const s = get();
      const nextObs = { ...s.observations, [expId]: [] };
      safeSaveJson(STORAGE_OBS_KEY, nextObs);
      set({ observations: nextObs });
    },

    saveCurrentCircuit: (name) => {
      const s = get();
      const item: SavedCircuit = {
        id: uid('save'),
        name: name.trim() || `Circuit ${s.savedCircuits.length + 1}`,
        savedAt: new Date().toLocaleString(),
        experimentId: s.activeExperimentId,
        components: JSON.parse(JSON.stringify(s.components)),
        wires: JSON.parse(JSON.stringify(s.wires)),
        psu: { ...s.psu },
        fg: { ...s.fg },
        dmm: { ...s.dmm },
        scope: { ...s.scope },
        myrio: { ...s.myrio },
      };
      const next = [item, ...s.savedCircuits];
      const ok = safeSaveJson(STORAGE_SAVED_KEY, next, (m) => s.pushToast('error', m));
      set({ savedCircuits: next });
      if (ok) s.pushToast('success', `Saved circuit "${item.name}".`);
    },

    loadSavedCircuit: (id) => {
      const s = get();
      const item = s.savedCircuits.find((c) => c.id === id);
      if (!item) return;
      const past = pushHistory();
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(item.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(item.wires));
      const psu = item.psu ? { ...DEFAULT_PSU, ...item.psu } : s.psu;
      const fg = item.fg ? { ...DEFAULT_FG, ...item.fg } : s.fg;
      const dmm = item.dmm ? { ...DEFAULT_DMM, ...item.dmm } : s.dmm;
      const scope = item.scope ? { ...DEFAULT_SCOPE, ...item.scope } : s.scope;
      const myrio = item.myrio ? { ...DEFAULT_MYRIO, ...item.myrio } : s.myrio;
      const circuitPatch = buildCircuitPatch(components, wires, psu, fg, dmm, scope, myrio);
      set({
        past,
        future: [],
        dragSession: null,
        activeExperimentId: item.experimentId,
        psu,
        fg,
        dmm,
        scope,
        myrio,
        verification: null,
        selectedComponentId: null,
        selectedWireId: null,
        workspaceView: 'bench',
        ...circuitPatch,
      });
      s.pushToast('info', `Loaded saved circuit "${item.name}".`);
    },

    deleteSavedCircuit: (id) => {
      const s = get();
      const next = s.savedCircuits.filter((c) => c.id !== id);
      safeSaveJson(STORAGE_SAVED_KEY, next, (m) => s.pushToast('error', m));
      set({ savedCircuits: next });
    },

    exportActiveCircuitJson: (name) => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      return serializeCircuitExport({
        name: name?.trim() || `Exp ${exp?.number ?? 'Lab'} Circuit`,
        experimentId: s.activeExperimentId,
        components: s.components,
        wires: s.wires,
        psu: s.psu,
        fg: s.fg,
        dmm: s.dmm,
        scope: s.scope,
        myrio: s.myrio,
      });
    },

    importCircuitJson: (raw) => {
      const s = get();
      const parsed = parseImportedCircuitJson(raw);
      if (!parsed.ok) {
        s.pushToast('error', parsed.error);
        return false;
      }
      const d = parsed.data;
      const past = pushHistory();
      const psu = d.psu ? { ...DEFAULT_PSU, ...d.psu } : s.psu;
      const fg = d.fg ? { ...DEFAULT_FG, ...d.fg } : s.fg;
      const dmm = d.dmm ? { ...DEFAULT_DMM, ...d.dmm } : s.dmm;
      const scope = d.scope ? { ...DEFAULT_SCOPE, ...d.scope } : s.scope;
      const myrio = d.myrio ? { ...DEFAULT_MYRIO, ...d.myrio } : s.myrio;
      const circuitPatch = buildCircuitPatch(d.components, d.wires, psu, fg, dmm, scope, myrio);
      set({
        past,
        future: [],
        dragSession: null,
        activeExperimentId: EXPERIMENTS.some((e) => e.id === d.experimentId) ? d.experimentId : s.activeExperimentId,
        psu,
        fg,
        dmm,
        scope,
        myrio,
        selectedComponentId: null,
        selectedWireId: null,
        verification: null,
        ...circuitPatch,
      });
      s.pushToast('success', `Imported circuit "${d.name}" (${d.components.length} parts, ${d.wires.length} wires).`);
      return true;
    },

    // Feature 1: Lab Notebook
    setNotebookNote: (expId, patch) => {
      const s = get();
      const curr = s.notebookNotes[expId] ?? {
        studentName: '',
        rollNumber: '',
        notes: '',
        customResult: EXPERIMENTS.find((e) => e.id === expId)?.resultTemplate ?? '',
      };
      const nextNotes = { ...s.notebookNotes, [expId]: { ...curr, ...patch } };
      set({ notebookNotes: nextNotes });
      safeSaveJson(STORAGE_NOTES_KEY, nextNotes, (m) => s.pushToast('error', m));
    },

    saveNotebookSession: (title) => {
      const s = get();
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExperimentId);
      if (!exp) return;
      const note = s.notebookNotes[exp.id];
      const ver = verifyExperimentCircuit(exp, s.components, s.wires, s.simulation);
      const snap = createNotebookSnapshot({
        title,
        studentName: note?.studentName,
        rollNumber: note?.rollNumber,
        personalNotes: note?.notes,
        customResult: note?.customResult,
        exp,
        components: s.components,
        wires: s.wires,
        psu: s.psu,
        fg: s.fg,
        dmm: s.dmm,
        scope: s.scope,
        observations: s.observations[exp.id] ?? [],
        verification: ver,
        simulation: s.simulation,
      });
      const next = [snap, ...s.notebookSessions];
      const ok = safeSaveJson(STORAGE_NOTEBOOK_KEY, next, (m) => s.pushToast('error', m));
      set({ notebookSessions: next });
      if (ok) s.pushToast('success', `Saved notebook session "${snap.title}".`);
    },

    restoreNotebookSession: (sessionId) => {
      const s = get();
      const sess = s.notebookSessions.find((n) => n.id === sessionId);
      if (!sess) return;
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(sess.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(sess.wires));
      const nextObs = { ...s.observations, [sess.experimentId]: JSON.parse(JSON.stringify(sess.observations)) };
      const nextNotes = {
        ...s.notebookNotes,
        [sess.experimentId]: {
          studentName: sess.studentName,
          rollNumber: sess.rollNumber,
          notes: sess.personalNotes,
          customResult: sess.customResult,
        },
      };
      safeSaveJson(STORAGE_OBS_KEY, nextObs);
      safeSaveJson(STORAGE_NOTES_KEY, nextNotes);
      const circuitPatch = buildCircuitPatch(components, wires, sess.psu, sess.fg, sess.dmm, sess.scope, s.myrio);
      set({
        activeExperimentId: sess.experimentId,
        psu: { ...sess.psu },
        fg: { ...sess.fg },
        dmm: { ...sess.dmm },
        scope: { ...sess.scope },
        observations: nextObs,
        notebookNotes: nextNotes,
        verification: sess.verification,
        dragSession: null,
        past: [],
        future: [],
        ...circuitPatch,
      });
      s.pushToast('info', `Restored notebook session "${sess.title}".`);
    },

    deleteNotebookSession: (sessionId) => {
      const s = get();
      const next = s.notebookSessions.filter((n) => n.id !== sessionId);
      safeSaveJson(STORAGE_NOTEBOOK_KEY, next, (m) => s.pushToast('error', m));
      set({ notebookSessions: next });
    },

    // Feature 2: Fault Injection Lab
    startFaultScenario: (scenarioId, difficulty) => {
      const s = get();
      const target =
        (scenarioId ? FAULT_SCENARIOS.find((f) => f.id === scenarioId) : undefined) ??
        pickRandomFaultScenario(difficulty, s.activeFaultSession?.scenario.id);
      const faultedPreset = buildFaultPreset(target);
      const inst = buildInitialInstruments(faultedPreset);
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(faultedPreset.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(faultedPreset.wires));
      const circuitPatch = buildCircuitPatch(components, wires, inst.psu, inst.fg, inst.dmm, inst.scope, inst.myrio);

      set({
        activeExperimentId: target.experimentId,
        activeChallengeId: null,
        dragSession: null,
        ...inst,
        ...circuitPatch,
        verification: null,
        selectedComponentId: null,
        selectedWireId: null,
        past: [],
        future: [],
        activeFaultSession: {
          scenario: target,
          startedAt: Date.now(),
          measurementsUsed: 0,
          hintsUsed: 0,
          submitted: false,
          chosenComponentId: null,
          chosenCategory: null,
          score: null,
          passed: null,
          feedback: null,
        },
      });
      s.pushToast('info', `Fault Scenario Loaded: ${target.title}. Probe the circuit in 2D Board to diagnose!`);
    },

    requestFaultHint: () => {
      const s = get();
      if (!s.activeFaultSession || s.activeFaultSession.submitted) return;
      const nextHints = Math.min(2, s.activeFaultSession.hintsUsed + 1);
      set({
        activeFaultSession: { ...s.activeFaultSession, hintsUsed: nextHints },
      });
    },

    submitFaultDiagnosis: (componentId, category) => {
      const s = get();
      const sess = s.activeFaultSession;
      if (!sess) return;
      const elapsedSeconds = Math.max(1, Math.round((Date.now() - sess.startedAt) / 1000));
      const graded = gradeFaultDiagnosis({
        scenario: sess.scenario,
        chosenComponentId: componentId,
        chosenCategory: category,
        measurementsUsed: sess.measurementsUsed,
        hintsUsed: sess.hintsUsed,
        elapsedSeconds,
      });

      const nextProgress: StudentProgressState = {
        ...s.progress,
        activeDates: markTodayActive(s.progress),
        faultAttempts: [
          {
            id: uid('flt'),
            scenarioId: sess.scenario.id,
            difficulty: sess.scenario.difficulty,
            passed: graded.passed,
            score: graded.score,
            measurementsUsed: sess.measurementsUsed,
            hintsUsed: sess.hintsUsed,
            elapsedSeconds,
            timestamp: new Date().toISOString(),
          },
          ...s.progress.faultAttempts,
        ].slice(0, 50),
      };
      persistProgress(nextProgress);

      set({
        activeFaultSession: {
          ...sess,
          submitted: true,
          chosenComponentId: componentId,
          chosenCategory: category,
          score: graded.score,
          passed: graded.passed,
          feedback: graded.feedback,
        },
      });
      s.pushToast(graded.passed ? 'success' : 'warning', graded.feedback);
    },

    revealAndRepairFault: () => {
      const s = get();
      if (!s.activeFaultSession) return;
      const exp = EXPERIMENTS.find((e) => e.id === s.activeFaultSession!.scenario.experimentId);
      if (!exp) return;
      const basePreset =
        s.activeFaultSession.scenario.id === 'flt-open-cap-hwr' && exp.altPreset
          ? exp.altPreset
          : exp.preset;
      const inst = buildInitialInstruments(basePreset);
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(basePreset.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(basePreset.wires));
      const circuitPatch = buildCircuitPatch(components, wires, inst.psu, inst.fg, inst.dmm, inst.scope, inst.myrio);
      set({
        ...circuitPatch,
        ...inst,
        dragSession: null,
        workspaceView: 'bench',
      });
      s.pushToast('success', 'Fault repaired! Nominal circuit restored on breadboard.');
    },

    exitFaultLab: () => set({ activeFaultSession: null, workspaceView: 'bench' }),

    // Feature 4: Circuit Versioning
    saveCircuitVersion: (name, notes = '') => {
      const s = get();
      const ver: CircuitVersion = {
        id: uid('ver'),
        name: name.trim() || `Version ${s.circuitVersions.length + 1}`,
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
        experimentId: s.activeExperimentId,
        components: JSON.parse(JSON.stringify(s.components)),
        wires: JSON.parse(JSON.stringify(s.wires)),
        psu: { ...s.psu },
        fg: { ...s.fg },
        dmm: { ...s.dmm },
        scope: { ...s.scope },
        myrio: { ...s.myrio },
        simulation: JSON.parse(JSON.stringify(s.simulation)),
      };
      const next = [ver, ...s.circuitVersions].slice(0, 30);
      const ok = safeSaveJson(STORAGE_VERSIONS_KEY, next, (m) => s.pushToast('error', m));
      set({ circuitVersions: next });
      if (ok) s.pushToast('success', `Captured snapshot "${ver.name}".`);
    },

    restoreCircuitVersion: (versionId) => {
      const s = get();
      const ver = s.circuitVersions.find((v) => v.id === versionId);
      if (!ver) return;
      const past = pushHistory();
      const components: PlacedComponent[] = JSON.parse(JSON.stringify(ver.components));
      const wires: Wire[] = JSON.parse(JSON.stringify(ver.wires));
      const circuitPatch = buildCircuitPatch(components, wires, ver.psu, ver.fg, ver.dmm, ver.scope, ver.myrio);
      set({
        past,
        future: [],
        dragSession: null,
        activeExperimentId: ver.experimentId,
        psu: { ...ver.psu },
        fg: { ...ver.fg },
        dmm: { ...ver.dmm },
        scope: { ...ver.scope },
        myrio: { ...ver.myrio },
        workspaceView: 'bench',
        ...circuitPatch,
      });
      s.pushToast('info', `Restored circuit version "${ver.name}".`);
    },

    deleteCircuitVersion: (versionId) => {
      const s = get();
      const next = s.circuitVersions.filter((v) => v.id !== versionId);
      safeSaveJson(STORAGE_VERSIONS_KEY, next, (m) => s.pushToast('error', m));
      set({ circuitVersions: next });
    },

    // Feature 5: Progress, Quizzes & Practical Exam
    answerQuizQuestion: (questionId, optionIndex) => {
      const s = get();
      const q = EXPERIMENT_QUIZZES.find((item) => item.id === questionId);
      if (!q) return;
      const nextAnswers = { ...s.progress.quizAnswers, [questionId]: optionIndex };
      const expQuestions = EXPERIMENT_QUIZZES.filter((item) => item.experimentId === q.experimentId);
      const correctCount = expQuestions.filter((item) => nextAnswers[item.id] === item.correctIndex).length;
      const entry = s.progress.experiments[q.experimentId];

      const nextProgress: StudentProgressState = {
        ...s.progress,
        activeDates: markTodayActive(s.progress),
        quizAnswers: nextAnswers,
        experiments: entry
          ? {
              ...s.progress.experiments,
              [q.experimentId]: {
                ...entry,
                quizCorrect: correctCount,
                quizTotal: expQuestions.length,
                status: entry.status === 'not_started' ? 'attempted' : entry.status,
              },
            }
          : s.progress.experiments,
      };
      persistProgress(nextProgress);
    },

    recordStudySeconds: (seconds) => {
      const s = get();
      const entry = s.progress.experiments[s.activeExperimentId];
      if (!entry) return;
      const nextProgress: StudentProgressState = {
        ...s.progress,
        activeDates: markTodayActive(s.progress),
        experiments: {
          ...s.progress.experiments,
          [s.activeExperimentId]: {
            ...entry,
            timeSpentSeconds: entry.timeSpentSeconds + seconds,
          },
        },
      };
      persistProgress(nextProgress);
    },

    startPracticalExam: (specId) => {
      const s = get();
      const spec =
        (specId ? PRACTICAL_EXAM_POOL.find((p) => p.id === specId) : undefined) ??
        PRACTICAL_EXAM_POOL[Math.floor(Math.random() * PRACTICAL_EXAM_POOL.length)];
      const circuitPatch = buildCircuitPatch([], [], DEFAULT_PSU, DEFAULT_FG, DEFAULT_DMM, DEFAULT_SCOPE, DEFAULT_MYRIO);
      set({
        activeExperimentId: spec.experimentId,
        workMode: 'independent',
        workspaceView: 'bench',
        dragSession: null,
        psu: { ...DEFAULT_PSU },
        fg: { ...DEFAULT_FG },
        dmm: { ...DEFAULT_DMM },
        scope: { ...DEFAULT_SCOPE },
        myrio: { ...DEFAULT_MYRIO },
        past: [],
        future: [],
        verification: null,
        activeFaultSession: null,
        ...circuitPatch,
        activeExam: {
          spec,
          startedAt: Date.now(),
          result: null,
        },
      });
      s.pushToast('info', `Practical Exam Started: ${spec.title}. Build the circuit independently!`);
    },

    submitPracticalExam: (studentMetricValue) => {
      const s = get();
      if (!s.activeExam) return;
      const exp = EXPERIMENTS.find((e) => e.id === s.activeExam!.spec.experimentId);
      if (!exp) return;
      const elapsedSeconds = Math.max(1, Math.round((Date.now() - s.activeExam.startedAt) / 1000));
      const attempt = evaluatePracticalExam({
        spec: s.activeExam.spec,
        exp,
        components: s.components,
        wires: s.wires,
        sim: s.simulation,
        studentValue: studentMetricValue,
        elapsedSeconds,
      });

      const nextProgress: StudentProgressState = {
        ...s.progress,
        activeDates: markTodayActive(s.progress),
        examHistory: [attempt, ...s.progress.examHistory].slice(0, 30),
        measurementAccuracyHits: s.progress.measurementAccuracyHits + (attempt.readingAccurate ? 1 : 0),
        measurementAccuracyTotal: s.progress.measurementAccuracyTotal + 1,
      };
      persistProgress(nextProgress);

      set({
        activeExam: { ...s.activeExam, result: attempt },
        workspaceView: 'progress',
      });
      s.pushToast(attempt.finalScore >= 70 ? 'success' : 'warning', attempt.feedback);
    },

    exitPracticalExam: () => set({ activeExam: null }),

    pushToast: (type, message) => {
      const id = uid('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, type, message }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 3800);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  };
});
