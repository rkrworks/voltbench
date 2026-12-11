import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BreadboardCanvas } from './components/breadboard/BreadboardCanvas';
import { SchematicView } from './components/breadboard/SchematicView';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/modals/CommandPalette';
import { ShareProjectModal } from './components/modals/ShareProjectModal';
import { TutorialModal } from './components/modals/TutorialModal';
import { BottomPanel } from './components/panels/BottomPanel';
import { LeftSidebar } from './components/panels/LeftSidebar';
import { RightSidebar } from './components/panels/RightSidebar';
import { useLabStore } from './store/labStore';

const Breadboard3D = lazy(() => import('./components/three/Breadboard3D'));
const LearnToBuildView = lazy(() =>
  import('./components/features/LearnToBuildView').then((m) => ({ default: m.LearnToBuildView }))
);
const GraphStudioView = lazy(() =>
  import('./components/features/GraphStudioView').then((m) => ({ default: m.GraphStudioView }))
);
const CircuitQuestView = lazy(() =>
  import('./components/features/CircuitQuestView').then((m) => ({ default: m.CircuitQuestView }))
);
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
    copySelectedComponent,
    pasteComponent,
    removeComponent,
    removeWire,
    setActiveTool,
    cancelWire,
    cancelComponentDrag,
    cancelWireRouteDrag,
    undo,
    redo,
    setCommandPaletteOpen,
    tutorialOpen,
    sharedPreviewProject,
    cloneSharedPreview,
    dismissSharedPreview,
    autosaveDraft,
    restoreAutosaveDraft,
    discardAutosaveDraft,
    recordStudySeconds,
  } = useLabStore();

  const [shareModalOpen, setShareModalOpen] = useState(false);

  // Sync light / dark / system theme onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', dark ? '#0c1017' : '#f3f3ee');
      }
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // Auto-collapse sidebars on compact tablet viewports (< 1024px) on mount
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
          setShareModalOpen(false);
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && workspaceView === 'bench') {
        if (selectedComponentId) {
          copySelectedComponent();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && workspaceView === 'bench') {
        e.preventDefault();
        pasteComponent();
        return;
      }
      if (e.key === 'Escape') {
        cancelComponentDrag();
        cancelWireRouteDrag();
        cancelWire();
        setActiveTool('select');
        setCommandPaletteOpen(false);
        setShareModalOpen(false);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey || workspaceView !== 'bench' || tutorialOpen || shareModalOpen) return;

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
    copySelectedComponent,
    pasteComponent,
    removeComponent,
    removeWire,
    setActiveTool,
    cancelWire,
    cancelComponentDrag,
    cancelWireRouteDrag,
    undo,
    redo,
    setCommandPaletteOpen,
    tutorialOpen,
    shareModalOpen,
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

      <TopBar onOpenShare={() => setShareModalOpen(true)} />

      {/* Shared Project Read-Only Preview Banner */}
      {sharedPreviewProject && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-accent/40 bg-bench-accent-soft px-4 py-1.5 text-xs">
          <div>
            <strong className="text-bench-ink">Shared Preview:</strong>{' '}
            <span>{sharedPreviewProject.metadata.title}</span> by{' '}
            <span className="font-mono">{sharedPreviewProject.metadata.author}</span> (
            {sharedPreviewProject.components.length} parts, {sharedPreviewProject.wires.length} wires)
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={cloneSharedPreview}
              className="rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-bench-accent-hover"
            >
              Clone Into Workspace
            </button>
            <button
              onClick={dismissSharedPreview}
              className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-[11px] text-bench-muted hover:text-bench-ink"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Optional Autosave Recovery Banner */}
      {!sharedPreviewProject && autosaveDraft && autosaveDraft.components.length > 0 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-bench-border bg-bench-panel px-4 py-1 text-[11px]">
          <span className="text-bench-muted">
            Recovered previous session draft ({autosaveDraft.components.length} parts,{' '}
            {autosaveDraft.wires.length} wires, saved {new Date(autosaveDraft.savedAt).toLocaleTimeString()}).
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={restoreAutosaveDraft}
              className="font-semibold text-bench-accent hover:underline"
            >
              Restore Draft
            </button>
            <button
              onClick={discardAutosaveDraft}
              className="text-bench-muted hover:text-bench-ink"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Engineering Multi-Panel Workspace */}
      <div id="main-workspace" className="relative flex min-h-0 flex-1 overflow-hidden">
        {workspaceView === 'bench' ? (
          <>
            {leftSidebarOpen && (
              <>
                <div
                  className="fixed inset-0 top-14 z-30 bg-black/40 lg:hidden"
                  onClick={() => setLeftSidebarOpen(false)}
                />
                <div className="fixed inset-y-14 left-0 z-40 flex max-w-[85vw] shadow-2xl lg:static lg:z-auto lg:shadow-none">
                  <LeftSidebar />
                </div>
              </>
            )}

            <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <div className="relative min-h-0 flex-1 overflow-hidden">
                {viewMode === '3d' && (
                  <Suspense fallback={loadingFallback('Loading 3D WebGL Breadboard Workbench...')}>
                    <Breadboard3D />
                  </Suspense>
                )}
                {viewMode === '2d' && <BreadboardCanvas />}
                {viewMode === 'schematic' && <SchematicView />}
              </div>
              <BottomPanel />
            </main>

            {rightSidebarOpen && (
              <>
                <div
                  className="fixed inset-0 top-14 z-30 bg-black/40 lg:hidden"
                  onClick={() => setRightSidebarOpen(false)}
                />
                <div className="fixed inset-y-14 right-0 z-40 flex max-w-[90vw] shadow-2xl lg:static lg:z-auto lg:shadow-none">
                  <RightSidebar />
                </div>
              </>
            )}
          </>
        ) : (
          <main className="min-w-0 flex-1 overflow-hidden">
            <Suspense fallback={loadingFallback('Loading VoltBench Workspace...')}>
              {workspaceView === 'learntobuild' && <LearnToBuildView />}
              {workspaceView === 'graphs' && <GraphStudioView />}
              {workspaceView === 'quests' && <CircuitQuestView />}
              {workspaceView === 'notebook' && <LabNotebookView />}
              {workspaceView === 'faultlab' && <FaultLabView />}
              {workspaceView === 'explorer' && <CharacteristicExplorerView />}
              {workspaceView === 'compare' && <ComparisonView />}
              {workspaceView === 'progress' && <ProgressDashboardView />}
            </Suspense>
          </main>
        )}
      </div>

      <footer className="no-print flex h-6 shrink-0 items-center justify-between border-t border-bench-border bg-bench-surface px-3 font-mono text-[10px] text-bench-muted">
        <span className="truncate">
          VoltBench Virtual Electronics Lab • CBIT (A) R-26 & Circuit Studio
        </span>
        <span className="hidden truncate sm:inline">
          Browser MNA/Transient Simulation — Virtual instruments are for educational use and do not replace physical lab safety verification.
        </span>
      </footer>

      <CommandPalette />
      <TutorialModal />
      <ShareProjectModal open={shareModalOpen} onClose={() => setShareModalOpen(false)} />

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
