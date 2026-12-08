import React from 'react';
import {
  Box,
  CheckCircle2,
  Command,
  Cpu,
  GitBranch,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Sun,
  Trash,
  Undo2,
  Zap,
} from 'lucide-react';
import { EXPERIMENTS } from '../../data/experiments';
import { CurrentFlowMode, ThemeMode, ViewMode } from '../../engine/types';
import { useLabStore } from '../../store/labStore';

export const TopBar: React.FC = () => {
  const {
    theme,
    setTheme,
    viewMode,
    setViewMode,
    workMode,
    setWorkMode,
    currentFlowMode,
    setCurrentFlowMode,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    activeExperimentId,
    loadCurrentExperimentPreset,
    clearWorkspace,
    runCheckCircuit,
    undo,
    redo,
    past,
    future,
    setCommandPaletteOpen,
  } = useLabStore();

  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['dark', 'light', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const cycleFlow = () => {
    const order: CurrentFlowMode[] = ['conventional', 'electron', 'off'];
    const next = order[(order.indexOf(currentFlowMode) + 1) % order.length];
    setCurrentFlowMode(next);
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-bench-border bg-bench-surface px-3 text-xs">
      {/* Left: Brand Mark + Panel Toggle + Experiment Title */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
          className="rounded-sharp p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
          title="Toggle Left Sidebar"
          aria-label="Toggle Left Sidebar"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <svg className="h-6 w-6 shrink-0" viewBox="0 0 24 24" fill="none">
            <rect width="24" height="24" rx="5" fill="var(--elevated)" stroke="var(--border-strong)" />
            <path
              d="M4.5 12h3.2l2.1-5.2 3.8 10.4L15.8 12h3.7"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="leading-tight">
            <div className="font-semibold tracking-tight text-bench-ink">VoltBench</div>
            <div className="font-mono text-[9.5px] text-bench-muted">CBIT R-26 BES LAB</div>
          </div>
        </div>

        <span className="hidden h-5 w-px bg-bench-border md:inline-block" />

        {exp && (
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            <span className="rounded-sharp bg-bench-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-bench-accent">
              EXP {exp.number}
            </span>
            <span className="truncate font-medium text-bench-ink">{exp.shortTitle}</span>
          </div>
        )}
      </div>

      {/* Center: 2D / Schematic / 3D Switcher + Mode */}
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
          {(
            [
              { id: '2d', label: '2D Board', icon: Cpu },
              { id: 'schematic', label: 'Schematic', icon: GitBranch },
              { id: '3d', label: '3D View', icon: Box },
            ] as { id: ViewMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setViewMode(id)}
              className={`flex items-center gap-1 rounded-sharp px-2.5 py-1 text-[11px] font-medium transition-colors ${
                viewMode === id
                  ? 'bg-bench-accent text-white'
                  : 'text-bench-muted hover:text-bench-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="hidden items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5 lg:flex">
          <button
            onClick={() => setWorkMode('guided')}
            className={`rounded-sharp px-2 py-1 text-[11px] font-medium ${
              workMode === 'guided' ? 'bg-bench-elevated text-bench-ink' : 'text-bench-muted'
            }`}
          >
            Guided
          </button>
          <button
            onClick={() => setWorkMode('independent')}
            className={`rounded-sharp px-2 py-1 text-[11px] font-medium ${
              workMode === 'independent' ? 'bg-bench-elevated text-bench-ink' : 'text-bench-muted'
            }`}
          >
            Free Build
          </button>
        </div>
      </div>

      {/* Right: Check Circuit, Current Flow, Undo/Redo, Reset, Command Palette, Theme */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={runCheckCircuit}
          className="flex items-center gap-1.5 rounded-sharp bg-bench-accent px-2.5 py-1.5 font-medium text-white hover:bg-bench-accent-hover"
          title="Analyze connections, polarity, and topology against CBIT experiment"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Check Circuit</span>
        </button>

        <button
          onClick={cycleFlow}
          className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent xl:flex"
          title="Toggle Conventional vs Electron current flow animation"
        >
          <Zap className="h-3 w-3 text-bench-amber" />
          Flow: {currentFlowMode === 'conventional' ? 'Conv (+→−)' : currentFlowMode === 'electron' ? 'Elec (−→+)' : 'Off'}
        </button>

        <div className="hidden items-center rounded-sharp border border-bench-border bg-bench-panel sm:flex">
          <button
            onClick={undo}
            disabled={past.length === 0}
            className="p-1.5 text-bench-muted hover:text-bench-ink disabled:opacity-35"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={future.length === 0}
            className="border-l border-bench-border p-1.5 text-bench-muted hover:text-bench-ink disabled:opacity-35"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          onClick={() => loadCurrentExperimentPreset(false)}
          className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
          title="Reset to Reference Experiment Circuit"
          aria-label="Reset Experiment"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={clearWorkspace}
          className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-danger"
          title="Clear Breadboard"
          aria-label="Clear Breadboard"
        >
          <Trash className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-mono text-[10px] text-bench-muted hover:text-bench-ink md:flex"
          title="Command Palette (Ctrl+K)"
        >
          <Command className="h-3 w-3" />K
        </button>

        <button
          onClick={cycleTheme}
          className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
          title={`Theme: ${theme} (click to switch)`}
          aria-label="Switch Theme"
        >
          {theme === 'dark' ? (
            <Moon className="h-3.5 w-3.5" />
          ) : theme === 'light' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Monitor className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
          className="rounded-sharp p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
          title="Toggle Right Sidebar"
          aria-label="Toggle Right Sidebar"
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
