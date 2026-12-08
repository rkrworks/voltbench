import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  Plus,
  Save,
  Search,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { COMPONENT_CATEGORIES, COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import { ComponentType } from '../../engine/types';
import { CHALLENGES } from '../../engine/verifier';
import { useLabStore } from '../../store/labStore';

export const LeftSidebar: React.FC = () => {
  const {
    leftTab,
    setLeftTab,
    activeExperimentId,
    activeAltPreset,
    selectExperiment,
    addComponent,
    savedCircuits,
    saveCurrentCircuit,
    loadSavedCircuit,
    deleteSavedCircuit,
    exportActiveCircuitJson,
    importCircuitJson,
    activeChallengeId,
    completedChallenges,
    startChallenge,
    activeExam,
    panelSizes,
    setPanelSizes,
    pushToast,
  } = useLabStore();

  const [search, setSearch] = useState('');
  const [compCategory, setCompCategory] = useState('all');
  const [saveName, setSaveName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const examLocked = Boolean(activeExam && !activeExam.result);

  const filteredComponents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(COMPONENT_LIBRARY).filter((c) => {
      const catOk = compCategory === 'all' || c.category === compCategory;
      const qOk =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.partNumbers?.some((p) => p.toLowerCase().includes(q)) ?? false);
      return catOk && qOk;
    });
  }, [search, compCategory]);

  const filteredExperiments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return EXPERIMENTS;
    return EXPERIMENTS.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.number.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    );
  }, [search]);

  const handleExportJson = () => {
    const json = exportActiveCircuitJson(saveName);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltbench-${activeExperimentId}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported circuit JSON file.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    importCircuitJson(text);
    e.target.value = '';
  };

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = panelSizes.leftWidth;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(210, Math.min(380, startW + (ev.clientX - startX)));
      setPanelSizes({ leftWidth: next });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside
      style={{ width: panelSizes.leftWidth }}
      className="relative flex h-full shrink-0 flex-col border-r border-bench-border bg-bench-surface"
      aria-label="Left Curriculum and Component Sidebar"
    >
      {/* Tab Bar */}
      <div role="tablist" className="grid grid-cols-3 border-b border-bench-border text-[11px] font-medium">
        <button
          role="tab"
          aria-selected={leftTab === 'experiments'}
          onClick={() => setLeftTab('experiments')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            leftTab === 'experiments'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Labs (13)
        </button>
        <button
          role="tab"
          aria-selected={leftTab === 'components'}
          onClick={() => setLeftTab('components')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            leftTab === 'components'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <Cpu className="h-3.5 w-3.5" />
          Parts
        </button>
        <button
          role="tab"
          aria-selected={leftTab === 'saved'}
          onClick={() => setLeftTab('saved')}
          className={`flex items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
            leftTab === 'saved'
              ? 'border-bench-accent text-bench-ink'
              : 'border-transparent text-bench-muted hover:text-bench-ink'
          }`}
        >
          <Trophy className="h-3.5 w-3.5" />
          Practice
        </button>
      </div>

      {/* Search Bar */}
      {leftTab !== 'saved' && (
        <div className="border-b border-bench-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-bench-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={leftTab === 'experiments' ? 'Filter 13 CBIT labs' : 'Search components'}
              placeholder={leftTab === 'experiments' ? 'Filter 13 CBIT labs...' : 'Search parts (741, BY127...)'}
              className="w-full rounded-sharp border border-bench-border bg-bench-panel py-1.5 pl-8 pr-2.5 text-xs text-bench-ink placeholder:text-bench-muted focus:border-bench-accent focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-2">
        {/* TAB 1: ALL 13 CBIT R-26 EXPERIMENTS */}
        {leftTab === 'experiments' && (
          <div className="space-y-1">
            {examLocked && (
              <div className="mb-2 rounded-sharp border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[10.5px] text-bench-amber">
                Practical Exam active — lab switching & presets locked.
              </div>
            )}
            {filteredExperiments.map((exp) => {
              const isActive = activeExperimentId === exp.id && !activeChallengeId;
              return (
                <div
                  key={exp.id}
                  className={`rounded-panel border transition-colors ${
                    isActive
                      ? 'border-bench-accent bg-bench-accent-soft'
                      : 'border-bench-border bg-bench-panel hover:border-bench-border-strong'
                  }`}
                >
                  <button
                    disabled={examLocked && !isActive}
                    onClick={() => selectExperiment(exp.id, true, false)}
                    className="w-full p-2 text-left disabled:opacity-60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold text-bench-accent">
                        EXP {exp.number}
                      </span>
                      <span className="rounded-sharp bg-bench-elevated px-1.5 py-0.5 text-[9px] text-bench-muted">
                        {exp.category}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium leading-snug text-bench-ink">
                      {exp.shortTitle}
                    </div>
                  </button>
                  {isActive && exp.altPreset && !examLocked && (
                    <div className="flex gap-1 border-t border-bench-border/70 px-2 py-1.5">
                      <button
                        onClick={() => selectExperiment(exp.id, true, false)}
                        className={`flex-1 rounded-sharp px-1.5 py-0.5 text-[10px] font-medium ${
                          !activeAltPreset
                            ? 'bg-bench-accent text-white'
                            : 'bg-bench-surface text-bench-muted hover:text-bench-ink'
                        }`}
                      >
                        Part A
                      </button>
                      <button
                        onClick={() => selectExperiment(exp.id, true, true)}
                        className={`flex-1 truncate rounded-sharp px-1.5 py-0.5 text-[10px] font-medium ${
                          activeAltPreset
                            ? 'bg-bench-accent text-white'
                            : 'bg-bench-surface text-bench-muted hover:text-bench-ink'
                        }`}
                        title={exp.altPresetName}
                      >
                        {exp.altPresetName ?? 'Part B'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: COMPONENT LIBRARY */}
        {leftTab === 'components' && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
              {COMPONENT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCompCategory(cat.id)}
                  className={`rounded-sharp border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    compCategory === cat.id
                      ? 'border-bench-accent bg-bench-accent text-white'
                      : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <p className="text-[10px] text-bench-muted">
              Drag onto breadboard or click <strong className="text-bench-ink">+</strong> to insert.
            </p>

            <div className="space-y-1">
              {filteredComponents.map((comp) => (
                <div
                  key={comp.type}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-voltbench-comp', comp.type);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="group flex items-start justify-between gap-2 rounded-panel border border-bench-border bg-bench-panel p-2 cursor-grab active:cursor-grabbing hover:border-bench-accent/60"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-bench-ink">
                      {comp.shortName}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] text-bench-muted">
                      {comp.partNumbers ? comp.partNumbers.join(' • ') : comp.description}
                    </div>
                  </div>
                  <button
                    onClick={() => addComponent(comp.type as ComponentType, 18, comp.isDip ? 4 : 2, true)}
                    className="shrink-0 rounded-sharp border border-bench-border bg-bench-surface p-1 text-bench-muted hover:border-bench-accent hover:text-bench-accent"
                    title={`Insert ${comp.shortName}`}
                    aria-label={`Insert ${comp.shortName}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: CHALLENGES, SAVED CIRCUITS & JSON IMPORT/EXPORT */}
        {leftTab === 'saved' && (
          <div className="space-y-4">
            {/* Challenges */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-bench-ink">
                <span className="flex items-center gap-1">
                  <Trophy className="h-3.5 w-3.5 text-bench-amber" />
                  Lab Challenges
                </span>
                <span className="font-mono text-[10px] text-bench-muted">
                  {completedChallenges.length}/{CHALLENGES.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {CHALLENGES.map((ch) => {
                  const done = completedChallenges.includes(ch.id);
                  const active = activeChallengeId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      onClick={() => startChallenge(ch.id)}
                      className={`w-full rounded-panel border p-2 text-left transition-colors ${
                        active
                          ? 'border-bench-amber bg-amber-500/10'
                          : 'border-bench-border bg-bench-panel hover:border-bench-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-bench-amber">
                          {ch.difficulty} • {ch.points} pts
                        </span>
                        {done && <CheckCircle2 className="h-3.5 w-3.5 text-bench-success" />}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-bench-ink">{ch.title}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Export / Import JSON Recovery */}
            <div className="border-t border-bench-border pt-3">
              <div className="mb-1.5 text-[11px] font-semibold text-bench-ink">Circuit Backup (JSON)</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={handleExportJson}
                  className="flex items-center justify-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] font-medium text-bench-ink hover:border-bench-accent"
                >
                  <Download className="h-3.5 w-3.5 text-bench-accent" />
                  Export
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 text-[11px] font-medium text-bench-ink hover:border-bench-accent"
                >
                  <Upload className="h-3.5 w-3.5 text-bench-accent" />
                  Import
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
            </div>

            {/* Save / Load Local Circuits */}
            <div className="border-t border-bench-border pt-3">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-bench-ink">
                <FolderOpen className="h-3.5 w-3.5 text-bench-accent" />
                Saved Circuits
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  aria-label="Circuit name to save"
                  placeholder="Circuit name..."
                  className="min-w-0 flex-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs text-bench-ink placeholder:text-bench-muted"
                />
                <button
                  onClick={() => {
                    saveCurrentCircuit(saveName);
                    setSaveName('');
                  }}
                  className="rounded-sharp bg-bench-accent px-2 py-1 text-white hover:bg-bench-accent-hover"
                  title="Save current breadboard"
                  aria-label="Save current breadboard"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 space-y-1">
                {savedCircuits.length === 0 ? (
                  <p className="text-[11px] text-bench-muted">No saved circuits yet.</p>
                ) : (
                  savedCircuits.map((sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5"
                    >
                      <button
                        onClick={() => loadSavedCircuit(sc.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-medium text-bench-ink">{sc.name}</div>
                        <div className="text-[10px] text-bench-muted">{sc.savedAt}</div>
                      </button>
                      <button
                        onClick={() => deleteSavedCircuit(sc.id)}
                        className="p-1 text-bench-muted hover:text-bench-danger"
                        aria-label="Delete saved circuit"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Resize Handle */}
      <div
        onPointerDown={startResize}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize left sidebar"
        className="absolute right-0 top-0 bottom-0 z-20 w-1 cursor-col-resize hover:bg-bench-accent/50"
      />
    </aside>
  );
};
