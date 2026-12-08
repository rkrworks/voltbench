import React, { useMemo, useState } from 'react';
import { BookOpen, Cpu, Search, X } from 'lucide-react';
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
  } = useLabStore();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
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
        onRun: () => addComponent(c.type, 22, c.isDip ? 4 : 2),
      }));

    return [...expItems.slice(0, 6), ...compItems];
  }, [query, selectExperiment, addComponent]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-20"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-frame border border-bench-border-strong bg-bench-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-bench-border px-3 py-2.5">
          <Search className="h-4 w-4 text-bench-muted" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to CBIT experiment (1–13) or insert component..."
            className="flex-1 bg-transparent text-sm text-bench-ink placeholder:text-bench-muted focus:outline-none"
          />
          <button
            onClick={() => setCommandPaletteOpen(false)}
            className="rounded-sharp p-1 text-bench-muted hover:text-bench-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 border-b border-bench-border bg-bench-panel px-3 py-1.5 text-[11px]">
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
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {results.map((item) => (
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
                {item.group === 'Experiments' ? (
                  <BookOpen className="h-3.5 w-3.5 text-bench-accent" />
                ) : (
                  <Cpu className="h-3.5 w-3.5 text-bench-amber" />
                )}
                <span className="font-medium">{item.title}</span>
              </span>
              <span className="font-mono text-[10px] text-bench-muted">{item.subtitle}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
