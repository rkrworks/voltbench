import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  Cpu,
  HelpCircle,
  Play,
  Shuffle,
  Wrench,
} from 'lucide-react';
import {
  FAULT_CATEGORY_LABELS,
  FAULT_SCENARIOS,
  FaultCategoryId,
  FaultDifficulty,
} from '../../engine/faultLab';
import { useLabStore } from '../../store/labStore';

export const FaultLabView: React.FC = () => {
  const {
    activeFaultSession,
    components,
    simulation,
    progress,
    startFaultScenario,
    requestFaultHint,
    submitFaultDiagnosis,
    revealAndRepairFault,
    exitFaultLab,
    setWorkspaceView,
  } = useLabStore();

  const [difficultyFilter, setDifficultyFilter] = useState<FaultDifficulty | 'All'>('All');
  const [chosenCompId, setChosenCompId] = useState('');
  const [chosenCategory, setChosenCategory] = useState<FaultCategoryId>('open_resistor');
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!activeFaultSession || activeFaultSession.submitted) return;
    setElapsedSec(Math.round((Date.now() - activeFaultSession.startedAt) / 1000));
    const timer = setInterval(() => {
      setElapsedSec(Math.round((Date.now() - activeFaultSession.startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeFaultSession]);

  useEffect(() => {
    if (components.length > 0 && !components.some((c) => c.id === chosenCompId)) {
      setChosenCompId(components[0].id);
    }
  }, [components, chosenCompId]);

  const filteredScenarios = FAULT_SCENARIOS.filter(
    (s) => difficultyFilter === 'All' || s.difficulty === difficultyFilter
  );

  const solvedIds = new Set(
    progress.faultAttempts.filter((a) => a.passed).map((a) => a.scenarioId)
  );

  const totalAttempts = progress.faultAttempts.length;
  const accuracyPct =
    totalAttempts > 0
      ? Math.round((progress.faultAttempts.filter((a) => a.passed).length / totalAttempts) * 100)
      : 0;

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-bench-bg p-4 sm:p-6">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        {/* Header & Stats Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bench-border pb-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-bench-amber">
              <Bug className="h-3.5 w-3.5" />
              Fault Injection & Troubleshooting Examination Lab
            </div>
            <h1 className="mt-0.5 text-lg font-bold text-bench-ink">
              Diagnose Real Electrical Faults Using Virtual Instruments
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-sharp border border-bench-border bg-bench-surface px-3 py-1.5 font-mono text-xs tabular-nums">
              Solved: <strong className="text-bench-accent">{solvedIds.size}/{FAULT_SCENARIOS.length}</strong> • Accuracy:{' '}
              <strong className="text-bench-ink">{accuracyPct}%</strong>
            </div>
            <button
              onClick={() => {
                startFaultScenario(undefined, difficultyFilter === 'All' ? undefined : difficultyFilter);
                setWorkspaceView('bench');
              }}
              className="flex items-center gap-1.5 rounded-sharp bg-bench-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-bench-accent-hover"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Random Fault Scenario
            </button>
          </div>
        </div>

        {/* Active Fault Troubleshooting Session */}
        {activeFaultSession && (
          <section className="rounded-frame border border-amber-500/50 bg-bench-surface p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-bench-border pb-3">
              <div>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="rounded-sharp bg-amber-500/15 px-2 py-0.5 font-semibold text-bench-amber">
                    {activeFaultSession.scenario.difficulty}
                  </span>
                  <span className="text-bench-muted">Active Troubleshooting Case</span>
                </div>
                <h2 className="mt-1 text-base font-bold text-bench-ink">
                  {activeFaultSession.scenario.title}
                </h2>
              </div>

              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span className="flex items-center gap-1 text-bench-muted">
                  <Clock className="h-3.5 w-3.5" /> {elapsedSec}s
                </span>
                <span className="text-bench-muted">
                  Measurements: <strong className="text-bench-ink">{activeFaultSession.measurementsUsed}</strong>
                </span>
                <span className="text-bench-muted">
                  Hints: <strong className="text-bench-ink">{activeFaultSession.hintsUsed}/2</strong>
                </span>
              </div>
            </div>

            <div className="rounded-panel border border-bench-border bg-bench-panel p-3 text-xs leading-relaxed text-bench-ink">
              <strong className="text-bench-accent">Reported Symptom:</strong>{' '}
              {activeFaultSession.scenario.symptomBrief}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setWorkspaceView('bench')}
                className="flex items-center gap-1.5 rounded-sharp bg-bench-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-bench-accent-hover"
              >
                <Cpu className="h-3.5 w-3.5" />
                Probe Circuit on 2D Breadboard
              </button>
              <div className="rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 font-mono text-[11px] text-bench-muted">
                Live DMM: <strong className="text-bench-ink">{simulation.dmm.display}</strong> • PSU Ch A:{' '}
                <strong className="text-bench-ink">{simulation.psuACurrent.toFixed(4)} A</strong>
              </div>
              {!activeFaultSession.submitted && activeFaultSession.hintsUsed < 2 && (
                <button
                  onClick={requestFaultHint}
                  className="ml-auto flex items-center gap-1 rounded-sharp border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-bench-amber hover:bg-amber-500/20"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Request Hint (−15 pts)
                </button>
              )}
            </div>

            {activeFaultSession.hintsUsed > 0 && (
              <div className="space-y-1.5">
                {activeFaultSession.scenario.hints.slice(0, activeFaultSession.hintsUsed).map((h, i) => (
                  <div
                    key={i}
                    className="rounded-sharp border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-bench-amber"
                  >
                    <strong>Hint {i + 1}:</strong> {h}
                  </div>
                ))}
              </div>
            )}

            {/* Diagnosis Submission Form */}
            {!activeFaultSession.submitted ? (
              <div className="grid grid-cols-1 gap-3 border-t border-bench-border pt-3 sm:grid-cols-3 items-end">
                <label className="block text-xs">
                  <span className="font-medium text-bench-ink">1. Faulty Component / Terminal</span>
                  <select
                    value={chosenCompId}
                    onChange={(e) => setChosenCompId(e.target.value)}
                    className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-2 text-xs text-bench-ink"
                  >
                    {components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-bench-ink">2. Fault Classification</span>
                  <select
                    value={chosenCategory}
                    onChange={(e) => setChosenCategory(e.target.value as FaultCategoryId)}
                    className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-2 text-xs text-bench-ink"
                  >
                    {(Object.entries(FAULT_CATEGORY_LABELS) as [FaultCategoryId, string][]).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  onClick={() => submitFaultDiagnosis(chosenCompId, chosenCategory)}
                  className="rounded-sharp bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Submit Diagnosis
                </button>
              </div>
            ) : (
              <div
                className={`rounded-panel border p-3 text-xs space-y-2 ${
                  activeFaultSession.passed
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-red-500/40 bg-red-500/10'
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1.5 text-bench-ink">
                    {activeFaultSession.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-bench-success" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-bench-danger" />
                    )}
                    {activeFaultSession.feedback}
                  </span>
                  <span className="font-mono text-sm text-bench-accent">
                    Score: {activeFaultSession.score}/100
                  </span>
                </div>
                <p className="leading-relaxed text-bench-ink">
                  <strong>Electrical Root Cause:</strong> {activeFaultSession.scenario.explanation}
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={revealAndRepairFault}
                    className="flex items-center gap-1 rounded-sharp bg-bench-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-bench-accent-hover"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Repair & Inspect Nominal Circuit
                  </button>
                  <button
                    onClick={exitFaultLab}
                    className="rounded-sharp border border-bench-border bg-bench-surface px-3 py-1.5 text-xs text-bench-muted hover:text-bench-ink"
                  >
                    Exit Fault Mode
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Scenario Catalog */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-bench-ink">Fault Scenario Bank</h2>
            <div className="flex gap-1">
              {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setDifficultyFilter(lvl)}
                  className={`rounded-sharp border px-2.5 py-1 text-[11px] font-medium ${
                    difficultyFilter === lvl
                      ? 'border-bench-accent bg-bench-accent text-white'
                      : 'border-bench-border bg-bench-surface text-bench-muted hover:text-bench-ink'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredScenarios.map((sc) => {
              const solved = solvedIds.has(sc.id);
              const isCurrent = activeFaultSession?.scenario.id === sc.id;
              return (
                <div
                  key={sc.id}
                  className={`flex flex-col justify-between rounded-panel border p-3.5 ${
                    isCurrent
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-bench-border bg-bench-surface'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-sharp bg-bench-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-bench-amber">
                        {sc.difficulty}
                      </span>
                      {solved && (
                        <span className="flex items-center gap-1 font-mono text-[10px] text-bench-success">
                          <CheckCircle2 className="h-3 w-3" /> Solved
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-xs font-semibold text-bench-ink">{sc.title}</h3>
                    <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-bench-muted">
                      {sc.symptomBrief}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      startFaultScenario(sc.id);
                      setWorkspaceView('bench');
                    }}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-sharp border border-bench-border bg-bench-panel py-1.5 text-xs font-medium text-bench-ink hover:border-bench-accent hover:text-bench-accent"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Launch & Troubleshoot
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
