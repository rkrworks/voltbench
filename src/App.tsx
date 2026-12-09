import React, { Suspense, lazy, useEffect } from 'react';
import { BreadboardCanvas } from './components/breadboard/BreadboardCanvas';
import { SchematicView } from './components/breadboard/SchematicView';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/modals/CommandPalette';
import { TutorialModal } from './components/modals/TutorialModal';
import { BottomPanel } from './components/panels/BottomPanel';
import { LeftSidebar } from './components/panels/LeftSidebar';
import { RightSidebar } from './components/panels/RightSidebar';
import { useLabStore } from './store/labStore';

const Breadboard3D = lazy(() => import('./components/three/Breadboard3D'));
const LabNotebookView = lazy(() =>
  import('./components/features/LabNotebookView').then((m) => ({ default: m.LabNotebookView }))
);
const FaultLabView = lazy(() =>
  import('./components/features/FaultLabView').then((m) => ({ default: m.FaultLabView }))
);
const CharacteristicExplorerView = lazy(() =>
  import('./components/features/CharacteristicExplorerView').then((m) => ({
    default: m.CharacteristicExplorerView,
  }))
);
const ComparisonView = lazy(() =>
  import('./components/features/ComparisonView').then((m) => ({ default: m.ComparisonView }))
);
const ProgressDashboardView = lazy(() =>
  import('./components/features/ProgressDashboardView').then((m) => ({
    default: m.ProgressDashboardView,
  }))
);

export const App: React.FC = () => {
  const {
    theme,
    workspaceView,
    viewMode,
    leftSidebarOpen,
    rightSidebarOpen,
    setLeftSidebarOpen,
    setRightSidebarOpen,
    toasts,
    dismissToast,
    selectedComponentId,
    selectedWireId,
    rotateComponent,
    removeComponent,
    removeWire,
    setActiveTool,
    cancelWire,
    cancelComponentDrag,
    undo,
    redo,
    setCommandPaletteOpen,
    tutorialOpen,
    recordStudySeconds,
  } = useLabStore();

  // Sync light / dark / system theme onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // Auto-collapse sidebars on compact tablet viewports (< 1024px) on mount so breadboard stays center stage
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setLeftSidebarOpen(false);
      setRightSidebarOpen(false);
    }
  }, [setLeftSidebarOpen, setRightSidebarOpen]);

  // Track active study time every 30s while document is visible
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        recordStudySeconds(30);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [recordStudySeconds]);

  // Global keyboard shortcuts with safe input/editable guards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'OPTION' ||
        target?.isContentEditable
      ) {
        if (e.key === 'Escape') {
          target?.blur();
          setCommandPaletteOpen(false);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Escape') {
        cancelComponentDrag();
        cancelWire();
        setActiveTool('select');
        setCommandPaletteOpen(false);
        return;
      }

      // Single-letter shortcuts only when no modifier keys are pressed and on Bench view
      if (e.ctrlKey || e.metaKey || e.altKey || workspaceView !== 'bench' || tutorialOpen) return;

      if (e.key.toLowerCase() === 'v') {
        setActiveTool('select');
      } else if (e.key.toLowerCase() === 'w') {
        setActiveTool('wire');
      } else if (e.key.toLowerCase() === 'r' && selectedComponentId) {
        rotateComponent(selectedComponentId);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (tag === 'BUTTON' || tag === 'A') return;
        if (selectedComponentId) {
          e.preventDefault();
          removeComponent(selectedComponentId);
        } else if (selectedWireId) {
          e.preventDefault();
          removeWire(selectedWireId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    workspaceView,
    selectedComponentId,
    selectedWireId,
    rotateComponent,
    removeComponent,
    removeWire,
    setActiveTool,
    cancelWire,
    cancelComponentDrag,
    undo,
    redo,
    setCommandPaletteOpen,
    tutorialOpen,
  ]);

  const loadingFallback = (label: string) => (
    <div className="flex h-full items-center justify-center font-mono text-xs text-bench-muted">
      {label}
    </div>
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-bench-bg text-bench-ink">
      <a href="#main-workspace" className="skip-link">
        Skip to workspace
      </a>

      <TopBar />

      {/* Main Engineering Multi-Panel Workspace (responsive drawers on mobile/tablet < 1024px) */}
      <div id="main-workspace" className="relative flex min-h-0 flex-1 overflow-hidden">
        {workspaceView === 'bench' ? (
          <>
            {leftSidebarOpen && (
              <>
                <div
                  className="fixed inset-0 top-12 z-30 bg-black/40 lg:hidden"
                  onClick={() => setLeftSidebarOpen(false)}
                />
                <div className="fixed inset-y-12 left-0 z-40 flex max-w-[85vw] shadow-2xl lg:static lg:z-auto lg:shadow-none">
                  <LeftSidebar />
                </div>
              </>
            )}

            <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <div className="relative min-h-0 flex-1 overflow-hidden">
                {viewMode === '2d' && <BreadboardCanvas />}
                {viewMode === 'schematic' && <SchematicView />}
                {viewMode === '3d' && (
                  <Suspense fallback={loadingFallback('Loading 3D WebGL Breadboard Engine...')}>
                    <Breadboard3D />
                  </Suspense>
                )}
              </div>
              <BottomPanel />
            </main>

            {rightSidebarOpen && (
              <>
                <div
                  className="fixed inset-0 top-12 z-30 bg-black/40 lg:hidden"
                  onClick={() => setRightSidebarOpen(false)}
                />
                <div className="fixed inset-y-12 right-0 z-40 flex max-w-[90vw] shadow-2xl lg:static lg:z-auto lg:shadow-none">
                  <RightSidebar />
                </div>
              </>
            )}
          </>
        ) : (
          <main className="min-w-0 flex-1 overflow-hidden">
            <Suspense fallback={loadingFallback('Loading VoltBench Module...')}>
              {workspaceView === 'notebook' && <LabNotebookView />}
              {workspaceView === 'faultlab' && <FaultLabView />}
              {workspaceView === 'explorer' && <CharacteristicExplorerView />}
              {workspaceView === 'compare' && <ComparisonView />}
              {workspaceView === 'progress' && <ProgressDashboardView />}
            </Suspense>
          </main>
        )}
      </div>

      {/* Subtle Virtual Simulation Disclaimer Status Strip */}
      <footer className="no-print flex h-6 shrink-0 items-center justify-between border-t border-bench-border bg-bench-surface px-3 font-mono text-[10px] text-bench-muted">
        <span className="truncate">
          VoltBench Virtual Electronics Lab • CBIT (A) R-26 ECE Curriculum
        </span>
        <span className="hidden truncate sm:inline">
          Browser MNA/Transient Simulation — Virtual instruments are for educational use and do not replace physical lab safety verification.
        </span>
      </footer>

      <CommandPalette />
      <TutorialModal />

      {/* Toast Notifications */}
      <div
        role="status"
        aria-live="polite"
        className="no-print pointer-events-none fixed bottom-9 right-4 z-50 flex flex-col gap-1.5"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto cursor-pointer rounded-sharp border px-3 py-2 text-xs shadow-lg ${
              t.type === 'success'
                ? 'border-emerald-500/50 bg-bench-surface text-bench-success'
                : t.type === 'error'
                  ? 'border-red-500/50 bg-bench-surface text-bench-danger'
                  : t.type === 'warning'
                    ? 'border-amber-500/50 bg-bench-surface text-bench-amber'
                    : 'border-bench-accent/50 bg-bench-surface text-bench-ink'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
