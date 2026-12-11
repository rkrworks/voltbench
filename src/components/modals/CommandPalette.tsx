import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Compass, Cpu, Search, X } from 'lucide-react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import { useLabStore } from '../../store/labStore';

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    selectExperiment,
    addComponent,
    runCheckCircuit,
    runAutoSweep,
    tidyLayout,
    startFreePractice,
    setWorkspaceView,
  } = useLabStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [commandPaletteOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const workspaceItems = [
      { id: 'ws-free', group: 'Studio', title: 'Start Free Practice (Blank 3D Board)', subtitle: 'Circuit Studio', onRun: () => startFreePractice() },
      { id: 'ws-ltb', group: 'Workspace', title: 'Learn To Build (12-Step Schematic → 3D Tutorial)', subtitle: 'Guided', onRun: () => setWorkspaceView('learntobuild') },
      { id: 'ws-gs', group: 'Workspace', title: 'Live Measurements & Graph Studio', subtitle: 'Multi-trace Analyzer', onRun: () => setWorkspaceView('graphs') },
      { id: 'ws-cq', group: 'Workspace', title: 'Circuit Quests (Spec Challenges)', subtitle: 'Beginner–Advanced', onRun: () => setWorkspaceView('quests') },
      { id: 'ws-tidy', group: 'Layout', title: 'Tidy Layout (Arrange Non-Overlapping Rows)', subtitle: 'Preserves connections', onRun: () => tidyLayout() },
      { id: 'ws-bench', group: 'Workspace', title: 'Open 3D Breadboard Studio', subtitle: '3D / Schem / 2D', onRun: () => setWorkspaceView('bench') },
      { id: 'ws-nb', group: 'Workspace', title: 'Open Virtual Lab Notebook & PDF Report', subtitle: 'Feature 1', onRun: () => setWorkspaceView('notebook') },
      { id: 'ws-flt', group: 'Workspace', title: 'Open Fault Injection & Troubleshooting Lab', subtitle: 'Feature 2', onRun: () => setWorkspaceView('faultlab') },
      { id: 'ws-exp', group: 'Workspace', title: 'Open Component Characteristic Explorer', subtitle: 'Feature 3', onRun: () => setWorkspaceView('explorer') },
      { id: 'ws-cmp', group: 'Workspace', title: 'Open Circuit Versioning & A/B Comparison', subtitle: 'Feature 4', onRun: () => setWorkspaceView('compare') },
      { id: 'ws-prg', group: 'Workspace', title: 'Open Progress, Quizzes & Practical Exam', subtitle: 'Feature 5', onRun: () => setWorkspaceView('progress') },
    ].filter((w) => !q || w.title.toLowerCase().includes(q) || w.subtitle.toLowerCase().includes(q));

    const expItems = EXPERIMENTS.filter(
      (e) =>
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.number.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    ).map((e) => ({
      id: `exp-${e.id}`,
      group: 'Experiments',
      title: `Exp ${e.number}: ${e.title}`,
      subtitle: e.category,
      onRun: () => selectExperiment(e.id, true, false),
    }));

    const compItems = Object.values(COMPONENT_LIBRARY)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          (c.partNumbers?.some((p) => p.toLowerCase().includes(q)) ?? false)
      )
      .slice(0, 8)
      .map((c) => ({
        id: `comp-${c.type}`,
        group: 'Insert Component',
        title: `Insert ${c.name}`,
        subtitle: c.category,
        onRun: () => addComponent(c.type, 20, c.isDip ? 4 : 2, true),
      }));

    return [...workspaceItems.slice(0, 6), ...expItems.slice(0, 5), ...compItems];
  }, [query, selectExperiment, addComponent, setWorkspaceView, tidyLayout, startFreePractice]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="VoltBench Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-16 px-4"
      onClick={() => setCommandPaletteOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setCommandPaletteOpen(false);
        }
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-frame border border-bench-border-strong bg-bench-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-bench-border px-3 py-2.5">
          <Search className="h-4 w-4 text-bench-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search experiments, components, or tools"
            placeholder="Jump to CBIT experiment (1–13), tool, or component..."
            className="flex-1 bg-transparent text-sm text-bench-ink placeholder:text-bench-muted focus:outline-none"
          />
          <button
            onClick={() => setCommandPaletteOpen(false)}
            aria-label="Close Command Palette"
            className="rounded-sharp p-1 text-bench-muted hover:text-bench-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-bench-border bg-bench-panel px-3 py-1.5 text-[11px]">
          <button
            onClick={() => {
              runCheckCircuit();
              setCommandPaletteOpen(false);
            }}
            className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-0.5 text-bench-ink hover:border-bench-accent"
          >
            Check Circuit
          </button>
          <button
            onClick={() => {
              runAutoSweep();
              setCommandPaletteOpen(false);
            }}
            className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-0.5 text-bench-ink hover:border-bench-accent"
          >
            Run Auto-Sweep & Plot
          </button>
          <button
            onClick={() => {
              tidyLayout();
              setCommandPaletteOpen(false);
            }}
            className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-0.5 text-bench-ink hover:border-bench-accent"
          >
            Tidy Layout
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="p-4 text-center text-xs text-bench-muted">
              No matching experiments, tools, or components.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  item.onRun();
                  setCommandPaletteOpen(false);
                  setQuery('');
                }}
                className="flex w-full items-center justify-between rounded-sharp px-2.5 py-2 text-left text-xs hover:bg-bench-elevated"
              >
                <span className="flex items-center gap-2 text-bench-ink">
                  {item.group === 'Workspace' ? (
                    <Compass className="h-3.5 w-3.5 text-bench-accent" />
                  ) : item.group === 'Experiments' ? (
                    <BookOpen className="h-3.5 w-3.5 text-bench-accent" />
                  ) : (
                    <Cpu className="h-3.5 w-3.5 text-bench-amber" />
                  )}
                  <span className="font-medium">{item.title}</span>
                </span>
                <span className="font-mono text-[10px] text-bench-muted">{item.subtitle}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
