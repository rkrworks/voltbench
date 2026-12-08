import React, { Suspense, lazy, useEffect } from 'react';
import { BreadboardCanvas } from './components/breadboard/BreadboardCanvas';
import { SchematicView } from './components/breadboard/SchematicView';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/modals/CommandPalette';
import { BottomPanel } from './components/panels/BottomPanel';
import { LeftSidebar } from './components/panels/LeftSidebar';
import { RightSidebar } from './components/panels/RightSidebar';
import { useLabStore } from './store/labStore';

const Breadboard3D = lazy(() => import('./components/three/Breadboard3D'));

export const App: React.FC = () => {
  const {
    theme,
    viewMode,
    leftSidebarOpen,
    rightSidebarOpen,
    toasts,
    dismissToast,
    selectedComponentId,
    selectedWireId,
    rotateComponent,
    removeComponent,
    removeWire,
    setActiveTool,
    cancelWire,
    undo,
    redo,
    setCommandPaletteOpen,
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

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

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
        cancelWire();
        setActiveTool('select');
        setCommandPaletteOpen(false);
        return;
      }
      if (e.key.toLowerCase() === 'v') {
        setActiveTool('select');
      } else if (e.key.toLowerCase() === 'w') {
        setActiveTool('wire');
      } else if (e.key.toLowerCase() === 'r' && selectedComponentId) {
        rotateComponent(selectedComponentId);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedComponentId) removeComponent(selectedComponentId);
        else if (selectedWireId) removeWire(selectedWireId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedComponentId,
    selectedWireId,
    rotateComponent,
    removeComponent,
    removeWire,
    setActiveTool,
    cancelWire,
    undo,
    redo,
    setCommandPaletteOpen,
  ]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-bench-bg text-bench-ink">
      <TopBar />

      {/* Main Engineering Multi-Panel Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {leftSidebarOpen && <LeftSidebar />}

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {viewMode === '2d' && <BreadboardCanvas />}
            {viewMode === 'schematic' && <SchematicView />}
            {viewMode === '3d' && (
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center font-mono text-xs text-bench-muted">
                    Loading 3D WebGL Breadboard Engine...
                  </div>
                }
              >
                <Breadboard3D />
              </Suspense>
            )}
          </div>
          <BottomPanel />
        </main>

        {rightSidebarOpen && <RightSidebar />}
      </div>

      {/* Subtle Virtual Simulation Disclaimer Status Strip */}
      <footer className="flex h-6 shrink-0 items-center justify-between border-t border-bench-border bg-bench-surface px-3 font-mono text-[10px] text-bench-muted">
        <span>
          VoltBench Virtual Electronics Lab • Chaitanya Bharathi Institute of Technology (A) R-26 ECE Curriculum
        </span>
        <span className="hidden sm:inline">
          Browser MNA/Transient Simulation — Virtual instruments are for educational use and do not replace physical lab safety verification.
        </span>
      </footer>

      <CommandPalette />

      {/* Toast Notifications */}
      <div className="pointer-events-none fixed bottom-9 right-4 z-50 flex flex-col gap-1.5">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto cursor-pointer rounded-sharp border px-3 py-2 text-xs shadow-lg ${
              t.type === 'success'
                ? 'border-emerald-500/50 bg-bench-surface text-emerald-400'
                : t.type === 'error'
                  ? 'border-red-500/50 bg-bench-surface text-red-400'
                  : t.type === 'warning'
                    ? 'border-amber-500/50 bg-bench-surface text-amber-400'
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
