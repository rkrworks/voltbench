import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  HelpCircle,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import { formatHoleLabel, getComponentPinHoles } from '../../engine/breadboard';
import { buildConnectionGuide } from '../../engine/connectionGuide';
import { getLearnToBuildSteps } from '../../engine/learnToBuild';
import { useLabStore } from '../../store/labStore';
import { SchematicSymbolSvg } from '../breadboard/SchematicView';

const Breadboard3D = lazy(() => import('../three/Breadboard3D'));

export const LearnToBuildView: React.FC = () => {
  const {
    activeExperimentId,
    selectExperiment,
    startFreePractice,
    components,
    wires,
    psu,
    dmm,
    scope,
    simulation,
    diagnostics,
    observations,
    selectedComponentId,
    selectComponent,
    updatePsu,
    runAutoSweep,
    addComponent,
    addWire,
    setWorkspaceView,
    pushToast,
  } = useLabStore();

  const [stepIdx, setStepIdx] = useState(0);
  const [showExplanation, setShowExplanation] = useState(true);
  const [showHint, setShowHint] = useState(false);
  const [hasViewedGraph, setHasViewedGraph] = useState(false);
  const [showMiniGraph, setShowMiniGraph] = useState(false);

  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId) ?? EXPERIMENTS[2];
  const steps = useMemo(() => getLearnToBuildSteps(exp.id), [exp.id]);
  const currentStep = steps[Math.min(stepIdx, steps.length - 1)];
  const expObs = observations[exp.id] ?? [];
  const guide = useMemo(() => buildConnectionGuide(exp, false), [exp]);

  const stepDone = useMemo(() => {
    return currentStep.checkCompleted({
      components,
      wires,
      psu,
      dmm,
      scope,
      sim: simulation,
      diagnostics,
      observationsCount: expObs.length,
      hasViewedGraph,
      experimentId: exp.id,
    });
  }, [currentStep, components, wires, psu, dmm, scope, simulation, diagnostics, expObs.length, hasViewedGraph, exp.id]);

  // Keep valid stepIdx when switching experiment
  useEffect(() => {
    setShowHint(false);
  }, [stepIdx, exp.id]);

  const handleTryYourself = () => {
    startFreePractice();
    setStepIdx(4); // Jump to Step 5 (Place components) with blank 3D board!
    setWorkspaceView('learntobuild');
    pushToast('info', 'Board cleared for Step 5: Place the required components in 3D.');
  };

  const handlePlaceMissingStep = () => {
    for (const c of exp.preset.components) {
      if (!components.some((x) => x.type === c.type && x.col === c.col && x.row === c.row)) {
        addComponent(c.type, c.col, c.row, true);
      }
    }
    pushToast('success', 'Placed preset components onto the 3D breadboard.');
  };

  const handleNextWireHint = () => {
    for (const step of guide) {
      if (step.kind === 'wire' && step.fromHole && step.toHole) {
        const already = wires.some(
          (w) => (w.from === step.fromHole && w.to === step.toHole) || (w.from === step.toHole && w.to === step.fromHole)
        );
        if (!already) {
          addWire(step.fromHole, step.toHole, step.wireColor);
          return;
        }
      }
    }
    pushToast('info', 'All guide wires are connected.');
  };

  const selectedComp = components.find((c) => c.id === selectedComponentId);

  return (
    <div className="flex h-full flex-col bg-bench-bg">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border bg-bench-surface px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-bench-accent" />
          <span className="font-semibold text-bench-ink">Learn To Build</span>
          <span className="hidden font-mono text-[10.5px] text-bench-muted sm:inline">
            Schematic ↔ 3D Breadboard Studio
          </span>
          <select
            aria-label="Choose experiment for interactive tutorial"
            value={exp.id}
            onChange={(e) => {
              selectExperiment(e.target.value, false, false);
              setStepIdx(0);
              setHasViewedGraph(false);
            }}
            className="ml-2 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs text-bench-ink"
          >
            {EXPERIMENTS.map((e) => (
              <option key={e.id} value={e.id}>
                Exp {e.number}: {e.shortTitle}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleTryYourself}
            className="rounded-sharp border border-bench-accent/50 bg-bench-accent-soft px-2.5 py-1 font-medium text-bench-accent hover:bg-bench-accent hover:text-white"
          >
            Try It Yourself (Blank Board)
          </button>
          <button
            onClick={() => {
              selectExperiment(exp.id, true, false);
              setStepIdx(0);
            }}
            className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-bench-muted hover:text-bench-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Load Ref & Replay
          </button>
        </div>
      </div>

      {/* Main Split View: Schematic & Step Card Left | Interactive 3D Breadboard Right */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left: Synchronized Schematic & 12-Step Guide */}
        <div className="flex flex-col overflow-y-auto border-b border-bench-border bg-bench-surface p-3 lg:col-span-5 lg:border-b-0 lg:border-r">
          {/* 12-Step Progress Pills */}
          <div className="mb-3 flex flex-wrap gap-1">
            {steps.map((st, idx) => (
              <button
                key={st.id}
                onClick={() => setStepIdx(idx)}
                className={`h-6 w-6 rounded-sharp font-mono text-[10px] font-semibold transition-colors ${
                  idx === stepIdx
                    ? 'bg-bench-accent text-white'
                    : st.checkCompleted({
                          components,
                          wires,
                          psu,
                          dmm,
                          scope,
                          sim: simulation,
                          diagnostics,
                          observationsCount: expObs.length,
                          hasViewedGraph,
                          experimentId: exp.id,
                        })
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-bench-success'
                      : 'border border-bench-border bg-bench-panel text-bench-muted'
                }`}
                title={st.title}
              >
                {st.stepNumber}
              </button>
            ))}
          </div>

          {/* Current Step Card */}
          <div className="rounded-panel border border-bench-accent/40 bg-bench-panel p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-bench-accent">
                {currentStep.phaseLabel} • {currentStep.stepNumber} / 12
              </span>
              <span
                className={`flex items-center gap-1 rounded-sharp px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  stepDone
                    ? 'bg-emerald-500/15 text-bench-success'
                    : 'bg-amber-500/15 text-bench-amber'
                }`}
              >
                {stepDone ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Completed
                  </>
                ) : (
                  'Action Needed'
                )}
              </span>
            </div>

            <h3 className="mt-1 text-sm font-semibold text-bench-ink">{currentStep.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-bench-ink">{currentStep.instruction}</p>

            {showExplanation && (
              <div className="mt-2 rounded-sharp border border-bench-border bg-bench-surface p-2 text-[11px] leading-relaxed text-bench-muted">
                <strong className="text-bench-ink">Why it matters:</strong> {currentStep.explanation}
              </div>
            )}

            {showHint && currentStep.actionHint && (
              <div className="mt-2 rounded-sharp border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-bench-amber">
                <strong>Hint:</strong> {currentStep.actionHint}
              </div>
            )}

            {/* Step-specific interactive helper buttons */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {currentStep.stepNumber === 5 && (
                <button
                  onClick={handlePlaceMissingStep}
                  className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-bench-accent-hover"
                >
                  <Sparkles className="h-3 w-3" /> Place Guided Parts
                </button>
              )}
              {currentStep.stepNumber === 6 && (
                <button
                  onClick={handleNextWireHint}
                  className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-bench-accent-hover"
                >
                  <Sparkles className="h-3 w-3" /> Add Next Wire ({wires.length}/{exp.preset.wires.length})
                </button>
              )}
              {currentStep.stepNumber === 8 && !psu.enabled && (
                <button
                  onClick={() => updatePsu({ enabled: true })}
                  className="flex items-center gap-1 rounded-sharp bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                >
                  <Play className="h-3 w-3" /> Power Supply ON
                </button>
              )}
              {currentStep.stepNumber === 10 && (
                <button
                  onClick={runAutoSweep}
                  className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-bench-accent-hover"
                >
                  <Activity className="h-3 w-3" /> Capture Auto-Sweep Readings
                </button>
              )}
              {currentStep.stepNumber === 11 && (
                <button
                  onClick={() => {
                    setHasViewedGraph(true);
                    setShowMiniGraph(true);
                  }}
                  className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-bench-accent-hover"
                >
                  Plot Graph Preview
                </button>
              )}
              <button
                onClick={() => setShowExplanation(!showExplanation)}
                className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-[11px] text-bench-muted hover:text-bench-ink"
              >
                <BookOpen className="mr-1 inline h-3 w-3" />
                {showExplanation ? 'Hide Why' : 'Show Explanation'}
              </button>
              {currentStep.actionHint && (
                <button
                  onClick={() => setShowHint(!showHint)}
                  className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-[11px] text-bench-muted hover:text-bench-ink"
                >
                  <HelpCircle className="mr-1 inline h-3 w-3" />
                  Hint
                </button>
              )}
            </div>

            {/* Footer Prev / Skip / Next */}
            <div className="mt-3 flex items-center justify-between border-t border-bench-border pt-2.5">
              <button
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2.5 py-1 text-[11px] text-bench-ink disabled:opacity-40"
              >
                <ArrowLeft className="h-3 w-3" /> Previous
              </button>
              <div className="flex items-center gap-1.5">
                {!stepDone && stepIdx < steps.length - 1 && (
                  <button
                    onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                    className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-[11px] text-bench-muted hover:text-bench-ink"
                  >
                    <SkipForward className="h-3 w-3" /> Skip
                  </button>
                )}
                <button
                  disabled={stepIdx >= steps.length - 1 || (currentStep.requiresAction && !stepDone)}
                  onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                  className="flex items-center gap-1 rounded-sharp bg-bench-accent px-3 py-1 text-[11px] font-semibold text-white hover:bg-bench-accent-hover disabled:opacity-45"
                >
                  Next <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Synchronized Reference Schematic Symbols & Hole Mapping */}
          <div className="mt-3 rounded-panel border border-bench-border bg-bench-panel p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-bench-ink">
                Synchronized Symbols ↔ 3D Pin Mapping
              </span>
              <span className="font-mono text-[10px] text-bench-muted">
                {components.length} active parts
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(components.length > 0 ? components : exp.preset.components).map((comp) => {
                const def = COMPONENT_LIBRARY[comp.type];
                const pinHoles = getComponentPinHoles(comp, def);
                const isSel = selectedComponentId === comp.id;
                return (
                  <button
                    key={comp.id}
                    onClick={() => selectComponent(comp.id)}
                    className={`flex items-center gap-2 rounded-sharp border p-1.5 text-left transition-colors ${
                      isSel
                        ? 'border-bench-accent bg-bench-accent-soft'
                        : 'border-bench-border bg-bench-surface hover:border-bench-border-strong'
                    }`}
                  >
                    <svg viewBox="0 0 92 56" className="h-9 w-12 shrink-0 text-bench-ink">
                      <SchematicSymbolSvg comp={comp} />
                    </svg>
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[10.5px] font-semibold text-bench-ink">
                        {comp.label}
                      </div>
                      <div className="truncate font-mono text-[9.5px] text-bench-muted">
                        {def?.pins.map((p) => `${p.id}:${formatHoleLabel(pinHoles[p.id])}`).join(' • ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            {selectedComp && (
              <div className="mt-2 rounded-sharp border border-bench-accent/40 bg-bench-surface p-2 text-[11px] text-bench-ink">
                <strong>{selectedComp.label}:</strong> {COMPONENT_LIBRARY[selectedComp.type]?.functionInfo}
              </div>
            )}
          </div>

          {showMiniGraph && expObs.length >= 2 && (
            <div className="mt-3 rounded-panel border border-bench-border bg-bench-panel p-2.5 text-[11px]">
              <div className="flex items-center justify-between font-semibold text-bench-ink">
                <span>Recorded Sweep Preview ({expObs.length} points)</span>
                <button onClick={() => setWorkspaceView('graphs')} className="text-bench-accent hover:underline">
                  Open Full Graph Studio →
                </button>
              </div>
              <p className="mt-1 text-bench-muted">{exp.expectedGraphDescription}</p>
            </div>
          )}
        </div>

        {/* Right: Synchronized Interactive 3D Breadboard */}
        <div className="relative min-h-[360px] lg:col-span-7">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center font-mono text-xs text-bench-muted">
                Loading Interactive 3D Workbench...
              </div>
            }
          >
            <Breadboard3D />
          </Suspense>
        </div>
      </div>
    </div>
  );
};
