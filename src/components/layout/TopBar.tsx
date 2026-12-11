import React, { useState } from 'react';
import {
  BarChart3,
  BookText,
  Box,
  Bug,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Command,
  Compass,
  Cpu,
  FileSpreadsheet,
  GitBranch,
  GitCompare,
  GraduationCap,
  HelpCircle,
  LineChart,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Share2,
  Sun,
  Target,
  Trash,
  Undo2,
} from 'lucide-react';
import { EXPERIMENTS } from '../../data/experiments';
import { ThemeMode, ViewMode } from '../../engine/types';
import { useLabStore, WorkspaceView } from '../../store/labStore';

const PRIMARY_WORKSPACES: {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'bench', label: 'Studio', icon: Cpu },
  { id: 'learntobuild', label: 'Learn', icon: Compass },
  { id: 'graphs', label: 'Graphs', icon: BarChart3 },
  { id: 'quests', label: 'Quests', icon: Target },
];

const LAB_MODULE_WORKSPACES: {
  id: WorkspaceView;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'notebook', label: 'Lab Notebook', subtitle: 'Tables, Calculations & PDF', icon: BookText },
  { id: 'faultlab', label: 'Fault Lab', subtitle: 'Troubleshooting Exam', icon: Bug },
  { id: 'explorer', label: 'Char. Explorer', subtitle: 'Device I-V Sandbox', icon: LineChart },
  { id: 'compare', label: 'A/B Compare', subtitle: 'Snapshots & Timeline', icon: GitCompare },
  { id: 'progress', label: 'Progress & Exam', subtitle: 'Quizzes & Practical', icon: GraduationCap },
];

interface TopBarProps {
  onOpenShare: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenShare }) => {
  const {
    theme,
    setTheme,
    workspaceView,
    setWorkspaceView,
    viewMode,
    setViewMode,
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
    focusedMode,
    setFocusedMode,
    setCommandPaletteOpen,
    openTutorial,
    activeFaultSession,
    activeExam,
  } = useLabStore();

  const [modulesOpen, setModulesOpen] = useState(false);
  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
  const isModuleActive = LAB_MODULE_WORKSPACES.some((m) => m.id === workspaceView);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  return (
    <header className="no-print relative flex min-h-[56px] shrink-0 items-center justify-between gap-2 border-b border-bench-border bg-bench-surface/95 px-3 py-1.5 text-xs backdrop-blur-sm">
      {/* Left: Sidebar Toggle + Brand Logo & Author Credit + Workspace Navigation + View Mode Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        {workspaceView === 'bench' && (
          <button
            onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
            className="rounded-sharp border border-transparent p-1.5 text-bench-muted transition-all hover:border-bench-border hover:bg-bench-elevated hover:text-bench-ink active:scale-95"
            title="Toggle Left Sidebar"
            aria-label="Toggle Left Sidebar"
            aria-expanded={leftSidebarOpen}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}

        <div className="flex shrink-0 flex-col justify-center pr-1">
          <div className="flex items-center gap-2">
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect width="24" height="24" rx="5" fill="var(--elevated)" stroke="var(--border-strong)" />
              <path
                d="M4.5 12h3.2l2.1-5.2 3.8 10.4L15.8 12h3.7"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="text-[13px] font-semibold tracking-tight text-bench-ink">VoltBench</span>
              <span className="hidden rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5 font-mono text-[9px] font-medium text-bench-muted lg:inline-block">
                {workMode === 'independent' ? 'CIRCUIT STUDIO' : `CBIT R-26 • EXP ${exp?.number ?? ''}`}
              </span>
            </div>
          </div>
          <div className="mt-0.5 flex flex-col text-[9.5px] leading-[1.2] text-bench-muted">
            <span className="font-medium text-bench-ink/85">
              Built by Kaushik Ram Ravuru IT-1 160126737129
            </span>
            <span>
              <a
                href="mailto:kaushikramcbit@gmail.com"
                className="font-mono text-bench-accent underline decoration-bench-border-strong underline-offset-2 transition-colors hover:text-bench-accent-hover"
              >
                kaushikramcbit@gmail.com
              </a>{' '}
              for any queries
            </span>
          </div>
        </div>

        {/* Primary Workspace Switcher */}
        <nav aria-label="Primary Workspaces" className="ml-1 flex items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
          {PRIMARY_WORKSPACES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setWorkspaceView(id)}
              aria-current={workspaceView === id ? 'page' : undefined}
              title={label}
              className={`flex items-center gap-1 rounded-sharp px-2 py-1 text-[11px] font-medium transition-colors ${
                workspaceView === id
                  ? 'bg-bench-accent text-white'
                  : 'text-bench-muted hover:text-bench-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}

          {/* Lab Modules Dropdown */}
          <div className="relative">
            <button
              onClick={() => setModulesOpen(!modulesOpen)}
              aria-expanded={modulesOpen}
              className={`flex items-center gap-1 rounded-sharp px-2 py-1 text-[11px] font-medium transition-colors ${
                isModuleActive ? 'bg-bench-accent text-white' : 'text-bench-muted hover:text-bench-ink'
              }`}
            >
              <span className="hidden sm:inline">Labs & Tools</span>
              <ChevronDown className="h-3 w-3" />
              {(Boolean(activeFaultSession && !activeFaultSession.submitted) || Boolean(activeExam && !activeExam.result)) && (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
            </button>
            {modulesOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setModulesOpen(false)} />
                <div className="absolute left-0 top-full z-50 mt-1 w-56 rounded-panel border border-bench-border-strong bg-bench-surface p-1 shadow-xl">
                  {LAB_MODULE_WORKSPACES.map(({ id, label, subtitle, icon: Icon }) => (
                    <button
                      key={id}
                      onClick={() => {
                        setWorkspaceView(id);
                        setModulesOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 rounded-sharp px-2.5 py-2 text-left transition-colors ${
                        workspaceView === id
                          ? 'bg-bench-accent-soft text-bench-accent'
                          : 'text-bench-ink hover:bg-bench-elevated'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <div>
                        <div className="text-[11px] font-semibold">{label}</div>
                        <div className="text-[10px] text-bench-muted">{subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </nav>

        {/* 3D-First View Switcher */}
        {workspaceView === 'bench' && (
          <div className="flex shrink-0 items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
            {(
              [
                { id: '3d', label: '3D', icon: Box },
                { id: 'schematic', label: 'Schem', icon: GitBranch },
                { id: '2d', label: '2D', icon: Cpu },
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

      {/* Right: Workbench Actions, Share, Tutorial, Focus, Undo/Redo, Reset, Theme */}
      <div className="flex shrink-0 items-center gap-1">
        {workspaceView === 'bench' && (
          <>
            <button
              onClick={startReplicateMode}
              aria-pressed={workMode === 'replicate'}
              className={`hidden items-center gap-1 rounded-sharp border px-2 py-1.5 text-[11px] font-medium xl:flex ${
                workMode === 'replicate'
                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                  : 'border-bench-border bg-bench-panel text-bench-ink hover:border-bench-accent'
              }`}
              title="Replicate Mode: Hole-by-hole exam preparation"
            >
              <span>Replicate</span>
            </button>

            <button
              onClick={runCheckMyWiring}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] font-medium text-bench-ink hover:border-bench-accent 2xl:flex"
              title="Compare your wiring against the reference netlist"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-bench-accent" />
              <span>Wiring Diff</span>
            </button>

            <button
              onClick={runCheckCircuit}
              className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1.5 font-medium text-white hover:bg-bench-accent-hover"
              title="Verify connections, polarity, and topology"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Check</span>
            </button>

            <button
              onClick={exportExamSheet}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel p-1.5 text-bench-ink hover:border-bench-accent 2xl:flex"
              title="Export Printable Exam Sheet"
              aria-label="Export Exam Sheet"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-bench-accent" />
            </button>

            <button
              onClick={() => saveCircuitVersion(`Exp ${exp?.number ?? ''} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`)}
              className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel p-1.5 text-bench-ink hover:border-bench-accent 2xl:flex"
              title="Capture A/B Snapshot"
              aria-label="Capture Snapshot"
            >
              <Camera className="h-3.5 w-3.5 text-bench-accent" />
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

            <button
              onClick={() => setFocusedMode(!focusedMode)}
              className={`hidden rounded-sharp border p-1.5 lg:inline-flex ${
                focusedMode
                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                  : 'border-bench-border text-bench-muted hover:text-bench-ink'
              }`}
              title={focusedMode ? 'Exit Focused 3D Workbench' : 'Focused 3D Workbench Mode'}
              aria-label="Toggle Focused Mode"
            >
              {focusedMode ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
            </button>
          </>
        )}

        <button
          onClick={onOpenShare}
          className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-medium text-bench-ink hover:border-bench-accent md:flex"
          title="Share or Import Circuit Project"
          aria-label="Share Circuit"
        >
          <Share2 className="h-3.5 w-3.5 text-bench-accent" />
          <span className="hidden xl:inline">Share</span>
        </button>

        <button
          onClick={() => openTutorial(0)}
          className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel p-1.5 font-medium text-bench-ink hover:border-bench-accent"
          title="Interactive Guide / Tutorial"
          aria-label="Open Tutorial"
        >
          <HelpCircle className="h-3.5 w-3.5 text-bench-accent" />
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
