import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  GraduationCap,
  HelpCircle,
  Play,
  Shuffle,
  Target,
} from 'lucide-react';
import { EXPERIMENTS } from '../../data/experiments';
import { EXPERIMENT_QUIZZES } from '../../data/quizzes';
import {
  analyzeWeakAreas,
  computePracticeStreak,
  PRACTICAL_EXAM_POOL,
} from '../../engine/progress';
import { CHALLENGES } from '../../engine/verifier';
import { useLabStore } from '../../store/labStore';

export const ProgressDashboardView: React.FC = () => {
  const {
    progress,
    completedChallenges,
    activeExperimentId,
    selectExperiment,
    answerQuizQuestion,
    activeExam,
    startPracticalExam,
    exitPracticalExam,
  } = useLabStore();

  const [quizExpId, setQuizExpId] = useState<string>(activeExperimentId);
  const [subTab, setSubTab] = useState<'overview' | 'quizzes' | 'exam'>('overview');

  const streak = useMemo(() => computePracticeStreak(progress.activeDates), [progress.activeDates]);
  const weakAreas = useMemo(() => analyzeWeakAreas(progress), [progress]);

  const expEntries = Object.values(progress.experiments);
  const completedCount = expEntries.filter((e) => e.status === 'completed').length;
  const verifiedCount = expEntries.filter((e) => e.status === 'verified' || e.status === 'completed').length;
  const attemptedCount = expEntries.filter((e) => e.status !== 'not_started').length;
  const totalStudyMin = Math.round(
    expEntries.reduce((sum, e) => sum + e.timeSpentSeconds, 0) / 60
  );

  const faultPassed = progress.faultAttempts.filter((f) => f.passed).length;
  const faultAccuracy =
    progress.faultAttempts.length > 0
      ? Math.round((faultPassed / progress.faultAttempts.length) * 100)
      : 0;

  const measAccuracy =
    progress.measurementAccuracyTotal > 0
      ? Math.round((progress.measurementAccuracyHits / progress.measurementAccuracyTotal) * 100)
      : 0;

  const quizQuestions = EXPERIMENT_QUIZZES.filter((q) => q.experimentId === quizExpId);

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-bench-bg p-4 sm:p-6">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        {/* Header & Sub-Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bench-border pb-4">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-bench-accent">
              <GraduationCap className="h-4 w-4" />
              Personal Progress, Quizzes & Practical Exam Simulator
            </div>
            <h1 className="mt-0.5 text-lg font-bold text-bench-ink">
              CBIT R-26 Basic Electronics Mastery Tracker
            </h1>
          </div>

          <div className="flex items-center rounded-sharp border border-bench-border bg-bench-surface p-0.5 text-xs">
            {(
              [
                { id: 'overview', label: 'Mastery & Weak Areas' },
                { id: 'quizzes', label: 'Experiment Quizzes' },
                { id: 'exam', label: 'Practical Exam' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`rounded-sharp px-3 py-1 font-medium transition-colors ${
                  subTab === t.id
                    ? 'bg-bench-accent text-white'
                    : 'text-bench-muted hover:text-bench-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="flex items-center gap-1 text-[10.5px] text-bench-muted">
              <CheckCircle2 className="h-3.5 w-3.5 text-bench-accent" /> Labs Completed
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-bench-ink">
              {completedCount}/13
            </div>
            <div className="font-mono text-[10px] text-bench-muted">
              {verifiedCount} verified • {attemptedCount} tried
            </div>
          </div>

          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="flex items-center gap-1 text-[10.5px] text-bench-muted">
              <Award className="h-3.5 w-3.5 text-bench-amber" /> Challenges
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-bench-ink">
              {completedChallenges.length}/{CHALLENGES.length}
            </div>
            <div className="font-mono text-[10px] text-bench-muted">Lab drills passed</div>
          </div>

          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="flex items-center gap-1 text-[10.5px] text-bench-muted">
              <Target className="h-3.5 w-3.5 text-bench-accent" /> Fault Accuracy
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-bench-ink">
              {faultAccuracy}%
            </div>
            <div className="font-mono text-[10px] text-bench-muted">
              {faultPassed}/{progress.faultAttempts.length} cases
            </div>
          </div>

          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="flex items-center gap-1 text-[10.5px] text-bench-muted">
              <ClipboardCheck className="h-3.5 w-3.5 text-bench-accent" /> Exam Accuracy
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-bench-ink">
              {measAccuracy}%
            </div>
            <div className="font-mono text-[10px] text-bench-muted">
              {progress.examHistory.length} exams taken
            </div>
          </div>

          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="flex items-center gap-1 text-[10.5px] text-bench-muted">
              <Flame className="h-3.5 w-3.5 text-bench-amber" /> Practice Streak
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-bench-ink">
              {streak} {streak === 1 ? 'day' : 'days'}
            </div>
            <div className="font-mono text-[10px] text-bench-muted">Local activity</div>
          </div>

          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="flex items-center gap-1 text-[10.5px] text-bench-muted">
              <Clock className="h-3.5 w-3.5 text-bench-accent" /> Study Time
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-bench-ink">
              {totalStudyMin}m
            </div>
            <div className="font-mono text-[10px] text-bench-muted">Active bench time</div>
          </div>
        </div>

        {/* SUB-TAB 1: OVERVIEW & WEAK AREAS */}
        {subTab === 'overview' && (
          <div className="space-y-5">
            {weakAreas.length > 0 && (
              <section className="rounded-panel border border-amber-500/40 bg-bench-surface p-4">
                <h2 className="text-xs font-semibold text-bench-ink">
                  Revision Recommendations & Weak-Area Focus
                </h2>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {weakAreas.map((w) => (
                    <div
                      key={w.experimentId}
                      className="flex items-center justify-between gap-2 rounded-sharp border border-bench-border bg-bench-panel p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-bench-ink">{w.label}</div>
                        <div className="text-[11px] text-bench-muted">{w.reason}</div>
                      </div>
                      <button
                        onClick={() => selectExperiment(w.experimentId, true, false)}
                        className="shrink-0 rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-bench-accent-hover"
                      >
                        Practice
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 13-Experiment Mastery Table */}
            <section className="overflow-x-auto rounded-panel border border-bench-border bg-bench-surface">
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-bench-border bg-bench-panel font-mono text-[11px] text-bench-muted">
                    <th className="px-3 py-2">Exp</th>
                    <th className="px-3 py-2">Title</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Check Score</th>
                    <th className="px-3 py-2">Observations</th>
                    <th className="px-3 py-2">Quiz</th>
                    <th className="px-3 py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {EXPERIMENTS.map((exp) => {
                    const st = progress.experiments[exp.id];
                    return (
                      <tr key={exp.id} className="border-b border-bench-border/50">
                        <td className="px-3 py-2 font-mono font-semibold text-bench-accent">
                          {exp.number}
                        </td>
                        <td className="px-3 py-2 font-medium text-bench-ink">{exp.shortTitle}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded-sharp px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                              st?.status === 'completed'
                                ? 'bg-emerald-500/15 text-bench-success'
                                : st?.status === 'verified'
                                  ? 'bg-teal-500/15 text-bench-accent'
                                  : st?.status === 'attempted'
                                    ? 'bg-amber-500/15 text-bench-amber'
                                    : 'bg-bench-elevated text-bench-muted'
                            }`}
                          >
                            {st?.status?.replace('_', ' ') ?? 'not started'}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-bench-ink">
                          {st?.bestVerificationScore ?? 0}/100
                        </td>
                        <td className="px-3 py-2 font-mono text-bench-muted">
                          {st?.observationsRecorded ?? 0}
                        </td>
                        <td className="px-3 py-2 font-mono text-bench-ink">
                          {st?.quizCorrect ?? 0}/{st?.quizTotal ?? 3}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            onClick={() => {
                              setQuizExpId(exp.id);
                              setSubTab('quizzes');
                            }}
                            className="font-mono text-[11px] text-bench-accent hover:underline"
                          >
                            Take Quiz
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* SUB-TAB 2: POST-EXPERIMENT QUIZZES */}
        {subTab === 'quizzes' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-bench-border bg-bench-surface p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-bench-ink">
                <HelpCircle className="h-4 w-4 text-bench-accent" />
                Select Experiment Quiz
              </div>
              <select
                value={quizExpId}
                onChange={(e) => setQuizExpId(e.target.value)}
                aria-label="Select Experiment Quiz"
                className="rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5 text-xs text-bench-ink"
              >
                {EXPERIMENTS.map((e) => (
                  <option key={e.id} value={e.id}>
                    Exp {e.number}: {e.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {quizQuestions.map((q, qIdx) => {
                const chosen = progress.quizAnswers[q.id];
                const answered = chosen !== undefined;
                const isCorrect = chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="rounded-panel border border-bench-border bg-bench-surface p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-bench-accent">
                        Question {qIdx + 1} • {q.topicTag}
                      </span>
                      {answered && (
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            isCorrect ? 'text-bench-success' : 'text-bench-danger'
                          }`}
                        >
                          {isCorrect ? 'CORRECT' : 'REVIEW'}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-bench-ink">{q.question}</h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, idx) => {
                        const selected = chosen === idx;
                        const rightOpt = idx === q.correctIndex;
                        return (
                          <button
                            key={idx}
                            onClick={() => answerQuizQuestion(q.id, idx)}
                            className={`rounded-sharp border px-3 py-2 text-left transition-colors ${
                              answered && rightOpt
                                ? 'border-emerald-500 bg-emerald-500/15 font-medium text-bench-ink'
                                : selected && !rightOpt
                                  ? 'border-red-500 bg-red-500/15 text-bench-danger'
                                  : 'border-bench-border bg-bench-panel text-bench-ink hover:border-bench-accent'
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}. {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="mt-2 rounded-sharp bg-bench-panel p-2 text-[11px] text-bench-muted">
                        <strong className="text-bench-ink">Explanation:</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SUB-TAB 3: RANDOMISED PRACTICAL EXAMINATION SIMULATOR */}
        {subTab === 'exam' && (
          <div className="space-y-4">
            <section className="rounded-frame border border-bench-border bg-bench-surface p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-bench-ink">
                    CBIT Practical Examination Simulator
                  </h2>
                  <p className="mt-0.5 text-xs text-bench-muted">
                    Draws a random practical experiment, clears the breadboard (presets locked), verifies your wiring independently, and grades your live simulated measurements.
                  </p>
                </div>
                <button
                  onClick={() => startPracticalExam()}
                  className="flex items-center gap-1.5 rounded-sharp bg-bench-accent px-3.5 py-2 text-xs font-semibold text-white hover:bg-bench-accent-hover"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Start Random Practical Exam
                </button>
              </div>

              {/* Latest Exam Result Card */}
              {activeExam?.result && (
                <div
                  className={`rounded-panel border p-3.5 text-xs space-y-2 ${
                    activeExam.result.finalScore >= 70
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-amber-500/40 bg-amber-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-bench-ink">
                      Exam Performance Report: {activeExam.spec.title}
                    </span>
                    <span className="font-mono text-base font-bold text-bench-accent">
                      {activeExam.result.finalScore}/100
                    </span>
                  </div>
                  <p className="text-bench-ink">{activeExam.result.feedback}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px]">
                    <div>Circuit Check: <strong>{activeExam.result.circuitScore}/100</strong></div>
                    <div>Your Value: <strong>{activeExam.result.studentMetricValue}</strong></div>
                    <div>MNA Truth [SIM]: <strong>{activeExam.result.simulatedTruthValue}</strong></div>
                    <div>Time: <strong>{activeExam.result.elapsedSeconds}s</strong></div>
                  </div>
                  <button
                    onClick={exitPracticalExam}
                    className="rounded-sharp border border-bench-border bg-bench-surface px-2.5 py-1 text-[11px] text-bench-muted hover:text-bench-ink"
                  >
                    Dismiss Report
                  </button>
                </div>
              )}

              {/* Or select specific practical exam */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PRACTICAL_EXAM_POOL.map((spec) => (
                  <div
                    key={spec.id}
                    className="flex items-center justify-between gap-2 rounded-panel border border-bench-border bg-bench-panel p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-bench-amber">{spec.difficulty}</span>
                      <div className="font-semibold text-bench-ink">{spec.title}</div>
                    </div>
                    <button
                      onClick={() => startPracticalExam(spec.id)}
                      className="flex shrink-0 items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2.5 py-1 text-[11px] font-medium text-bench-ink hover:border-bench-accent"
                    >
                      <Play className="h-3 w-3 text-bench-accent" />
                      Start
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Past Exam History */}
            {progress.examHistory.length > 0 && (
              <section className="rounded-panel border border-bench-border bg-bench-surface p-4">
                <h3 className="mb-2 text-xs font-semibold text-bench-ink">Recent Exam Attempts</h3>
                <div className="space-y-1.5">
                  {progress.examHistory.map((ex) => (
                    <div
                      key={ex.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-sharp border border-bench-border bg-bench-panel px-3 py-2 font-mono text-[11px]"
                    >
                      <span className="text-bench-ink">
                        {new Date(ex.submittedAt).toLocaleString()} • {ex.experimentId.toUpperCase()}
                      </span>
                      <span className="text-bench-muted">
                        Circuit {ex.circuitScore}/100 • Time {ex.elapsedSeconds}s
                      </span>
                      <span className="font-bold text-bench-accent">{ex.finalScore}/100</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
