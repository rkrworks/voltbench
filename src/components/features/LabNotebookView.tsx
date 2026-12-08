import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  FolderClock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { EXPERIMENTS } from '../../data/experiments';
import { formatCurrent } from '../../engine/colorCode';
import {
  computeNotebookCalculations,
  formatComponentSummaryValue,
} from '../../engine/notebook';
import { verifyExperimentCircuit } from '../../engine/verifier';
import { useLabStore } from '../../store/labStore';

export const LabNotebookView: React.FC = () => {
  const {
    activeExperimentId,
    components,
    wires,
    psu,
    fg,
    dmm,
    scope,
    simulation,
    observations,
    notebookNotes,
    notebookSessions,
    setNotebookNote,
    saveNotebookSession,
    restoreNotebookSession,
    deleteNotebookSession,
    updateObservationCell,
    recordCurrentObservation,
    runAutoSweep,
    pushToast,
  } = useLabStore();

  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId) ?? EXPERIMENTS[0];
  const rows = observations[exp.id] ?? [];
  const tableSpec = exp.observationTables[0];
  const note = notebookNotes[exp.id] ?? {
    studentName: '',
    rollNumber: '',
    notes: '',
    customResult: exp.resultTemplate,
  };

  const [sessionTitle, setSessionTitle] = useState('');

  const verification = useMemo(
    () => verifyExperimentCircuit(exp, components, wires, simulation),
    [exp, components, wires, simulation]
  );

  const calculations = useMemo(
    () => computeNotebookCalculations(exp, rows, simulation),
    [exp, rows, simulation]
  );

  const exportCsv = () => {
    if (!tableSpec || rows.length === 0) {
      pushToast('warning', 'Record observations before exporting CSV.');
      return;
    }
    const header = tableSpec.columns.map((c) => `"${c.label}${c.unit ? ` (${c.unit})` : ''}"`).join(',');
    const body = rows
      .map((r) => tableSpec.columns.map((c) => `"${r.values[c.key] ?? ''}"`).join(','))
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltbench-exp${exp.number}-notebook.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported observation table to CSV.');
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const renderNotebookGraph = () => {
    if (!tableSpec?.xAxisKey || !tableSpec?.yAxisKeys || rows.length < 2) return null;
    const xKey = tableSpec.xAxisKey;
    const yKeys = tableSpec.yAxisKeys;
    const ptsBySeries = yKeys.map((yk) =>
      rows
        .map((r) => ({ x: Number(r.values[xKey]), y: Number(r.values[yk]) }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    );
    const allPts = ptsBySeries.flat();
    if (allPts.length < 2) return null;

    const minX = Math.min(...allPts.map((p) => p.x));
    const maxX = Math.max(...allPts.map((p) => p.x));
    const minY = Math.min(0, ...allPts.map((p) => p.y));
    const maxY = Math.max(...allPts.map((p) => p.y));
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const W = 560;
    const H = 190;
    const pad = { l: 50, r: 18, t: 14, b: 32 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const sx = (x: number) => pad.l + ((x - minX) / spanX) * plotW;
    const sy = (y: number) => pad.t + plotH - ((y - minY) / spanY) * plotH;
    const colors = ['#0f766e', '#b45309', '#2563eb'];

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-2xl rounded-sharp border border-bench-border bg-bench-panel">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = pad.t + f * plotH;
          return (
            <g key={`gy-${f}`}>
              <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="var(--border)" />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize={8.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                {(maxY - f * spanY).toFixed(1)}
              </text>
            </g>
          );
        })}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const x = pad.l + f * plotW;
          return (
            <g key={`gx-${f}`}>
              <line x1={x} y1={pad.t} x2={x} y2={H - pad.b} stroke="var(--border)" />
              <text x={x} y={H - pad.b + 12} textAnchor="middle" fontSize={8.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                {(minX + f * spanX).toFixed(1)}
              </text>
            </g>
          );
        })}
        <text x={pad.l + plotW / 2} y={H - 5} textAnchor="middle" fontSize={9.5} fill="var(--ink)" fontWeight={600}>
          {tableSpec.xLabel}
        </text>
        <text
          x={13}
          y={pad.t + plotH / 2}
          textAnchor="middle"
          fontSize={9.5}
          fill="var(--ink)"
          fontWeight={600}
          transform={`rotate(-90 13 ${pad.t + plotH / 2})`}
        >
          {tableSpec.yLabel}
        </text>
        {ptsBySeries.map((pts, idx) => {
          const col = colors[idx % colors.length];
          const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ');
          return (
            <g key={yKeys[idx]}>
              <path d={d} fill="none" stroke={col} strokeWidth={2} />
              {pts.map((p, i) => (
                <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={col} />
              ))}
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="flex h-full overflow-hidden bg-bench-bg">
      {/* Left: Saved Sessions Drawer */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-bench-border bg-bench-surface md:flex">
        <div className="border-b border-bench-border p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-bench-ink">
            <FolderClock className="h-4 w-4 text-bench-accent" />
            Notebook Sessions
          </div>
          <p className="mt-0.5 text-[11px] text-bench-muted">
            Save & restore complete experiment records locally.
          </p>
          <div className="mt-2 flex gap-1">
            <input
              type="text"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder={`Exp ${exp.number} Session...`}
              aria-label="Notebook session title"
              className="min-w-0 flex-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs text-bench-ink"
            />
            <button
              onClick={() => {
                saveNotebookSession(sessionTitle);
                setSessionTitle('');
              }}
              className="rounded-sharp bg-bench-accent px-2 py-1 text-white hover:bg-bench-accent-hover"
              title="Save Notebook Session"
              aria-label="Save Notebook Session"
            >
              <Save className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {notebookSessions.length === 0 ? (
            <div className="p-3 text-center text-[11px] text-bench-muted">
              No saved sessions yet. Save your current observations and notes anytime.
            </div>
          ) : (
            notebookSessions.map((sess) => (
              <div
                key={sess.id}
                className="rounded-panel border border-bench-border bg-bench-panel p-2 text-xs"
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-bench-ink">{sess.title}</div>
                    <div className="font-mono text-[10px] text-bench-muted">
                      {new Date(sess.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => deleteNotebookSession(sess.id)}
                    className="p-1 text-bench-muted hover:text-bench-danger"
                    aria-label="Delete notebook session"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-bench-muted">
                  <span>{sess.observations.length} readings</span>
                  <button
                    onClick={() => restoreNotebookSession(sess.id)}
                    className="flex items-center gap-1 font-medium text-bench-accent hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Academic Laboratory Report Sheet */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="print-report mx-auto max-w-4xl space-y-5 rounded-frame border border-bench-border bg-bench-surface p-5 sm:p-7 shadow-sm">
          {/* Action Toolbar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-bench-border pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-bench-accent" />
              <span className="text-xs font-semibold text-bench-ink">
                Intelligent Virtual Lab Notebook
              </span>
              <span className="rounded-sharp bg-bench-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-bench-accent">
                SIMULATED DATA CLEARLY MARKED
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={recordCurrentObservation}
                className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1 text-xs font-medium text-bench-ink hover:border-bench-accent"
              >
                <Plus className="h-3.5 w-3.5 text-bench-accent" />
                Capture Reading
              </button>
              <button
                onClick={runAutoSweep}
                className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1 text-xs font-medium text-bench-ink hover:border-bench-accent"
              >
                Auto-Sweep
              </button>
              <button
                onClick={() => saveNotebookSession()}
                className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1 text-xs font-medium text-bench-ink hover:border-bench-accent md:hidden"
              >
                <Save className="h-3.5 w-3.5 text-bench-accent" />
                Save Session
              </button>
              <button
                onClick={exportCsv}
                className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1 text-xs font-medium text-bench-ink hover:border-bench-accent"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                onClick={handlePrintPdf}
                className="flex items-center gap-1.5 rounded-sharp bg-bench-accent px-3 py-1 text-xs font-semibold text-white hover:bg-bench-accent-hover"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF Report
              </button>
            </div>
          </div>

          {/* Academic Header */}
          <header className="print-avoid-break border-b border-bench-border pb-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-bench-accent">
                  CBIT (A) • Department of ECE • R-26 Basic Electronics Lab
                </div>
                <h1 className="mt-1 text-lg font-bold text-bench-ink">
                  Experiment {exp.number}: {exp.title}
                </h1>
                <p className="mt-0.5 font-mono text-[11px] text-bench-muted">
                  Session Date: {new Date().toLocaleDateString()} • Source Manual: {exp.sourcePages} • Readings: SIMULATED (Browser MNA Engine)
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="block">
                  <span className="text-[10px] text-bench-muted">Student Name</span>
                  <input
                    type="text"
                    value={note.studentName}
                    onChange={(e) => setNotebookNote(exp.id, { studentName: e.target.value })}
                    placeholder="Enter name..."
                    className="mt-0.5 w-36 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs text-bench-ink"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-bench-muted">Roll Number</span>
                  <input
                    type="text"
                    value={note.rollNumber}
                    onChange={(e) => setNotebookNote(exp.id, { rollNumber: e.target.value })}
                    placeholder="1601-24-..."
                    className="mt-0.5 w-32 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 font-mono text-xs text-bench-ink"
                  />
                </label>
              </div>
            </div>
          </header>

          {/* Aim & Apparatus */}
          <section className="print-avoid-break grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div className="rounded-panel border border-bench-border bg-bench-panel p-3">
              <h2 className="font-semibold text-bench-ink">1. Aim</h2>
              <p className="mt-1 leading-relaxed text-bench-muted">{exp.aim}</p>
            </div>
            <div className="rounded-panel border border-bench-border bg-bench-panel p-3">
              <h2 className="font-semibold text-bench-ink">2. Apparatus Required</h2>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-bench-muted">
                {exp.apparatus.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Circuit Configuration, Verification & Instrument Snapshot */}
          <section className="print-avoid-break space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-bench-ink">3. Breadboard Circuit & Live Instrument Telemetry [SIMULATED]</h2>
              <span
                className={`inline-flex items-center gap-1 rounded-sharp px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                  verification.passed
                    ? 'bg-emerald-500/15 text-bench-success'
                    : 'bg-red-500/15 text-bench-danger'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                Verification: {verification.passed ? 'PASSED' : 'ATTENTION'} ({verification.score}/100)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px]">
              <div className="rounded-sharp border border-bench-border bg-bench-panel p-2">
                <div className="text-[10px] text-bench-muted">DMM ({dmm.mode}) [SIM]</div>
                <div className="mt-0.5 font-semibold text-bench-ink">{simulation.dmm.display}</div>
              </div>
              <div className="rounded-sharp border border-bench-border bg-bench-panel p-2">
                <div className="text-[10px] text-bench-muted">PSU Ch A / Ch B [SIM]</div>
                <div className="mt-0.5 font-semibold text-bench-ink">
                  {psu.enabled ? `${psu.chAVoltage.toFixed(1)}V / ${psu.chBVoltage.toFixed(1)}V` : 'OFF'}
                </div>
              </div>
              <div className="rounded-sharp border border-bench-border bg-bench-panel p-2">
                <div className="text-[10px] text-bench-muted">CRO CH2 [SIM]</div>
                <div className="mt-0.5 font-semibold text-bench-ink">
                  {scope.enabled ? `${simulation.scope.ch2Vpp.toFixed(2)} Vpp` : 'Standby'}
                </div>
              </div>
              <div className="rounded-sharp border border-bench-border bg-bench-panel p-2">
                <div className="text-[10px] text-bench-muted">Topology</div>
                <div className="mt-0.5 font-semibold text-bench-ink">
                  {components.length} Parts • {wires.length} Wires
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-sharp border border-bench-border">
              <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
                <thead>
                  <tr className="border-b border-bench-border bg-bench-panel text-bench-muted">
                    <th className="px-2.5 py-1.5">Part</th>
                    <th className="px-2.5 py-1.5">Type / Value</th>
                    <th className="px-2.5 py-1.5">Location</th>
                    <th className="px-2.5 py-1.5">Sim Current</th>
                  </tr>
                </thead>
                <tbody>
                  {components.map((c) => (
                    <tr key={c.id} className="border-b border-bench-border/50">
                      <td className="px-2.5 py-1 font-semibold text-bench-ink">{c.label}</td>
                      <td className="px-2.5 py-1 text-bench-muted">{formatComponentSummaryValue(c)}</td>
                      <td className="px-2.5 py-1 text-bench-muted">Col {c.col}, Row {c.row + 1}</td>
                      <td className="px-2.5 py-1 text-bench-accent">
                        {formatCurrent(simulation.components[c.id]?.current ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Editable Observation Table */}
          {tableSpec && (
            <section className="print-avoid-break space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-bench-ink">
                  4. {tableSpec.title} [SIMULATED]
                </h2>
                <span className="font-mono text-[10px] text-bench-muted">
                  Click any cell to edit observations
                </span>
              </div>
              <div className="overflow-x-auto rounded-sharp border border-bench-border">
                <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-bench-border bg-bench-panel text-bench-muted">
                      <th className="px-2.5 py-1.5">#</th>
                      {tableSpec.columns.map((c) => (
                        <th key={c.key} className="px-2.5 py-1.5">
                          {c.label} {c.unit ? `(${c.unit})` : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={tableSpec.columns.length + 1} className="px-3 py-4 text-center font-sans text-bench-muted">
                          No observations recorded yet. Click Capture Reading or Auto-Sweep above.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r, idx) => (
                        <tr key={r.id} className="border-b border-bench-border/50">
                          <td className="px-2.5 py-1 text-bench-muted">{idx + 1}</td>
                          {tableSpec.columns.map((col) => (
                            <td key={col.key} className="px-1.5 py-0.5">
                              <input
                                type="text"
                                value={String(r.values[col.key] ?? '')}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const num = Number(raw);
                                  updateObservationCell(
                                    exp.id,
                                    r.id,
                                    col.key,
                                    raw.trim() !== '' && Number.isFinite(num) ? num : raw
                                  );
                                }}
                                className="w-full rounded-[2px] bg-transparent px-1 py-0.5 font-mono text-[11px] text-bench-ink focus:bg-bench-panel focus:outline-none focus:ring-1 focus:ring-bench-accent"
                              />
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Graph & Automatic Calculations */}
          <section className="print-avoid-break grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
            <div className="lg:col-span-2 space-y-2">
              <h2 className="font-semibold text-bench-ink">5. Characteristic Plot [SIMULATED]</h2>
              {renderNotebookGraph() ?? (
                <div className="rounded-panel border border-dashed border-bench-border p-6 text-center text-bench-muted">
                  {exp.expectedGraphDescription}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <h2 className="font-semibold text-bench-ink">6. Calculation Summary</h2>
              <div className="space-y-1.5">
                {calculations.map((calc) => (
                  <div key={calc.label} className="rounded-sharp border border-bench-border bg-bench-panel p-2">
                    <div className="text-[10px] text-bench-muted">{calc.label}</div>
                    <div className="font-mono text-[10px] text-bench-muted">{calc.formula}</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-bench-accent">{calc.value}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Precautions, Personal Notes & Result */}
          <section className="print-avoid-break grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div className="rounded-panel border border-bench-border bg-bench-panel p-3">
              <h2 className="font-semibold text-bench-ink">7. Precautions</h2>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-bench-muted">
                {exp.precautions.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <label className="block">
                <span className="font-semibold text-bench-ink">8. Student Notes & Viva Observations</span>
                <textarea
                  rows={3}
                  value={note.notes}
                  onChange={(e) => setNotebookNote(exp.id, { notes: e.target.value })}
                  placeholder="Write personal observations, component tolerances, or viva takeaways..."
                  className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel p-2 text-xs text-bench-ink"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-bench-ink">9. Result</span>
                <textarea
                  rows={2}
                  value={note.customResult}
                  onChange={(e) => setNotebookNote(exp.id, { customResult: e.target.value })}
                  className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel p-2 text-xs text-bench-ink"
                />
              </label>
            </div>
          </section>

          {/* Educational Simulation Notice */}
          <footer className="border-t border-bench-border pt-2 font-mono text-[10px] text-bench-muted">
            Note: All numerical measurements, waveforms, and tables in this report are simulated by VoltBench’s Modified Nodal Analysis (MNA) engine for educational preparation.
          </footer>
        </div>
      </div>
    </div>
  );
};
