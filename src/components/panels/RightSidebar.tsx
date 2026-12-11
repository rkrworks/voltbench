import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  BookMarked,
  Bot,
  Bug,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  Focus,
  Gauge,
  GraduationCap,
  Info,
  RotateCw,
  Send,
  ShieldAlert,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import { formatHoleLabel } from '../../engine/breadboard';
import { buildConnectionGuide, evaluateReplicateStep } from '../../engine/connectionGuide';
import { askCircuitCopilot, COPILOT_SUGGESTED_QUESTIONS, CopilotResponse } from '../../engine/copilot';
import {
  formatCapacitance,
  formatCurrent,
  formatInductance,
  formatResistance,
  formatVoltage,
  getResistorColorBands,
} from '../../engine/colorCode';
import { getComponentPinHoles } from '../../engine/breadboard';
import { getComponentPinTerminalMeta, buildTerminalInspection } from '../../engine/terminalTooltip';
import { getLdrResistance } from '../../engine/solver';
import { WireColor } from '../../engine/types';
import { CHALLENGES } from '../../engine/verifier';
import { useLabStore } from '../../store/labStore';
import { InstrumentsPanel } from '../instruments/InstrumentsPanel';

export const RightSidebar: React.FC = () => {
  const {
    rightTab,
    setRightTab,
    components,
    selectedComponentId,
    selectedWireId,
    selectComponent,
    updateComponentProps,
    rotateComponent,
    duplicateComponent,
    copySelectedComponent,
    removeComponent,
    updateWireProps,
    updateWireRoute,
    duplicateWire,
    removeWire,
    triggerCameraCommand,
    setCopilotHighlights,
    psu,
    fg,
    splitRails,
    routeHoleToLowerGroundRail,
    updatePsu,
    diagnostics,
    applyDiagnosticFix,
    simulation,
    activeExperimentId,
    verification,
    learnModeOpen,
    setLearnModeOpen,
    activeChallengeId,
    challengeResult,
    evaluateActiveChallenge,
    workMode,
    setWorkMode,
    guidedStepIndex,
    setGuidedStepIndex,
    wires,
    activeAltPreset,
    replicateStepIndex,
    replicateSkippedSteps,
    replicateWrongHint,
    wiringDiff,
    startReplicateMode,
    setReplicateStepIndex,
    skipReplicateStep,
    runCheckMyWiring,
    clearWiringDiff,
    exportExamSheet,
    activeFaultSession,
    setWorkspaceView,
    activeExam,
    submitPracticalExam,
    exitPracticalExam,
    panelSizes,
    setPanelSizes,
  } = useLabStore();

  const [examInput, setExamInput] = useState('');
  const [confirmSkipStepId, setConfirmSkipStepId] = useState<string | null>(null);
  const [confirmFixId, setConfirmFixId] = useState<string | null>(null);
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotAnswer, setCopilotAnswer] = useState<CopilotResponse | null>(null);
  const selectedComp = components.find((c) => c.id === selectedComponentId) ?? null;
  const selectedWire = wires.find((w) => w.id === selectedWireId) ?? null;
  const selectedDef = selectedComp ? COMPONENT_LIBRARY[selectedComp.type] : null;
  const selectedSim = selectedComp ? simulation.components[selectedComp.id] : null;
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
  const activeChallenge = CHALLENGES.find((c) => c.id === activeChallengeId);
  const hideFaultDetails = Boolean(activeFaultSession && !activeFaultSession.submitted);
  const connectionGuide = useMemo(
    () => (exp ? buildConnectionGuide(exp, activeAltPreset) : []),
    [exp, activeAltPreset]
  );

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = panelSizes.rightWidth;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(260, Math.min(440, startW - (ev.clientX - startX)));
      setPanelSizes({ rightWidth: next });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside
      style={{ width: panelSizes.rightWidth }}
      className="relative flex h-full shrink-0 flex-col border-l border-bench-border bg-bench-surface"
      aria-label="Right Instruments, Inspector, and Lab Guide Sidebar"
    >
      {/* Left Resize Handle */}
      <div
        onPointerDown={startResize}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize right sidebar"
        className="absolute left-0 top-0 bottom-0 z-20 w-1 cursor-col-resize hover:bg-bench-accent/50"
      />

      {/* Tabs */}
      <div role="tablist" className="grid grid-cols-4 border-b border-bench-border text-[10.5px] font-medium">
        <button
          role="tab"
          aria-selected={rightTab === 'instruments'}
          onClick={() => setRightTab('instruments')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            rightTab === 'instruments'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <Gauge className="h-3.5 w-3.5" />
          Bench
        </button>
        <button
          role="tab"
          aria-selected={rightTab === 'inspector'}
          onClick={() => setRightTab('inspector')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            rightTab === 'inspector'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Inspect
        </button>
        <button
          role="tab"
          aria-selected={rightTab === 'diagnostics'}
          onClick={() => setRightTab('diagnostics')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            rightTab === 'diagnostics'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <ShieldAlert className={`h-3.5 w-3.5 ${errorCount > 0 ? 'text-bench-danger' : warnCount > 0 ? 'text-bench-amber' : ''}`} />
          Checks
          {(errorCount + warnCount) > 0 && (
            <span className={`rounded-full px-1 font-mono text-[9px] font-bold text-white ${errorCount > 0 ? 'bg-bench-danger' : 'bg-bench-amber'}`}>
              {errorCount + warnCount}
            </span>
          )}
        </button>
        <button
          role="tab"
          aria-selected={rightTab === 'manual'}
          onClick={() => setRightTab('manual')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            rightTab === 'manual'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <BookMarked className="h-3.5 w-3.5" />
          Guide
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {rightTab === 'instruments' && <InstrumentsPanel />}

        {/* COMPONENT & WIRE INSPECTOR */}
        {rightTab === 'inspector' && (
          <div className="p-3 text-xs">
            {selectedWire ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between border-b border-bench-border pb-2.5">
                  <div>
                    <div className="font-mono text-xs font-semibold text-bench-accent">
                      JUMPER WIRE
                    </div>
                    <div className="text-sm font-semibold text-bench-ink">
                      {formatHoleLabel(selectedWire.from)} → {formatHoleLabel(selectedWire.to)}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => duplicateWire(selectedWire.id)}
                      className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:text-bench-ink"
                      title="Duplicate wire"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => removeWire(selectedWire.id)}
                      className="rounded-sharp border border-bench-danger/40 p-1.5 text-bench-danger hover:bg-bench-danger/10"
                      title="Delete wire"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-panel border border-bench-border bg-bench-panel p-2.5">
                  <div>
                    <label className="block text-[10.5px] font-medium text-bench-muted">Wire Label</label>
                    <input
                      type="text"
                      value={selectedWire.label ?? ''}
                      placeholder="e.g. +5V Rail, Output Sig"
                      onChange={(e) => updateWireProps(selectedWire.id, { label: e.target.value })}
                      className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-xs text-bench-ink"
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[10.5px] font-medium text-bench-muted">Wire Insulation Colour</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['#ef4444', '#1e293b', '#eab308', '#22c55e', '#3b82f6', '#f97316', '#06b6d4', '#e2e8f0'] as WireColor[]).map((hex) => (
                        <button
                          key={hex}
                          onClick={() => updateWireProps(selectedWire.id, { color: hex })}
                          aria-label={`Set wire colour ${hex}`}
                          className={`h-5 w-5 rounded-full border ${
                            selectedWire.color === hex
                              ? 'ring-2 ring-bench-accent ring-offset-1 ring-offset-bench-panel'
                              : 'border-bench-border-strong'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-bench-border pt-2 font-mono text-[11px]">
                    <span className="text-bench-muted">Live Wire Current</span>
                    <strong className="text-bench-accent">
                      {formatCurrent(simulation.wireCurrents[selectedWire.id] ?? 0)}
                    </strong>
                  </div>
                  <button
                    onClick={() => updateWireRoute(selectedWire.id, [])}
                    className="w-full rounded-sharp border border-bench-border bg-bench-surface py-1 text-[11px] text-bench-muted hover:text-bench-ink"
                  >
                    Reset Visual Route Curve
                  </button>
                </div>
                <p className="text-[10.5px] text-bench-muted">
                  Tip: Drag the orange endpoints in 3D/2D to change electrical holes, or drag the teal midpoint to adjust wire arch visually.
                </p>
              </div>
            ) : !selectedComp || !selectedDef ? (
              <div className="rounded-panel border border-dashed border-bench-border p-6 text-center text-bench-muted">
                Click any component or jumper wire in 3D, 2D, or Schematic view to inspect live telemetry and configure parameters.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start justify-between border-b border-bench-border pb-2.5">
                  <div>
                    <div className="font-mono text-xs font-semibold text-bench-accent">
                      {selectedComp.label}
                    </div>
                    <div className="text-sm font-semibold text-bench-ink">{selectedDef.name}</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => triggerCameraCommand('focus')}
                      className="rounded-sharp border border-bench-border p-1.5 text-bench-accent hover:border-bench-accent"
                      title="Focus 3D camera"
                      aria-label="Focus 3D camera on component"
                    >
                      <Focus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => duplicateComponent(selectedComp.id)}
                      className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:text-bench-ink"
                      title="Duplicate component"
                      aria-label="Duplicate component"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {!selectedDef.isDip && (
                      <button
                        onClick={() => rotateComponent(selectedComp.id)}
                        className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:text-bench-ink"
                        title="Rotate 90°"
                        aria-label="Rotate component 90 degrees"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => removeComponent(selectedComp.id)}
                      className="rounded-sharp border border-bench-danger/40 p-1.5 text-bench-danger hover:bg-bench-danger/10"
                      title="Delete component"
                      aria-label="Delete component"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {hideFaultDetails && (
                  <div className="rounded-panel border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-bench-amber">
                    Troubleshooting Mode Active: Internal component fault properties are hidden. Use the DMM and CRO to diagnose!
                  </div>
                )}

                {/* Live EIA Colour Bands Preview for Resistors */}
                {selectedComp.type === 'resistor' && !hideFaultDetails && (() => {
                  const bands = getResistorColorBands(selectedComp.props.resistance ?? 1000);
                  return (
                    <div className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
                      <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-bench-muted">
                        4-Band EIA Colour Code
                      </div>
                      <div className="flex items-center justify-center gap-2 rounded-sharp bg-[#d6b98c] py-2">
                        {bands.map((hex, i) => (
                          <div
                            key={i}
                            className="h-5 w-3 rounded-[1px] border border-black/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Editable Properties */}
                {!hideFaultDetails && (
                  <div className="space-y-2.5 rounded-panel border border-bench-border bg-bench-panel p-2.5">
                    {(selectedComp.type === 'resistor' || selectedComp.type === 'variable_resistor') && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Resistance</span>
                          <strong className="text-bench-ink">
                            {formatResistance(selectedComp.props.resistance ?? 1000)}
                          </strong>
                        </div>
                        <input
                          type="range"
                          min={100}
                          max={selectedComp.type === 'variable_resistor' ? 10000 : 100000}
                          step={100}
                          aria-label="Component Resistance"
                          value={selectedComp.props.resistance ?? 1000}
                          onChange={(e) =>
                            updateComponentProps(selectedComp.id, { resistance: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-teal-600"
                        />
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {[220, 470, 1000, 1600, 4700, 10000, 100000].map((val) => (
                            <button
                              key={val}
                              onClick={() => updateComponentProps(selectedComp.id, { resistance: val })}
                              className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-muted hover:border-bench-accent hover:text-bench-ink"
                            >
                              {formatResistance(val)}
                            </button>
                          ))}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-bench-border pt-2 font-mono text-[10px]">
                          <label className="text-bench-muted">
                            Tolerance:
                            <select
                              value={selectedComp.props.tolerance ?? 5}
                              onChange={(e) => updateComponentProps(selectedComp.id, { tolerance: Number(e.target.value) })}
                              className="ml-1 rounded-sharp border border-bench-border bg-bench-surface px-1 text-bench-ink"
                            >
                              <option value={1}>±1%</option>
                              <option value={5}>±5%</option>
                              <option value={10}>±10%</option>
                            </select>
                          </label>
                          <label className="text-bench-muted">
                            Rating:
                            <select
                              value={selectedComp.props.powerRatingW ?? 0.25}
                              onChange={(e) => updateComponentProps(selectedComp.id, { powerRatingW: Number(e.target.value) })}
                              className="ml-1 rounded-sharp border border-bench-border bg-bench-surface px-1 text-bench-ink"
                            >
                              <option value={0.25}>0.25 W</option>
                              <option value={0.5}>0.5 W</option>
                              <option value={1}>1 W</option>
                            </select>
                          </label>
                        </div>
                      </div>
                    )}

                    {selectedComp.type === 'potentiometer' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Wiper Position</span>
                          <strong className="text-bench-ink">
                            {Math.round((selectedComp.props.wiper ?? 0.5) * 100)}% of {formatResistance(selectedComp.props.resistance ?? 10000)}
                          </strong>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={0.95}
                          step={0.05}
                          aria-label="Potentiometer Wiper"
                          value={selectedComp.props.wiper ?? 0.5}
                          onChange={(e) =>
                            updateComponentProps(selectedComp.id, { wiper: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-teal-600"
                        />
                      </div>
                    )}

                    {(selectedComp.type === 'capacitor_ceramic' || selectedComp.type === 'capacitor_electrolytic') && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Capacitance</span>
                          <strong className="text-bench-ink">
                            {formatCapacitance(selectedComp.props.capacitance ?? 1e-6)}
                          </strong>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {[1e-9, 1e-8, 1e-7, 10e-6, 100e-6, 470e-6].map((val) => (
                            <button
                              key={val}
                              onClick={() => updateComponentProps(selectedComp.id, { capacitance: val })}
                              className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-muted hover:border-bench-accent hover:text-bench-ink"
                            >
                              {formatCapacitance(val)}
                            </button>
                          ))}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-bench-border pt-2 font-mono text-[10px]">
                          <label className="text-bench-muted">
                            Rating:
                            <select
                              value={selectedComp.props.voltageRating ?? 25}
                              onChange={(e) => updateComponentProps(selectedComp.id, { voltageRating: Number(e.target.value) })}
                              className="ml-1 rounded-sharp border border-bench-border bg-bench-surface px-1 text-bench-ink"
                            >
                              <option value={16}>16 V</option>
                              <option value={25}>25 V</option>
                              <option value={50}>50 V</option>
                            </select>
                          </label>
                          <label className="text-bench-muted">
                            ESR (Ω):
                            <input
                              type="number"
                              min={0}
                              max={20}
                              step={0.1}
                              value={selectedComp.props.esr ?? 0}
                              onChange={(e) => updateComponentProps(selectedComp.id, { esr: Number(e.target.value) })}
                              className="ml-1 w-12 rounded-sharp border border-bench-border bg-bench-surface px-1 text-bench-ink"
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    {selectedComp.type === 'inductor' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Inductance</span>
                          <strong className="text-bench-ink">
                            {formatInductance(selectedComp.props.inductance ?? 10e-3)}
                          </strong>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {[100e-6, 1e-3, 4.7e-3, 10e-3, 22e-3].map((val) => (
                            <button
                              key={val}
                              onClick={() => updateComponentProps(selectedComp.id, { inductance: val })}
                              className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-muted hover:border-bench-accent hover:text-bench-ink"
                            >
                              {formatInductance(val)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedComp.type === 'diode_zener' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Zener Vz</span>
                          <strong className="text-bench-ink">{(selectedComp.props.vz ?? 4.7).toFixed(1)} V</strong>
                        </div>
                        <div className="mt-1 flex gap-1">
                          {[3.3, 4.7, 5.6, 9.1, 12.0].map((v) => (
                            <button
                              key={v}
                              onClick={() => updateComponentProps(selectedComp.id, { vz: v })}
                              className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-0.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent"
                            >
                              {v}V
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedComp.type === 'led' && (
                      <div>
                        <div className="mb-1 font-mono text-[11px] text-bench-muted">LED Colour</div>
                        <div className="grid grid-cols-5 gap-1">
                          {(['red', 'green', 'yellow', 'blue', 'white'] as const).map((col) => (
                            <button
                              key={col}
                              onClick={() => updateComponentProps(selectedComp.id, { ledColor: col })}
                              className={`rounded-sharp border py-0.5 font-mono text-[10px] capitalize ${
                                (selectedComp.props.ledColor ?? 'red') === col
                                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                                  : 'border-bench-border bg-bench-surface text-bench-muted'
                              }`}
                            >
                              {col}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {(selectedComp.type === 'bjt_npn' || selectedComp.type === 'bjt_pnp') && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Forward Gain β (hfe)</span>
                          <strong className="text-bench-ink">{selectedComp.props.beta ?? 110}</strong>
                        </div>
                        <input
                          type="range"
                          min={40}
                          max={300}
                          step={5}
                          aria-label="BJT Current Gain Beta"
                          value={selectedComp.props.beta ?? 110}
                          onChange={(e) =>
                            updateComponentProps(selectedComp.id, { beta: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-teal-600"
                        />
                      </div>
                    )}

                    {selectedComp.type === 'ldr' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Illumination</span>
                          <strong className="text-bench-amber">
                            {selectedComp.props.illumination ?? 50}% ({formatResistance(getLdrResistance(selectedComp.props.illumination ?? 50))})
                          </strong>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          aria-label="LDR Illumination Percentage"
                          value={selectedComp.props.illumination ?? 50}
                          onChange={(e) =>
                            updateComponentProps(selectedComp.id, { illumination: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-amber-500"
                        />
                      </div>
                    )}

                    {(selectedComp.type === 'lm35' || selectedComp.type === 'thermistor_ntc') && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Temperature</span>
                          <strong className="text-bench-amber">{selectedComp.props.temperature ?? 28} °C</strong>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={75}
                          step={1}
                          aria-label="Sensor Temperature Celsius"
                          value={selectedComp.props.temperature ?? 28}
                          onChange={(e) =>
                            updateComponentProps(selectedComp.id, { temperature: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-amber-500"
                        />
                      </div>
                    )}

                    {(selectedComp.type === 'switch_spst' || selectedComp.type === 'push_button') && (
                      <button
                        onClick={() =>
                          updateComponentProps(selectedComp.id, { closed: !selectedComp.props.closed })
                        }
                        className={`w-full rounded-sharp py-1.5 font-mono text-xs font-semibold text-white ${
                          selectedComp.props.closed ? 'bg-emerald-600' : 'bg-red-600'
                        }`}
                      >
                        State: {selectedComp.props.closed ? 'CLOSED (ON)' : 'OPEN (OFF)'} — Click to Toggle
                      </button>
                    )}

                    {selectedComp.type === 'switch_spdt' && (
                      <button
                        onClick={() =>
                          updateComponentProps(selectedComp.id, {
                            spdtThrow: selectedComp.props.spdtThrow === 'B' ? 'A' : 'B',
                          })
                        }
                        className="w-full rounded-sharp bg-bench-accent py-1.5 font-mono text-xs font-semibold text-white"
                      >
                        SPDT Throw: {selectedComp.props.spdtThrow ?? 'A'} — Click to Switch
                      </button>
                    )}

                    {selectedComp.type === 'diode_si' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Target Forward Vf</span>
                          <strong className="text-bench-ink">{(selectedComp.props.vf ?? 0.7).toFixed(2)} V</strong>
                        </div>
                        <input
                          type="range"
                          min={0.3}
                          max={1.1}
                          step={0.05}
                          aria-label="Diode Forward Voltage Vf"
                          value={selectedComp.props.vf ?? 0.7}
                          onChange={(e) => updateComponentProps(selectedComp.id, { vf: Number(e.target.value) })}
                          className="mt-1 w-full accent-teal-600"
                        />
                      </div>
                    )}

                    {selectedComp.type === 'mosfet_n' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Gate Threshold Vth</span>
                          <strong className="text-bench-ink">{(selectedComp.props.vth ?? 2.0).toFixed(1)} V</strong>
                        </div>
                        <input
                          type="range"
                          min={1.0}
                          max={4.0}
                          step={0.1}
                          aria-label="MOSFET Threshold Voltage Vth"
                          value={selectedComp.props.vth ?? 2.0}
                          onChange={(e) => updateComponentProps(selectedComp.id, { vth: Number(e.target.value) })}
                          className="mt-1 w-full accent-teal-600"
                        />
                      </div>
                    )}

                    {(selectedComp.type === 'opamp_741' || selectedComp.type === 'opamp_358') && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Open-Loop Gain A_OL</span>
                          <strong className="text-bench-ink">{(selectedComp.props.gain ?? 50000).toLocaleString()}</strong>
                        </div>
                        <input
                          type="range"
                          min={1000}
                          max={100000}
                          step={1000}
                          aria-label="Op-Amp Open Loop Gain"
                          value={selectedComp.props.gain ?? 50000}
                          onChange={(e) => updateComponentProps(selectedComp.id, { gain: Number(e.target.value) })}
                          className="mt-1 w-full accent-teal-600"
                        />
                      </div>
                    )}

                    {selectedComp.type === 'dc_supply_tap' && (
                      <div className="space-y-1">
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Bench Channel ({selectedComp.props.channel ?? 'A'})</span>
                          <strong className="text-bench-ink">
                            {(selectedComp.props.channel ?? 'A') === 'A'
                              ? `${psu.chAVoltage.toFixed(1)} V`
                              : (selectedComp.props.channel ?? 'A') === 'B'
                                ? `${psu.chBVoltage.toFixed(1)} V`
                                : selectedComp.props.channel}
                          </strong>
                        </div>
                        {(selectedComp.props.channel === 'A' || !selectedComp.props.channel) && (
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={0.5}
                            value={psu.chAVoltage}
                            onChange={(e) => updatePsu({ chAVoltage: Number(e.target.value) })}
                            className="w-full accent-teal-600"
                          />
                        )}
                      </div>
                    )}

                    {selectedComp.type === 'battery' && (
                      <div>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-bench-muted">Battery Voltage</span>
                          <strong className="text-bench-ink">{selectedComp.props.voltage ?? 9} V</strong>
                        </div>
                        <input
                          type="range"
                          min={1.5}
                          max={24}
                          step={0.5}
                          aria-label="Battery Voltage"
                          value={selectedComp.props.voltage ?? 9}
                          onChange={(e) =>
                            updateComponentProps(selectedComp.id, { voltage: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-teal-600"
                        />
                      </div>
                    )}

                    {/* Fault injection for manual testing */}
                    {(selectedComp.type === 'resistor' ||
                      selectedComp.type === 'diode_si' ||
                      selectedComp.type === 'diode_zener' ||
                      selectedComp.type === 'bjt_npn') && (
                      <div className="border-t border-bench-border pt-2">
                        <div className="mb-1 text-[10px] text-bench-muted">Component Condition (Testing)</div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['normal', 'open', 'short'] as const).map((fm) => (
                            <button
                              key={fm}
                              onClick={() => updateComponentProps(selectedComp.id, { faultMode: fm })}
                              className={`rounded-sharp border py-0.5 font-mono text-[10px] capitalize ${
                                (selectedComp.props.faultMode ?? 'normal') === fm
                                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                                  : 'border-bench-border bg-bench-surface text-bench-muted'
                              }`}
                            >
                              {fm}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Unified Terminal Pin Breakdown & Live Simulation Telemetry */}
                {selectedDef && (
                  <div className="rounded-panel border border-bench-border bg-bench-panel p-2.5 text-[11px] tabular-nums">
                    <div className="mb-1.5 flex items-center justify-between font-sans text-[11px] font-semibold text-bench-ink">
                      <span>Terminal Pins & Live Voltages</span>
                      {selectedSim && (
                        <span className="font-mono text-[10px] text-bench-accent">
                          {formatCurrent(selectedSim.current)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {(() => {
                        const pinHoles = getComponentPinHoles(selectedComp, selectedDef);
                        return selectedDef.pins.map((p) => {
                          const hole = pinHoles[p.id];
                          if (!hole) return null;
                          const info = buildTerminalInspection({
                            holeId: hole,
                            compPin: { comp: selectedComp, pinId: p.id },
                            components,
                            wires,
                            sim: simulation,
                            psu,
                            fg,
                            splitRails,
                          });
                          const meta = getComponentPinTerminalMeta(
                            selectedComp,
                            p.id,
                            components,
                            wires,
                            psu,
                            fg
                          );
                          return (
                            <div
                              key={p.id}
                              className="rounded-sharp border border-bench-border bg-bench-surface p-1.5"
                            >
                              <div className="flex items-center justify-between gap-1.5 font-mono text-[10px]">
                                <span className="font-semibold text-bench-ink">
                                  Pin {meta.pinNumber} · {meta.terminalName}
                                </span>
                                <span className="font-bold text-bench-accent">
                                  {formatVoltage(info.simulatedVoltage ?? 0)}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[9.5px]">
                                <span
                                  className={`rounded-sharp px-1 py-0.2 font-mono font-semibold ${
                                    meta.polarity === 'positive'
                                      ? 'bg-red-500/12 text-red-700 dark:text-red-300'
                                      : meta.polarity === 'negative'
                                        ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                                        : meta.polarity === 'ground'
                                          ? 'bg-slate-900 text-white'
                                          : 'bg-bench-elevated text-bench-muted'
                                  }`}
                                >
                                  {meta.polarityText}
                                </span>
                                <span className="font-mono text-bench-muted">
                                  {formatHoleLabel(hole)} •{' '}
                                  {info.netNode === 0 ? 'GND' : info.isFloating ? 'Floating' : `N${info.netNode}`}
                                </span>
                              </div>
                              <p className="mt-1 text-[10px] leading-snug text-bench-muted">
                                {meta.functionDescription}
                              </p>
                              {info.canRouteToLowerGnd && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    routeHoleToLowerGroundRail(hole, `${selectedComp.label} GND`)
                                  }
                                  className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-sharp bg-slate-900 px-2 py-1 text-[10px] font-medium text-white hover:bg-slate-800"
                                >
                                  <ArrowDownToLine className="h-3 w-3" />
                                  Route Down to Lower GND Rail
                                </button>
                              )}
                            </div>
                          );
                        });
                      })()}
                      {selectedSim && (
                        <div className="mt-1 flex justify-between border-t border-bench-border pt-1 font-mono text-[10px] text-bench-muted">
                          <span>Power: {(selectedSim.power * 1000).toFixed(2)} mW</span>
                          {selectedSim.region && <span className="text-bench-amber">{selectedSim.region}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Educational Component Info Card */}
                <div className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
                  <div className="mb-1 flex items-center justify-between font-semibold text-bench-ink">
                    <span className="flex items-center gap-1">
                      <Info className="h-3.5 w-3.5 text-bench-accent" />
                      Component Function
                    </span>
                    <button
                      onClick={() => copySelectedComponent()}
                      className="font-mono text-[10px] text-bench-accent hover:underline"
                    >
                      Copy (Ctrl+C)
                    </button>
                  </div>
                  <p className="leading-relaxed text-bench-muted">{selectedDef.functionInfo}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* LIVE ELECTRICAL PROBLEM CHECKER + CIRCUIT COPILOT */}
        {rightTab === 'diagnostics' && (
          <div className="space-y-4 p-3 text-xs">
            {/* 1. Live Diagnostics Panel */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-bench-ink">
                  <ShieldAlert className="h-3.5 w-3.5 text-bench-accent" />
                  Live Problem Checker
                </span>
                <span className="font-mono text-[10px] text-bench-muted">
                  {diagnostics.length} check(s)
                </span>
              </div>

              <div className="space-y-2">
                {diagnostics.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => {
                      if (d.componentId) {
                        selectComponent(d.componentId);
                        triggerCameraCommand('focus');
                      }
                      if (d.holeIds) {
                        setCopilotHighlights(d.componentId ? [d.componentId] : [], d.holeIds);
                      }
                    }}
                    className={`cursor-pointer rounded-panel border p-2.5 transition-colors ${
                      d.severity === 'error'
                        ? 'border-red-500/40 bg-red-500/10'
                        : d.severity === 'warning'
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : d.severity === 'success'
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-bench-border bg-bench-panel'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-bench-ink">{d.title}</span>
                      <span className="rounded-sharp bg-bench-surface px-1.5 py-0.5 font-mono text-[9px] uppercase text-bench-muted">
                        {d.category}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-bench-ink">{d.whyMatters}</p>
                    {d.evidence && (
                      <div className="mt-1 font-mono text-[10px] text-bench-muted">
                        Evidence: {d.evidence}
                      </div>
                    )}
                    <div className="mt-1 text-[10.5px] text-bench-accent">
                      <strong>Fix:</strong> {d.suggestion}
                    </div>

                    {d.fix && (
                      <div className="mt-2 border-t border-bench-border/60 pt-1.5" onClick={(e) => e.stopPropagation()}>
                        {confirmFixId === d.id ? (
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] text-bench-ink">{d.fix.description}</span>
                            <div className="flex shrink-0 gap-1">
                              <button
                                onClick={() => {
                                  applyDiagnosticFix(d.fix!);
                                  setConfirmFixId(null);
                                }}
                                className="rounded-sharp bg-bench-accent px-2 py-0.5 text-[10px] font-semibold text-white"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setConfirmFixId(null)}
                                className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 text-[10px] text-bench-muted"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmFixId(d.id)}
                            className="flex items-center gap-1 rounded-sharp border border-bench-accent/50 bg-bench-surface px-2 py-0.5 text-[10.5px] font-medium text-bench-accent hover:bg-bench-accent hover:text-white"
                          >
                            <Sparkles className="h-3 w-3" /> {d.fix.label}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Deterministic Circuit Copilot */}
            <section className="space-y-2 border-t border-bench-border pt-3">
              <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
                <Bot className="h-3.5 w-3.5 text-bench-accent" />
                Circuit Copilot (Solver-Driven Q&A)
              </div>

              <div className="flex flex-wrap gap-1">
                {COPILOT_SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      const res = askCircuitCopilot({
                        question: q,
                        components,
                        wires,
                        psu,
                        sim: simulation,
                        diagnostics,
                        selectedComponentId,
                      });
                      setCopilotAnswer(res);
                      setCopilotHighlights(res.highlightComponentIds, res.highlightHoles);
                    }}
                    className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-left text-[10px] text-bench-ink hover:border-bench-accent"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!copilotInput.trim()) return;
                  const res = askCircuitCopilot({
                    question: copilotInput.trim(),
                    components,
                    wires,
                    psu,
                    sim: simulation,
                    diagnostics,
                    selectedComponentId,
                  });
                  setCopilotAnswer(res);
                  setCopilotHighlights(res.highlightComponentIds, res.highlightHoles);
                  setCopilotInput('');
                }}
                className="flex gap-1"
              >
                <input
                  type="text"
                  value={copilotInput}
                  onChange={(e) => setCopilotInput(e.target.value)}
                  placeholder="Ask Copilot (e.g. why is LED off?)..."
                  className="min-w-0 flex-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs text-bench-ink"
                />
                <button
                  type="submit"
                  aria-label="Ask Circuit Copilot"
                  className="rounded-sharp bg-bench-accent px-2.5 py-1 text-white hover:bg-bench-accent-hover"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>

              {copilotAnswer && (
                <div className="space-y-2 rounded-panel border border-bench-accent/40 bg-bench-accent-soft p-2.5">
                  <div className="font-semibold text-bench-ink">{copilotAnswer.headline}</div>
                  <ul className="space-y-1 text-[11px] text-bench-ink">
                    {copilotAnswer.reasoning.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  {copilotAnswer.equations.length > 0 && (
                    <div className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1.5 font-mono text-[10px] text-bench-accent">
                      {copilotAnswer.equations.join('  |  ')}
                    </div>
                  )}
                  <div className="text-[10.5px] text-bench-muted">
                    <strong className="text-bench-ink">Expected:</strong> {copilotAnswer.expectedBehavior}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* LAB GUIDE, GUIDED STEPS, VERIFICATION & LEARN MODE */}
        {rightTab === 'manual' && (
          <div className="space-y-3 p-3 text-xs">
            {/* Active Practical Exam Card */}
            {activeExam && !activeExam.result && (
              <div className="rounded-panel border border-bench-accent bg-bench-accent-soft p-3">
                <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase text-bench-accent">
                  <span className="flex items-center gap-1">
                    <ClipboardCheck className="h-3.5 w-3.5" /> Practical Exam ({activeExam.spec.difficulty})
                  </span>
                  <button onClick={exitPracticalExam} className="text-bench-danger hover:underline">
                    Exit
                  </button>
                </div>
                <div className="mt-1 text-sm font-semibold text-bench-ink">{activeExam.spec.title}</div>
                <p className="mt-1 leading-relaxed text-bench-ink">{activeExam.spec.prompt}</p>
                <div className="mt-2 space-y-1.5 border-t border-bench-border pt-2">
                  <label className="block text-[11px] font-medium text-bench-ink">
                    {activeExam.spec.requiredMetricLabel} ({activeExam.spec.requiredMetricUnit || 'value'}):
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={examInput}
                    onChange={(e) => setExamInput(e.target.value)}
                    placeholder="Enter measured reading..."
                    className="w-full rounded-sharp border border-bench-border bg-bench-surface px-2 py-1.5 font-mono text-xs text-bench-ink"
                  />
                  <button
                    onClick={() => submitPracticalExam(Number(examInput))}
                    disabled={examInput.trim() === '' || !Number.isFinite(Number(examInput))}
                    className="w-full rounded-sharp bg-bench-accent py-1.5 font-semibold text-white hover:bg-bench-accent-hover disabled:opacity-45"
                  >
                    Submit Practical Exam
                  </button>
                </div>
              </div>
            )}

            {/* Active Fault Troubleshooting Card */}
            {activeFaultSession && (
              <div className="rounded-panel border border-amber-500/60 bg-amber-500/10 p-3">
                <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase text-bench-amber">
                  <span className="flex items-center gap-1">
                    <Bug className="h-3.5 w-3.5" /> Fault Troubleshooting Active
                  </span>
                  <span>Meas: {activeFaultSession.measurementsUsed}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-bench-ink">
                  {activeFaultSession.scenario.title}
                </div>
                <p className="mt-1 leading-relaxed text-bench-muted">
                  {activeFaultSession.scenario.symptomBrief}
                </p>
                <button
                  onClick={() => setWorkspaceView('faultlab')}
                  className="mt-2 w-full rounded-sharp bg-amber-600 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  Open Fault Diagnosis Form
                </button>
              </div>
            )}

            {/* Active Challenge Card */}
            {activeChallenge && (
              <div className="rounded-panel border border-bench-amber/60 bg-amber-500/10 p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-bench-amber">
                  Active Challenge • {activeChallenge.points} pts
                </div>
                <div className="mt-0.5 text-sm font-semibold text-bench-ink">
                  {activeChallenge.title}
                </div>
                <p className="mt-1 leading-relaxed text-bench-muted">{activeChallenge.description}</p>
                <p className="mt-1.5 font-medium text-bench-ink">Goal: {activeChallenge.objective}</p>
                <p className="mt-1 text-[11px] text-bench-muted">Hint: {activeChallenge.hint}</p>
                <button
                  onClick={evaluateActiveChallenge}
                  className="mt-2.5 w-full rounded-sharp bg-amber-600 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  Submit & Evaluate Circuit
                </button>
                {challengeResult && (
                  <div
                    className={`mt-2 rounded-sharp p-2 text-[11px] ${
                      challengeResult.passed
                        ? 'bg-emerald-500/15 text-bench-success'
                        : 'bg-red-500/15 text-bench-danger'
                    }`}
                  >
                    <strong>{challengeResult.passed ? 'PASSED' : 'NOT YET'}:</strong>{' '}
                    {challengeResult.feedback}
                  </div>
                )}
              </div>
            )}

            {/* Smart Circuit Verification Report */}
            {verification && (
              <div
                className={`rounded-panel border p-2.5 ${
                  verification.passed
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-red-500/40 bg-red-500/10'
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1.5 text-bench-ink">
                    {verification.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-bench-success" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-bench-danger" />
                    )}
                    Circuit Check ({verification.score}/100)
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-bench-ink">{verification.summary}</p>
                {verification.issues.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {verification.issues.map((iss) => (
                      <li
                        key={iss.id}
                        className="rounded-sharp border border-bench-border bg-bench-surface p-1.5 text-[11px]"
                      >
                        <div className="font-semibold text-bench-ink">{iss.title}</div>
                        <div className="text-bench-muted">{iss.message}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Check My Wiring Netlist Diff Report */}
            {wiringDiff && (
              <div
                className={`rounded-panel border p-2.5 ${
                  wiringDiff.passed
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                }`}
              >
                <div className="flex items-center justify-between font-semibold text-bench-ink">
                  <span className="flex items-center gap-1.5">
                    <ClipboardCheck className="h-4 w-4 text-bench-accent" />
                    Wiring Check ({wiringDiff.matchedCount}/{wiringDiff.totalRequired})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px]">
                      {wiringDiff.passed ? 'MATCHED' : 'DIFF FOUND'}
                    </span>
                    <button
                      onClick={clearWiringDiff}
                      className="text-[10px] text-bench-muted hover:text-bench-ink"
                      title="Dismiss diff"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-bench-ink">{wiringDiff.summary}</p>

                {wiringDiff.missingComponents.length > 0 && (
                  <div className="mt-2">
                    <div className="font-mono text-[10px] font-semibold uppercase text-red-400">
                      Missing Components ({wiringDiff.missingComponents.length})
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] text-bench-muted">
                      {wiringDiff.missingComponents.map((mc, i) => (
                        <li key={i} className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1">
                          Place <strong className="text-bench-ink">{mc.label}</strong> ({mc.value})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {wiringDiff.missingConnections.length > 0 && (
                  <div className="mt-2">
                    <div className="font-mono text-[10px] font-semibold uppercase text-amber-400">
                      Missing Connections ({wiringDiff.missingConnections.length})
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] text-bench-muted">
                      {wiringDiff.missingConnections.map((mc, i) => (
                        <li key={i} className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1">
                          <span className="font-semibold text-bench-ink">[{mc.colorName}]</span> {mc.description}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {wiringDiff.extraConnections.length > 0 && (
                  <div className="mt-2">
                    <div className="font-mono text-[10px] font-semibold uppercase text-red-400">
                      Extra / Wrong Connections ({wiringDiff.extraConnections.length})
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] text-bench-muted">
                      {wiringDiff.extraConnections.map((ec) => (
                        <li key={ec.wireId} className="rounded-sharp border border-red-500/30 bg-bench-surface px-2 py-1">
                          Remove or reroute: {ec.description}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {exp && (
              <>
                <div className="border-b border-bench-border pb-2">
                  <div className="font-mono text-[10px] text-bench-accent">
                    CBIT R-26 • EXP {exp.number} ({exp.sourcePages})
                  </div>
                  <h3 className="mt-0.5 text-sm font-semibold text-bench-ink">{exp.title}</h3>
                </div>

                {/* Replicate Mode, Free Build, Check My Wiring & Exam Sheet Action Strip */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={startReplicateMode}
                    className={`flex-1 rounded-sharp border px-2 py-1.5 text-[11px] font-semibold ${
                      workMode === 'replicate'
                        ? 'border-bench-accent bg-bench-accent text-white'
                        : 'border-bench-accent/50 bg-bench-accent-soft text-bench-accent hover:bg-bench-accent hover:text-white'
                    }`}
                  >
                    Replicate Mode
                  </button>
                  <button
                    onClick={() => setWorkMode('independent')}
                    className={`rounded-sharp border px-2 py-1.5 text-[11px] font-medium ${
                      workMode === 'independent'
                        ? 'border-bench-ink bg-bench-elevated text-bench-ink'
                        : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
                    }`}
                  >
                    Free Build
                  </button>
                  <button
                    onClick={runCheckMyWiring}
                    className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] font-medium text-bench-ink hover:border-bench-accent"
                    title="Compare your wiring against the reference netlist"
                  >
                    Check my wiring
                  </button>
                  <button
                    onClick={exportExamSheet}
                    className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] font-medium text-bench-ink hover:border-bench-accent"
                    title="Export printable Exam Sheet (HTML / Print to PDF)"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-bench-accent" />
                    Exam Sheet
                  </button>
                </div>

                {/* Replicate Mode Step-by-Step Connection Guide (hidden in Free Build) */}
                {workMode === 'replicate' && connectionGuide.length > 0 && (() => {
                  const activeStep = connectionGuide[Math.min(replicateStepIndex, connectionGuide.length - 1)];
                  const completedCount = connectionGuide.filter(
                    (st) => replicateSkippedSteps.includes(st.id) || evaluateReplicateStep(st, components, wires).done
                  ).length;

                  return (
                    <div className="space-y-2 rounded-panel border border-bench-accent/50 bg-bench-accent-soft p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold uppercase text-bench-accent">
                          Replicate Mode • {completedCount}/{connectionGuide.length} Done
                        </span>
                        <span className="font-mono text-[10px] text-bench-muted">
                          Step {Math.min(replicateStepIndex + 1, connectionGuide.length)}
                        </span>
                      </div>

                      {replicateWrongHint && (
                        <div className="rounded-sharp border border-red-500/40 bg-red-500/15 p-2 text-[11px] text-red-400">
                          <strong>Wrong connection:</strong> {replicateWrongHint}
                        </div>
                      )}

                      {activeStep && (
                        <div className="rounded-sharp border border-bench-border bg-bench-surface p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-bench-ink">
                              {activeStep.index}. {activeStep.title}
                            </span>
                            {activeStep.wireColor && (
                              <span
                                className="h-3 w-3 shrink-0 rounded-full border border-black/30"
                                style={{ backgroundColor: activeStep.wireColor }}
                                title={activeStep.wireColorName}
                              />
                            )}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-bench-ink">
                            {activeStep.instruction}
                          </p>
                          <p className="mt-1 text-[10px] italic text-bench-muted">
                            Why: {activeStep.reason}
                          </p>

                          <div className="mt-2 flex items-center justify-between border-t border-bench-border pt-2">
                            <button
                              onClick={() => setReplicateStepIndex(Math.max(0, replicateStepIndex - 1))}
                              disabled={replicateStepIndex === 0}
                              className="rounded-sharp border border-bench-border px-2 py-0.5 text-[10px] text-bench-muted disabled:opacity-40"
                            >
                              Prev
                            </button>
                            {confirmSkipStepId === activeStep.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => {
                                    skipReplicateStep(activeStep.id);
                                    setConfirmSkipStepId(null);
                                  }}
                                  className="rounded-sharp bg-bench-amber px-2 py-0.5 text-[10px] font-semibold text-white"
                                >
                                  I know what I&apos;m doing
                                </button>
                                <button
                                  onClick={() => setConfirmSkipStepId(null)}
                                  className="rounded-sharp border border-bench-border px-1.5 py-0.5 text-[10px] text-bench-muted"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmSkipStepId(activeStep.id)}
                                className="flex items-center gap-1 rounded-sharp border border-bench-border px-2 py-0.5 text-[10px] text-bench-muted hover:text-bench-ink"
                              >
                                <SkipForward className="h-3 w-3" />
                                Skip step
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                        {connectionGuide.map((st, idx) => {
                          const done = evaluateReplicateStep(st, components, wires).done;
                          const skipped = replicateSkippedSteps.includes(st.id);
                          const isCurrent = idx === replicateStepIndex;
                          return (
                            <button
                              key={st.id}
                              onClick={() => setReplicateStepIndex(idx)}
                              className={`flex w-full items-center gap-1.5 rounded-sharp border px-2 py-1 text-left text-[10.5px] ${
                                isCurrent
                                  ? 'border-bench-accent bg-bench-surface font-semibold text-bench-ink'
                                  : 'border-transparent bg-bench-surface/60 text-bench-muted hover:text-bench-ink'
                              }`}
                            >
                              <span className={done ? 'text-emerald-400' : skipped ? 'text-amber-400' : 'text-bench-muted'}>
                                {done ? '✓' : skipped ? '↷' : `${st.index}.`}
                              </span>
                              <span className="truncate">{st.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Guided Mode Step-by-Step Helper */}
                {workMode === 'guided' && exp.guidedSteps.length > 0 && (
                  <div className="rounded-panel border border-bench-accent/40 bg-bench-accent-soft p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold uppercase text-bench-accent">
                        Guided Step {guidedStepIndex + 1} / {exp.guidedSteps.length}
                      </span>
                      <div className="flex gap-1">
                        <button
                          disabled={guidedStepIndex === 0}
                          onClick={() => setGuidedStepIndex(Math.max(0, guidedStepIndex - 1))}
                          className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 text-[10px] disabled:opacity-40"
                        >
                          Prev
                        </button>
                        <button
                          disabled={guidedStepIndex >= exp.guidedSteps.length - 1}
                          onClick={() =>
                            setGuidedStepIndex(Math.min(exp.guidedSteps.length - 1, guidedStepIndex + 1))
                          }
                          className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 text-[10px] disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                    <div className="mt-1 font-semibold text-bench-ink">
                      {exp.guidedSteps[guidedStepIndex]?.title}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-bench-ink">
                      {exp.guidedSteps[guidedStepIndex]?.instruction}
                    </p>
                    <p className="mt-1 text-[10px] italic text-bench-muted">
                      Why: {exp.guidedSteps[guidedStepIndex]?.purpose}
                    </p>
                  </div>
                )}

                <div>
                  <h4 className="font-semibold text-bench-ink">Aim (CBIT Source)</h4>
                  <p className="mt-1 leading-relaxed text-bench-muted">{exp.aim}</p>
                </div>

                <div>
                  <h4 className="font-semibold text-bench-ink">Apparatus Required</h4>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-bench-muted">
                    {exp.apparatus.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold text-bench-ink">Procedure</h4>
                  <ol className="mt-1 list-decimal space-y-1 pl-4 text-bench-muted">
                    {exp.procedure.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h4 className="font-semibold text-bench-ink">Formulae</h4>
                  <div className="mt-1 space-y-1">
                    {exp.formulas.map((f) => (
                      <div
                        key={f.label}
                        className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5"
                      >
                        <div className="text-[10px] text-bench-muted">{f.label}</div>
                        <div className="font-mono text-[11px] font-medium text-bench-ink">
                          {f.expression}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-bench-ink">Precautions</h4>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-bench-muted">
                    {exp.precautions.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>

                {exp.errataNote && (
                  <div className="rounded-panel border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-bench-amber">
                    <strong>Curriculum Audit Note:</strong> {exp.errataNote}
                  </div>
                )}

                <div className="border-t border-bench-border pt-2.5">
                  <button
                    onClick={() => setLearnModeOpen(!learnModeOpen)}
                    className="flex w-full items-center justify-between rounded-panel border border-bench-border bg-bench-panel px-2.5 py-2 font-semibold text-bench-ink hover:border-bench-accent"
                  >
                    <span className="flex items-center gap-1.5">
                      <GraduationCap className="h-4 w-4 text-bench-accent" />
                      Learn Mode (Deep Explanations)
                    </span>
                    <span className="font-mono text-[10px] text-bench-accent">
                      {learnModeOpen ? 'HIDE' : 'SHOW'}
                    </span>
                  </button>
                  {learnModeOpen && (
                    <div className="mt-2 space-y-2 rounded-panel border border-bench-border bg-bench-panel p-2.5 text-[11px] leading-relaxed text-bench-muted">
                      <p>
                        <strong className="text-bench-ink">Why these connections:</strong>{' '}
                        {exp.learnNotes.whyConnections}
                      </p>
                      <p>
                        <strong className="text-bench-ink">Instrument placement:</strong>{' '}
                        {exp.learnNotes.instrumentPlacement}
                      </p>
                      <p>
                        <strong className="text-bench-ink">Changing component values:</strong>{' '}
                        {exp.learnNotes.parameterSensitivity}
                      </p>
                      <p>
                        <strong className="text-bench-ink">If polarity is reversed:</strong>{' '}
                        {exp.learnNotes.polarityReversal}
                      </p>
                      <p>
                        <strong className="text-bench-ink">Why the graph has this shape:</strong>{' '}
                        {exp.learnNotes.graphShapeReason}
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
