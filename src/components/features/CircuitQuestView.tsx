import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  HelpCircle,
  Play,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { CIRCUIT_QUESTS, evaluateAllQuestCriteria } from '../../engine/quests';
import { useLabStore } from '../../store/labStore';

export const CircuitQuestView: React.FC = () => {
  const {
    components,
    wires,
    simulation,
    completedQuests,
    recordQuestCompletion,
    startFreePractice,
    setWorkspaceView,
    pushToast,
  } = useLabStore();

  const [selectedQuestId, setSelectedQuestId] = useState(CIRCUIT_QUESTS[0].id);
  const [difficulty, setDifficulty] = useState<'All' | 'Beginner' | 'Intermediate' | 'Advanced'>('All');
  const [showHint, setShowHint] = useState(false);

  const visibleQuests = useMemo(
    () =>
      difficulty === 'All'
        ? CIRCUIT_QUESTS
        : CIRCUIT_QUESTS.filter((q) => q.difficulty === difficulty),
    [difficulty]
  );

  const activeQuest = CIRCUIT_QUESTS.find((q) => q.id === selectedQuestId) ?? visibleQuests[0] ?? CIRCUIT_QUESTS[0];
  const evalResult = useMemo(
    () => evaluateAllQuestCriteria(activeQuest, components, wires, simulation),
    [activeQuest, components, wires, simulation]
  );

  const handleGrade = () => {
    if (evalResult.passed) {
      recordQuestCompletion(activeQuest.id);
      pushToast('success', `Quest Completed (${evalResult.score}%): ${evalResult.feedback}`);
    } else {
      pushToast('warning', `Quest Score ${evalResult.score}%: ${evalResult.feedback}`);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-bench-bg p-4 text-xs">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border pb-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-bench-accent" />
            <h2 className="text-base font-semibold text-bench-ink">Circuit Quest — Specification Challenges</h2>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 rounded-sharp border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-bench-amber">
              <Flame className="h-3.5 w-3.5" />
              Completed: {completedQuests.length} / {CIRCUIT_QUESTS.length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Quest Selector Bank */}
          <div className="space-y-2 lg:col-span-5">
            <div className="flex flex-wrap gap-1">
              {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`rounded-sharp border px-2 py-0.5 text-[10.5px] font-medium ${
                    difficulty === d
                      ? 'border-bench-accent bg-bench-accent text-white'
                      : 'border-bench-border bg-bench-surface text-bench-muted'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {visibleQuests.map((q) => {
                const done = completedQuests.includes(q.id);
                const isSel = q.id === activeQuest.id;
                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      setSelectedQuestId(q.id);
                      setShowHint(false);
                    }}
                    className={`w-full rounded-panel border p-2.5 text-left transition-colors ${
                      isSel
                        ? 'border-bench-accent bg-bench-accent-soft'
                        : 'border-bench-border bg-bench-surface hover:border-bench-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-bench-amber">{q.difficulty} • {q.category}</span>
                      {done && <CheckCircle2 className="h-3.5 w-3.5 text-bench-success" />}
                    </div>
                    <div className="mt-0.5 font-semibold text-bench-ink">{q.title}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Quest Workspace & Live Grader */}
          <div className="space-y-3 lg:col-span-7">
            <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-bench-accent">
                {activeQuest.difficulty} • {activeQuest.category}
              </div>
              <h3 className="mt-1 text-base font-semibold text-bench-ink">{activeQuest.title}</h3>
              <p className="mt-2 leading-relaxed text-bench-ink">{activeQuest.specification}</p>

              <div className="mt-3 rounded-sharp border border-bench-border bg-bench-panel p-2.5 font-mono text-[11px] text-bench-muted">
                <strong className="text-bench-ink">Target Spec:</strong> {activeQuest.targetSummary}
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {activeQuest.requiredTypes.map((rt) => (
                  <span
                    key={rt}
                    className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-0.5 font-mono text-[10px] text-bench-ink"
                  >
                    {COMPONENT_LIBRARY[rt]?.shortName ?? rt}
                  </span>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    startFreePractice();
                    pushToast('info', `Started "${activeQuest.title}" on a clean 3D breadboard.`);
                  }}
                  className="flex items-center gap-1 rounded-sharp border border-bench-accent bg-bench-accent-soft px-3 py-1.5 font-medium text-bench-accent hover:bg-bench-accent hover:text-white"
                >
                  <Play className="h-3.5 w-3.5" /> Start Empty Board
                </button>
                <button
                  onClick={() => setWorkspaceView('bench')}
                  className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-3 py-1.5 font-medium text-bench-ink hover:border-bench-accent"
                >
                  Build in 3D Studio
                </button>
                <button
                  onClick={() => setShowHint(!showHint)}
                  className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-3 py-1.5 text-bench-muted hover:text-bench-ink"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> {showHint ? 'Hide Hint' : 'Hint'}
                </button>
                <button
                  onClick={handleGrade}
                  className="ml-auto flex items-center gap-1 rounded-sharp bg-bench-accent px-3.5 py-1.5 font-semibold text-white hover:bg-bench-accent-hover"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Grade My Circuit ({evalResult.score}%)
                </button>
              </div>

              {showHint && (
                <div className="mt-3 rounded-sharp border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-bench-amber">
                  <strong>Hint:</strong> {activeQuest.hint}
                </div>
              )}
            </div>

            {/* Real-Time Spec Evaluation Breakdown */}
            <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-bench-ink">Live Electrical Spec Verification</span>
                <span className={`font-mono text-xs font-bold ${evalResult.passed ? 'text-bench-success' : 'text-bench-amber'}`}>
                  {evalResult.score}/100
                </span>
              </div>
              <div className="mt-2.5 space-y-2">
                {evalResult.criteria.map((cr, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded-sharp border px-3 py-2 ${
                      cr.passed
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-bench-border bg-bench-panel'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {cr.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-bench-success" />
                      ) : (
                        <XCircle className="h-4 w-4 text-bench-muted" />
                      )}
                      <span className="font-medium text-bench-ink">{cr.label}</span>
                    </div>
                    <span className="font-mono text-[11px] text-bench-muted">{cr.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
