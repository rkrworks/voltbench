import React from 'react';
import {
  BookText,
  Box,
  Bug,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Command,
  Cpu,
  FileSpreadsheet,
  GitBranch,
  GitCompare,
  GraduationCap,
  HelpCircle,
  LineChart,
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
import { useLabStore, WorkspaceView } from '../../store/labStore';

const WORKSPACES: {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'bench', label: 'Bench', icon: Cpu },
  { id: 'notebook', label: 'Notebook', icon: BookText },
  { id: 'faultlab', label: 'Fault Lab', icon: Bug },
  { id: 'explorer', label: 'Explorer', icon: LineChart },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'progress', label: 'Progress', icon: GraduationCap },
];

export const TopBar: React.FC = () => {
  const {
    theme,
    setTheme,
    workspaceView,
    setWorkspaceView,
    viewMode,
    setViewMode,
    currentFlowMode,
    setCurrentFlowMode,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    workMode,
    startReplicateMode,
    activeExperimentId,
    loadCurrentExperimentPreset,
    clearWorkspace,
    runCheckCircuit,
    runCheckMyWiring,
    exportExamSheet,
    saveCircuitVersion,
    undo,
    redo,
    past,
    future,
    setCommandPaletteOpen,
    openTutorial,
    activeFaultSession,
    activeExam,
  } = useLabStore();

  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const cycleFlow = () => {
    const order: CurrentFlowMode[] = ['conventional', 'electron', 'off'];
    const next = order[(order.indexOf(currentFlowMode) + 1) % order.length];
    setCurrentFlowMode(next);
  };

  return (
    <header className="no-print flex h-12 shrink-0 items-center justify-between gap-2 border-b border-bench-border bg-bench-surface px-2.5 text-xs">
      {/* Left: Brand Mark + Left Sidebar Toggle + Active Exp */}
      <div className="flex min-w-0 items-center gap-2">
        {workspaceView === 'bench' && (
          <button
            onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
            className="rounded-sharp p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
            title="Toggle Left Sidebar"
            aria-label="Toggle Left Sidebar"
            aria-expanded={leftSidebarOpen}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}

        <button
          onClick={() => setWorkspaceView('bench')}
          className="flex items-center gap-2 text-left"
          title="VoltBench Home"
        >
          <svg className="h-6 w-6 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect width="24" height="24" rx="5" fill="var(--elevated)" stroke="var(--border-strong)" />
            <path
              d="M4.5 12h3.2l2.1-5.2 3.8 10.4L15.8 12h3.7"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="hidden leading-tight xl:block">
            <div className="font-semibold tracking-tight text-bench-ink">VoltBench</div>
            <div className="font-mono text-[9.5px] text-bench-muted">CBIT R-26 BES LAB</div>
          </div>
        </button>

        {exp && (
          <div className="hidden min-w-0 items-center gap-1.5 border-l border-bench-border pl-2 2xl:flex">
            <span className="rounded-sharp bg-bench-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-bench-accent">
              EXP {exp.number}
            </span>
            <span className="max-w-[140px] truncate font-medium text-bench-ink">{exp.shortTitle}</span>
          </div>
        )}
      </div>

      {/* Center: Workspace Switcher + 2D/Schematic/3D View Mode */}
      <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
        <nav
          aria-label="Primary Workspace Modules"
          className="flex items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5"
        >
          {WORKSPACES.map(({ id, label, icon: Icon }) => {
            const active = workspaceView === id;
            const showDot =
              (id === 'faultlab' && Boolean(activeFaultSession && !activeFaultSession.submitted)) ||
              (id === 'progress' && Boolean(activeExam && !activeExam.result));
            return (
              <button
                key={id}
                onClick={() => setWorkspaceView(id)}
                aria-current={active ? 'page' : undefined}
                title={label}
                className={`relative flex shrink-0 items-center gap-1 rounded-sharp px-2 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-bench-accent text-white'
                    : 'text-bench-muted hover:text-bench-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{label}</span>
                {showDot && (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>

        {workspaceView === 'bench' && (
          <div className="flex shrink-0 items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
            {(
              [
                { id: '2d', label: '2D', icon: Cpu },
                { id: 'schematic', label: 'Schem', icon: GitBranch },
                { id: '3d', label: '3D', icon: Box },
              ] as { id: ViewMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setViewMode(id)}
                aria-pressed={viewMode === id}
                className={`flex items-center gap-1 rounded-sharp px-2 py-1 text-[11px] font-medium transition-colors ${
                  viewMode === id
                    ? 'bg-bench-elevated text-bench-ink'
                    : 'text-bench-muted hover:text-bench-ink'
                }`}
                title={`${label} View`}
              >
                <Icon className="h-3 w-3" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Bench Actions, Snapshot, Undo/Redo, Reset, Command Palette, Theme */}
      <div className="flex shrink-0 items-center gap-1">
        {workspaceView === 'bench' && (
          <>
            <button
              onClick={startReplicateMode}
              aria-pressed={workMode === 'replicate'}
              className={`hidden items-center gap-1 rounded-sharp border px-2 py-1.5 text-[11px] font-medium lg:flex ${
                workMode === 'replicate'
                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                  : 'border-bench-border bg-bench-panel text-bench-ink hover:border-bench-accent'
              }`}
              title="Replicate Mode: Guided hole-by-hole replication"
            >
              <span>Replicate</span>
            </button>

            <button
              onClick={runCheckMyWiring}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] font-medium text-bench-ink hover:border-bench-accent lg:flex"
              title="Check my wiring against the experiment reference netlist"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-bench-accent" />
              <span className="hidden xl:inline">Check Wiring</span>
            </button>

            <button
              onClick={runCheckCircuit}
              className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1.5 font-medium text-white hover:bg-bench-accent-hover"
              title="Analyze connections, polarity, and topology against CBIT experiment"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Check</span>
            </button>

            <button
              onClick={exportExamSheet}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] text-bench-ink hover:border-bench-accent xl:flex"
              title="Export printable CBIT Exam Sheet (HTML / Save as PDF)"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-bench-accent" />
              <span className="hidden 2xl:inline">Exam Sheet</span>
            </button>

            <button
              onClick={() => saveCircuitVersion(`Exp ${exp?.number ?? ''} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`)}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] text-bench-ink hover:border-bench-accent xl:flex"
              title="Capture circuit version snapshot for A/B comparison"
            >
              <Camera className="h-3.5 w-3.5 text-bench-accent" />
              <span>Snapshot</span>
            </button>

            <button
              onClick={cycleFlow}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent 2xl:flex"
              title="Toggle Conventional vs Electron current flow animation"
            >
              <Zap className="h-3 w-3 text-bench-amber" />
              {currentFlowMode === 'conventional' ? 'Conv' : currentFlowMode === 'electron' ? 'Elec' : 'Off'}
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
              className="hidden rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-danger sm:inline-flex"
              title="Clear Breadboard"
              aria-label="Clear Breadboard"
            >
              <Trash className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <button
          onClick={() => openTutorial(0)}
          className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-medium text-bench-ink hover:border-bench-accent"
          title="Open Step-by-Step Interactive Tutorial"
          aria-label="Open Tutorial"
        >
          <HelpCircle className="h-3.5 w-3.5 text-bench-accent" />
          <span className="hidden lg:inline">Tutorial</span>
        </button>

        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-mono text-[10px] text-bench-muted hover:text-bench-ink md:flex"
          title="Command Palette (Ctrl+K)"
          aria-label="Open Command Palette"
        >
          <Command className="h-3 w-3" />K
        </button>

        <button
          onClick={cycleTheme}
          className="rounded-sharp border border-bench-border p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
          title={`Theme: ${theme} (click to switch)`}
          aria-label={`Switch Theme (current: ${theme})`}
        >
          {theme === 'dark' ? (
            <Moon className="h-3.5 w-3.5" />
          ) : theme === 'light' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Monitor className="h-3.5 w-3.5" />
          )}
        </button>

        {workspaceView === 'bench' && (
          <button
            onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
            className="rounded-sharp p-1.5 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
            title="Toggle Right Sidebar"
            aria-label="Toggle Right Sidebar"
            aria-expanded={rightSidebarOpen}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </header>
  );
};
