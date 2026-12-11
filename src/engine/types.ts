export type ThemeMode = 'light' | 'dark' | 'system';
export type ViewMode = '2d' | 'schematic' | '3d';
export type WorkMode = 'guided' | 'replicate' | 'independent' | 'challenge';
export type CurrentFlowMode = 'off' | 'conventional' | 'electron';
export type Quality3D = 'low' | 'balanced' | 'high' | 'ultra';
export type HeatmapMode = 'off' | 'voltage' | 'current' | 'power' | 'connectivity';

export type ComponentCategory =
  | 'passive'
  | 'semiconductor'
  | 'ic'
  | 'source'
  | 'control'
  | 'sensor'
  | 'output';

export type ComponentType =
  | 'resistor'
  | 'variable_resistor'
  | 'potentiometer'
  | 'capacitor_ceramic'
  | 'capacitor_electrolytic'
  | 'inductor'
  | 'diode_si'
  | 'diode_zener'
  | 'led'
  | 'photodiode'
  | 'bjt_npn'
  | 'bjt_pnp'
  | 'jfet_n'
  | 'mosfet_n'
  | 'opamp_741'
  | 'opamp_358'
  | 'ic_555'
  | 'battery'
  | 'dc_supply_tap'
  | 'ac_transformer'
  | 'func_gen_tap'
  | 'ground'
  | 'switch_spst'
  | 'switch_spdt'
  | 'push_button'
  | 'ldr'
  | 'thermistor_ntc'
  | 'lm35'
  | 'lamp'
  | 'buzzer'
  | 'myrio'
  | 'hc05';

export interface PinDefinition {
  id: string;
  label: string;
  /** Offset in breadboard grid columns (dx) and rows (dy) relative to anchor hole */
  dx: number;
  dy: number;
  /** Polarity or role hint */
  role?: 'anode' | 'cathode' | 'base' | 'collector' | 'emitter' | 'gate' | 'drain' | 'source' | 'pos' | 'neg' | 'out' | 'gnd' | 'signal' | 'wip';
}

export interface ComponentDefinition {
  type: ComponentType;
  name: string;
  shortName: string;
  category: ComponentCategory;
  description: string;
  functionInfo: string;
  partNumbers?: string[];
  pins: PinDefinition[];
  defaultProps: ComponentProperties;
  /** Whether DIP package straddles the central IC trench (rows e and f) */
  isDip?: boolean;
  /** Explicitly mark passive/display-only components if not electrically stamped */
  displayOnly?: boolean;
}

export type ComponentFaultMode =
  | 'normal'
  | 'open'
  | 'short'
  | 'reversed'
  | 'open_base'
  | 'open_collector'
  | 'open_emitter'
  | 'swapped_bc'
  | 'leaky';

export interface ComponentProperties {
  resistance?: number; // Ohms
  maxResistance?: number; // Ohms for rheostat/pot
  wiper?: number; // 0..1
  tolerance?: number; // % (e.g. 1, 5, 10)
  powerRatingW?: number; // Watts (e.g. 0.25, 0.5, 1)
  capacitance?: number; // Farads
  voltageRating?: number; // Max DC voltage rating (V)
  esr?: number; // Equivalent series resistance (Ohms)
  inductance?: number; // Henries
  voltage?: number; // Volts (DC/Battery/Zener Vz)
  vz?: number; // Zener breakdown voltage (V)
  vf?: number; // Diode / LED forward drop (V)
  beta?: number; // BJT h_fe
  idss?: number; // JFET I_DSS (A)
  vp?: number; // JFET pinch-off voltage (negative V)
  vth?: number; // MOSFET threshold voltage (V)
  gain?: number; // Op-amp open-loop gain
  ledColor?: 'red' | 'green' | 'yellow' | 'blue' | 'white';
  closed?: boolean; // Switch / button state
  spdtThrow?: 'A' | 'B';
  illumination?: number; // 0..100% (Dark -> Very Bright) for LDR/Photodiode
  temperature?: number; // deg C for LM35 / NTC
  faultMode?: ComponentFaultMode; // For testing/challenges/fault injection
  partNumber?: string;
  channel?: 'A' | 'B' | 'pos15' | 'neg15';
}

/**
 * A breadboard hole identifier:
 * - Main grid: "c12r2" (col 1..63, rowIndex 0..9 where 0..4 = a..e, 5..9 = f..j)
 * - Power rails: "rail:top+:12", "rail:top-:12", "rail:bot+:12", "rail:bot-:12"
 * - Off-board instrument/bench terminals: "bench:psuA+", "bench:psuA-", "bench:psuB+", "bench:psuB-",
 *   "bench:psu+15", "bench:psu-15", "bench:fg+", "bench:fg-", "bench:ac1", "bench:acCT", "bench:ac2", "bench:gnd"
 */
export type HoleId = string;

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  label: string; // e.g., R1, D1, Q1, U1
  /** Anchor column (1..63) */
  col: number;
  /** Anchor row index (0..9: 0=a..4=e, 5=f..9=j) */
  row: number;
  /** Rotation in degrees: 0, 90, 180, 270 (ignored for DIP ICs) */
  rotation: 0 | 90 | 180 | 270;
  props: ComponentProperties;
}

export type WireColor =
  | '#ef4444' // Red (+V)
  | '#1e293b' // Black (GND)
  | '#eab308' // Yellow (Signal)
  | '#22c55e' // Green (Signal)
  | '#3b82f6' // Blue (Signal)
  | '#f97316' // Orange
  | '#06b6d4' // Cyan
  | '#e2e8f0'; // White

export interface WireRoutePoint {
  /** Offsets in 3D world units or 2D SVG deltas added to the interpolated curve midpoint */
  x: number;
  y: number;
  z?: number;
}

export interface Wire {
  id: string;
  from: HoleId;
  to: HoleId;
  color: WireColor;
  label?: string;
  controlPoints?: WireRoutePoint[];
}

export type DmmMode =
  | 'OFF'
  | 'DCV'
  | 'ACV'
  | 'DCA'
  | 'ACA'
  | 'OHM'
  | 'DIODE'
  | 'CONT'
  | 'CAP'
  | 'IND';

export interface DmmState {
  mode: DmmMode;
  redProbe: HoleId | null;
  blackProbe: HoleId | null;
  range: string;
}

export type WaveformType = 'sine' | 'square' | 'triangle' | 'ramp';

export interface FunctionGeneratorState {
  enabled: boolean;
  waveform: WaveformType;
  frequency: number; // Hz
  amplitudeVpp: number; // V peak-to-peak
  dcOffset: number; // V
}

export interface PowerSupplyState {
  enabled: boolean;
  chAVoltage: number; // 0..30 V (Vs / VBB / VGG)
  chACurrentLimit: number; // A
  chBVoltage: number; // 0..30 V (VCC / VDD)
  chBCurrentLimit: number; // A
  dualRailEnabled: boolean; // +/- 15 V for IC 741
  acTransformerEnabled: boolean; // 9-0-9 Vrms 50 Hz
  acRmsVoltage: number; // default 9 Vrms
  acFrequency: number; // default 50 Hz
}

export interface OscilloscopeState {
  enabled: boolean;
  ch1Probe: HoleId | null;
  ch2Probe: HoleId | null;
  ch1VoltsPerDiv: number;
  ch2VoltsPerDiv: number;
  timePerDivMs: number;
  ch1Coupling: 'DC' | 'AC' | 'GND';
  ch2Coupling: 'DC' | 'AC' | 'GND';
  xyMode: boolean;
  triggerLevel: number;
  paused: boolean;
}

export interface MyRioState {
  enabled: boolean;
  mode: 'ldr_pwm' | 'temp_bt';
  thresholdTempC: number;
  baudRate: number;
  uartLog: { time: string; message: string; alert: boolean }[];
}

export interface SimulationDiagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  message: string;
  componentId?: string;
  holeIds?: HoleId[];
}

export interface ComponentSimResult {
  componentId: string;
  pinVoltages: Record<string, number>;
  current: number; // Primary branch current (A)
  power: number; // Watts
  /** Extra telemetry e.g. LED brightness 0..1, BJT region, buzzer active */
  ledBrightness?: number;
  buzzerOn?: boolean;
  region?: string;
  extra?: Record<string, number | string>;
}

export interface ScopeWaveformData {
  timesMs: number[];
  ch1: number[];
  ch2: number[];
  ch1Vpp: number;
  ch2Vpp: number;
  ch1Vdc: number;
  ch1VacRms: number;
  ch2Vdc: number;
  ch2VacRms: number;
  frequencyHz: number;
  periodMs: number;
  phaseShiftDeg: number;
  lissajousY1: number;
  lissajousY2: number;
}

export interface DmmReading {
  display: string;
  value: number | null;
  unit: string;
  overRange: boolean;
  warning?: string;
  beep?: boolean;
}

export interface MyRioTelemetry {
  ai0Voltage: number;
  ai0Adc12Bit: number;
  ai1Voltage: number;
  pwmDutyPercent: number;
  ledBrightnessLabel: string;
  tempC: number;
  buzzerOn: boolean;
  btMessage: string;
}

export interface SimulationResult {
  converged: boolean;
  iterations: number;
  timestamp: number;
  nodeVoltages: Record<number, number>; // canonical node -> Volts
  holeVoltages: Record<HoleId, number>;
  holeToNode: Record<HoleId, number>;
  components: Record<string, ComponentSimResult>;
  wireCurrents: Record<string, number>; // wireId -> Amps
  psuACurrent: number;
  psuBCurrent: number;
  dmm: DmmReading;
  scope: ScopeWaveformData;
  myrio: MyRioTelemetry;
  diagnostics: SimulationDiagnostic[];
}

export interface ObservationColumn {
  key: string;
  label: string;
  unit?: string;
}

export interface ObservationRow {
  id: string;
  values: Record<string, number | string>;
}

export interface GuidedStep {
  id: string;
  title: string;
  instruction: string;
  purpose: string;
  targetComponentType?: ComponentType;
  targetHoles?: HoleId[];
}

export interface ExperimentPreset {
  components: PlacedComponent[];
  wires: Wire[];
  powerSupply?: Partial<PowerSupplyState>;
  funcGen?: Partial<FunctionGeneratorState>;
  dmm?: Partial<DmmState>;
  scope?: Partial<OscilloscopeState>;
  myrio?: Partial<MyRioState>;
}

export interface ExperimentRecord {
  id: string;
  number: string; // e.g., "1", "4*", "13"
  sourcePages: string;
  title: string;
  shortTitle: string;
  category: string;
  aim: string;
  apparatus: string[];
  requiredComponents: ComponentType[];
  procedure: string[];
  formulas: { label: string; expression: string }[];
  precautions: string[];
  expectedTrend: string;
  expectedGraphDescription: string;
  resultTemplate: string;
  errataNote?: string;
  /** Clearly separated educational explanations (Learn Mode) */
  learnNotes: {
    whyConnections: string;
    instrumentPlacement: string;
    parameterSensitivity: string;
    polarityReversal: string;
    graphShapeReason: string;
  };
  observationTables: {
    id: string;
    title: string;
    columns: ObservationColumn[];
    xAxisKey?: string;
    yAxisKeys?: string[];
    xLabel?: string;
    yLabel?: string;
  }[];
  guidedSteps: GuidedStep[];
  preset: ExperimentPreset;
  /** Optional secondary preset (e.g., With Filter / Reverse Bias / Adder / Integrator) */
  altPresetName?: string;
  altPreset?: ExperimentPreset;
}

export interface ChallengeDefinition {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  description: string;
  objective: string;
  points: number;
  starterPreset: ExperimentPreset;
  hint: string;
  evaluate: (
    components: PlacedComponent[],
    wires: Wire[],
    sim: SimulationResult
  ) => { passed: boolean; score: number; feedback: string };
}

// --- Part 2: GND Validation ---
export interface GndValidationResult {
  allowed: boolean;
  enforcedColor: WireColor;
  errorMessage?: string;
  colorNotice?: string;
  isGroundWire: boolean;
}

// --- Part 3: Exam-Ready Connection Guide & Replicate Mode ---
export interface ConnectionStep {
  id: string;
  index: number;
  kind: 'place' | 'wire';
  title: string;
  instruction: string;
  reason: string;
  targetHoles: HoleId[];
  /** Placement metadata */
  componentType?: ComponentType;
  componentLabel?: string;
  componentValue?: string;
  col?: number;
  row?: number;
  rotation?: 0 | 90 | 180 | 270;
  /** Wire metadata */
  fromHole?: HoleId;
  toHole?: HoleId;
  fromDesc?: string;
  toDesc?: string;
  wireColor?: WireColor;
  wireColorName?: string;
}

export interface NetlistDiff {
  matchedCount: number;
  totalRequired: number;
  missingComponents: { label: string; type: ComponentType; value: string; hole: HoleId }[];
  missingConnections: { from: HoleId; to: HoleId; description: string; colorName: string }[];
  extraConnections: { wireId: string; from: HoleId; to: HoleId; description: string }[];
  passed: boolean;
  summary: string;
}

// --- Part 4: Dynamic Hover Explanations ---
export type WireRole = 'Supply' | 'Ground Return' | 'Signal' | 'Feedback';

export interface WireExplanation {
  wireId: string;
  connectionText: string;
  netName: string;
  voltageFrom: number;
  voltageTo: number;
  current: number;
  role: WireRole;
  howItWorks: string;
  commonMistake?: string;
}

export interface ComponentExplanation {
  componentId: string;
  label: string;
  name: string;
  partNumber?: string;
  pins: { id: string; label: string; hole: HoleId; voltage: number; isGnd: boolean }[];
  current: number;
  power: number;
  region?: string;
  liveSummary: string;
}

export interface DiagnosticSuggestedFix {
  label: string;
  description: string;
  kind:
    | 'rotate_component'
    | 'connect_gnd'
    | 'remove_wire'
    | 'enable_psu'
    | 'move_component_free';
  componentId?: string;
  wireId?: string;
  fromHole?: HoleId;
  toHole?: HoleId;
}

export interface RichDiagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info' | 'success';
  title: string;
  category: string;
  componentId?: string;
  pinId?: string;
  holeIds?: HoleId[];
  wireId?: string;
  netNode?: number;
  whyMatters: string;
  evidence?: string;
  suggestion: string;
  certainty: 'high' | 'medium';
  fix?: DiagnosticSuggestedFix;
}

export interface CircuitProjectMetadata {
  title: string;
  description: string;
  author: string;
  createdAt: string;
}
