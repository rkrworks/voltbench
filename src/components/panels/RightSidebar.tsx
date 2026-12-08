import React from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  Gauge,
  GraduationCap,
  Info,
  RotateCw,
  Sliders,
  Trash2,
} from 'lucide-react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import {
  formatCapacitance,
  formatCurrent,
  formatInductance,
  formatResistance,
  formatVoltage,
  getResistorColorBands,
} from '../../engine/colorCode';
import { getLdrResistance } from '../../engine/solver';
import { CHALLENGES } from '../../engine/verifier';
import { useLabStore } from '../../store/labStore';
import { InstrumentsPanel } from '../instruments/InstrumentsPanel';

export const RightSidebar: React.FC = () => {
  const {
    rightTab,
    setRightTab,
    components,
    selectedComponentId,
    updateComponentProps,
    rotateComponent,
    removeComponent,
    simulation,
    activeExperimentId,
    verification,
    learnModeOpen,
    setLearnModeOpen,
    activeChallengeId,
    challengeResult,
    evaluateActiveChallenge,
    workMode,
    guidedStepIndex,
    setGuidedStepIndex,
  } = useLabStore();

  const selectedComp = components.find((c) => c.id === selectedComponentId) ?? null;
  const selectedDef = selectedComp ? COMPONENT_LIBRARY[selectedComp.type] : null;
  const selectedSim = selectedComp ? simulation.components[selectedComp.id] : null;
  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
  const activeChallenge = CHALLENGES.find((c) => c.id === activeChallengeId);

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-bench-border bg-bench-surface">
      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-bench-border text-[11px] font-medium">
        <button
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
          onClick={() => setRightTab('inspector')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            rightTab === 'inspector'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Inspector
        </button>
        <button
          onClick={() => setRightTab('manual')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            rightTab === 'manual'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <BookMarked className="h-3.5 w-3.5" />
          Lab Guide
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {rightTab === 'instruments' && <InstrumentsPanel />}

        {/* COMPONENT INSPECTOR */}
        {rightTab === 'inspector' && (
          <div className="p-3 text-xs">
            {!selectedComp || !selectedDef ? (
              <div className="rounded-panel border border-dashed border-bench-border p-6 text-center text-bench-muted">
                Click any component on the breadboard to inspect its pin voltages, adjust values, or test fault conditions.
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
                    {!selectedDef.isDip && (
                      <button
                        onClick={() => rotateComponent(selectedComp.id)}
                        className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:text-bench-ink"
                        title="Rotate 90°"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => removeComponent(selectedComp.id)}
                      className="rounded-sharp border border-bench-danger/40 p-1.5 text-bench-danger hover:bg-bench-danger/10"
                      title="Delete component"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live EIA Colour Bands Preview for Resistors */}
                {selectedComp.type === 'resistor' && (() => {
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
                        value={selectedComp.props.resistance ?? 1000}
                        onChange={(e) =>
                          updateComponentProps(selectedComp.id, { resistance: Number(e.target.value) })
                        }
                        className="mt-1 w-full accent-teal-500"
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
                        value={selectedComp.props.voltage ?? 9}
                        onChange={(e) =>
                          updateComponentProps(selectedComp.id, { voltage: Number(e.target.value) })
                        }
                        className="mt-1 w-full accent-teal-500"
                      />
                    </div>
                  )}

                  {/* Fault injection for troubleshooting practice */}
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

                {/* Live Simulated Pin Voltages & Branch Current */}
                {selectedSim && (
                  <div className="rounded-panel border border-bench-border bg-bench-panel p-2.5 font-mono text-[11px] tabular-nums">
                    <div className="mb-1.5 font-sans text-[11px] font-semibold text-bench-ink">
                      Live Simulation Telemetry
                    </div>
                    <div className="space-y-1">
                      {Object.entries(selectedSim.pinVoltages).map(([pid, v]) => (
                        <div key={pid} className="flex justify-between">
                          <span className="text-bench-muted">Pin {pid.toUpperCase()}</span>
                          <span className="text-bench-ink">{formatVoltage(v)}</span>
                        </div>
                      ))}
                      <div className="mt-1 flex justify-between border-t border-bench-border pt-1 text-bench-accent">
                        <span>Current</span>
                        <span>{formatCurrent(selectedSim.current)}</span>
                      </div>
                      <div className="flex justify-between text-bench-muted">
                        <span>Power</span>
                        <span>{(selectedSim.power * 1000).toFixed(2)} mW</span>
                      </div>
                      {selectedSim.region && (
                        <div className="flex justify-between text-bench-amber">
                          <span>Region</span>
                          <span>{selectedSim.region}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Educational Component Info Card */}
                <div className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
                  <div className="mb-1 flex items-center gap-1 font-semibold text-bench-ink">
                    <Info className="h-3.5 w-3.5 text-bench-accent" />
                    Component Function
                  </div>
                  <p className="leading-relaxed text-bench-muted">{selectedDef.functionInfo}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* LAB GUIDE, GUIDED STEPS, VERIFICATION & LEARN MODE */}
        {rightTab === 'manual' && (
          <div className="space-y-3 p-3 text-xs">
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
                  className="mt-2.5 w-full rounded-sharp bg-bench-amber py-1.5 font-semibold text-white hover:opacity-90"
                >
                  Submit & Evaluate Circuit
                </button>
                {challengeResult && (
                  <div
                    className={`mt-2 rounded-sharp p-2 text-[11px] ${
                      challengeResult.passed
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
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
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-red-400" />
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

            {exp && (
              <>
                <div className="border-b border-bench-border pb-2">
                  <div className="font-mono text-[10px] text-bench-accent">
                    CBIT R-26 • EXP {exp.number} ({exp.sourcePages})
                  </div>
                  <h3 className="mt-0.5 text-sm font-semibold text-bench-ink">{exp.title}</h3>
                </div>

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

                {/* Source-Derived Aim */}
                <div>
                  <h4 className="font-semibold text-bench-ink">Aim (CBIT Source)</h4>
                  <p className="mt-1 leading-relaxed text-bench-muted">{exp.aim}</p>
                </div>

                {/* Apparatus */}
                <div>
                  <h4 className="font-semibold text-bench-ink">Apparatus Required</h4>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-bench-muted">
                    {exp.apparatus.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                {/* Procedure */}
                <div>
                  <h4 className="font-semibold text-bench-ink">Procedure</h4>
                  <ol className="mt-1 list-decimal space-y-1 pl-4 text-bench-muted">
                    {exp.procedure.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ol>
                </div>

                {/* Formulae */}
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

                {/* Precautions */}
                <div>
                  <h4 className="font-semibold text-bench-ink">Precautions</h4>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-bench-muted">
                    {exp.precautions.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>

                {/* Errata Note if present in PDF */}
                {exp.errataNote && (
                  <div className="rounded-panel border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-bench-amber">
                    <strong>Curriculum Audit Note:</strong> {exp.errataNote}
                  </div>
                )}

                {/* Separate Educational Learn Mode Toggle */}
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
