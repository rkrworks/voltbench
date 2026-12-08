import React, { useRef } from 'react';
import {
  AlertCircle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  PlayCircle,
  Plus,
  Table2,
  Terminal,
  Trash2,
} from 'lucide-react';
import { EXPERIMENTS } from '../../data/experiments';
import { useLabStore } from '../../store/labStore';

export const BottomPanel: React.FC = () => {
  const {
    bottomPanelOpen,
    setBottomPanelOpen,
    bottomTab,
    setBottomTab,
    activeExperimentId,
    observations,
    recordCurrentObservation,
    runAutoSweep,
    updateObservationCell,
    deleteObservationRow,
    clearObservations,
    simulation,
    panelSizes,
    setPanelSizes,
    pushToast,
  } = useLabStore();

  const graphSvgRef = useRef<SVGSVGElement | null>(null);
  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
  const tableSpec = exp?.observationTables[0];
  const rows = (exp ? observations[exp.id] : []) ?? [];

  const startResize = (e: React.PointerEvent) => {
    if (!bottomPanelOpen) return;
    e.preventDefault();
    const startY = e.clientY;
    const startH = panelSizes.bottomHeight;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(140, Math.min(420, startH - (ev.clientY - startY)));
      setPanelSizes({ bottomHeight: next });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const exportCsv = () => {
    if (!tableSpec || rows.length === 0) {
      pushToast('warning', 'Record at least one observation before exporting CSV.');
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
    a.download = `voltbench-exp-${exp?.number ?? 'lab'}-observations.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported observation table as CSV.');
  };

  const exportGraphSvg = () => {
    if (!graphSvgRef.current) return;
    const xml = new XMLSerializer().serializeToString(graphSvgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltbench-exp-${exp?.number ?? 'lab'}-graph.svg`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported graph SVG.');
  };

  const derivedStats = React.useMemo(() => {
    if (!exp || rows.length < 2) return [];
    const stats: { label: string; value: string }[] = [];
    if (exp.id === 'exp-3') {
      const last = rows[rows.length - 1].values;
      const prev = rows[rows.length - 2].values;
      const dv = Number(last.vd) - Number(prev.vd);
      const di = (Number(last.id_ma) - Number(prev.id_ma)) / 1000;
      if (Math.abs(di) > 1e-6) {
        stats.push({ label: 'Dynamic r_d = ΔV/ΔI', value: `${Math.abs(dv / di).toFixed(1)} Ω` });
      }
      if (Number(last.id_ma) > 0.05) {
        stats.push({ label: 'Static R = V/I', value: `${(Number(last.vd) / (Number(last.id_ma) / 1000)).toFixed(1)} Ω` });
      }
    } else if (exp.id === 'exp-7') {
      const first = rows[0].values;
      const last = rows[rows.length - 1].values;
      const dVs = Number(last.vs) - Number(first.vs);
      const dVl = Number(last.vl) - Number(first.vl);
      if (Math.abs(dVs) > 0.1) {
        stats.push({ label: '% Line Regulation', value: `${Math.abs((dVl / dVs) * 100).toFixed(2)} %` });
      }
    } else if (exp.id === 'exp-10') {
      const last = rows[rows.length - 1].values;
      if (Math.abs(Number(last.vin)) > 0.01) {
        stats.push({ label: 'Measured Gain Av', value: `${(Number(last.vout_prac) / Number(last.vin)).toFixed(2)}` });
      }
    } else if (exp.id === 'exp-5' || exp.id === 'exp-6') {
      const last = rows[rows.length - 1].values;
      stats.push({ label: 'Latest Ripple Factor r', value: `${Number(last.ripple).toFixed(4)}` });
    }
    return stats;
  }, [exp, rows]);

  return (
    <div
      style={{ height: bottomPanelOpen ? panelSizes.bottomHeight : 36 }}
      className="relative flex shrink-0 flex-col border-t border-bench-border bg-bench-surface"
    >
      {bottomPanelOpen && (
        <div
          onPointerDown={startResize}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize bottom observations panel"
          className="absolute left-0 right-0 top-0 z-20 h-1 cursor-row-resize hover:bg-bench-accent/50"
        />
      )}

      {/* Header Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-bench-border px-3 text-xs">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto">
          <button
            role="tab"
            aria-selected={bottomTab === 'observations' && bottomPanelOpen}
            onClick={() => {
              setBottomTab('observations');
              setBottomPanelOpen(true);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-sharp px-2.5 py-1 font-medium ${
              bottomTab === 'observations' && bottomPanelOpen
                ? 'bg-bench-accent-soft text-bench-accent'
                : 'text-bench-muted hover:text-bench-ink'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Observations ({rows.length})
          </button>
          <button
            role="tab"
            aria-selected={bottomTab === 'graphs' && bottomPanelOpen}
            onClick={() => {
              setBottomTab('graphs');
              setBottomPanelOpen(true);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-sharp px-2.5 py-1 font-medium ${
              bottomTab === 'graphs' && bottomPanelOpen
                ? 'bg-bench-accent-soft text-bench-accent'
                : 'text-bench-muted hover:text-bench-ink'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Graph Plotter
          </button>
          <button
            role="tab"
            aria-selected={bottomTab === 'console' && bottomPanelOpen}
            onClick={() => {
              setBottomTab('console');
              setBottomPanelOpen(true);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-sharp px-2.5 py-1 font-medium ${
              bottomTab === 'console' && bottomPanelOpen
                ? 'bg-bench-accent-soft text-bench-accent'
                : 'text-bench-muted hover:text-bench-ink'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Diagnostics ({simulation.diagnostics.length})
          </button>
        </div>

        {/* Action buttons */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={recordCurrentObservation}
            className="flex items-center gap-1 rounded-sharp bg-bench-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-bench-accent-hover"
          >
            <Plus className="h-3 w-3" />
            <span className="hidden sm:inline">Record Reading</span>
          </button>
          <button
            onClick={runAutoSweep}
            className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1 text-[11px] font-medium text-bench-ink hover:border-bench-accent"
            title="Run real MNA simulation sweep across experiment parameters"
          >
            <PlayCircle className="h-3 w-3 text-bench-accent" />
            <span className="hidden sm:inline">Auto-Sweep</span>
          </button>
          {bottomTab === 'observations' && (
            <button
              onClick={exportCsv}
              className="rounded-sharp border border-bench-border p-1 text-bench-muted hover:text-bench-ink"
              title="Export CSV"
              aria-label="Export observations CSV"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
          {bottomTab === 'graphs' && (
            <button
              onClick={exportGraphSvg}
              className="rounded-sharp border border-bench-border p-1 text-bench-muted hover:text-bench-ink"
              title="Export Graph SVG"
              aria-label="Export graph SVG"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={() => setBottomPanelOpen(!bottomPanelOpen)}
            className="rounded-sharp p-1 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
            aria-label={bottomPanelOpen ? 'Collapse bottom panel' : 'Expand bottom panel'}
          >
            {bottomPanelOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Body */}
      {bottomPanelOpen && (
        <div className="flex-1 overflow-auto p-3 text-xs">
          {/* OBSERVATIONS TABLE */}
          {bottomTab === 'observations' && tableSpec && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-bench-ink">
                  {tableSpec.title}{' '}
                  <span className="ml-1 rounded-sharp bg-bench-elevated px-1.5 py-0.5 font-mono text-[9.5px] font-normal text-bench-muted">
                    SIMULATED READINGS
                  </span>
                </span>
                <div className="flex items-center gap-3">
                  {derivedStats.map((st) => (
                    <span
                      key={st.label}
                      className="rounded-sharp border border-bench-accent/40 bg-bench-accent-soft px-2 py-0.5 font-mono text-[11px] text-bench-accent"
                    >
                      {st.label}: <strong>{st.value}</strong>
                    </span>
                  ))}
                  {rows.length > 0 && exp && (
                    <button
                      onClick={() => clearObservations(exp.id)}
                      className="text-[11px] text-bench-danger hover:underline"
                    >
                      Clear Table
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-sharp border border-bench-border">
                <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-bench-border bg-bench-panel text-bench-muted">
                      <th className="px-2.5 py-1.5 font-medium">#</th>
                      {tableSpec.columns.map((col) => (
                        <th key={col.key} className="px-2.5 py-1.5 font-medium">
                          {col.label} {col.unit ? `(${col.unit})` : ''}
                        </th>
                      ))}
                      <th className="w-8 px-2 py-1.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={tableSpec.columns.length + 2}
                          className="px-3 py-6 text-center font-sans text-xs text-bench-muted"
                        >
                          No observations recorded yet. Adjust the Power Supply / Variable Resistor and click{' '}
                          <strong className="text-bench-ink">Record Reading</strong> or{' '}
                          <strong className="text-bench-ink">Auto-Sweep</strong> to populate live simulated values.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r, idx) => (
                        <tr key={r.id} className="border-b border-bench-border/60 hover:bg-bench-panel/60">
                          <td className="px-2.5 py-1 text-bench-muted">{idx + 1}</td>
                          {tableSpec.columns.map((col) => (
                            <td key={col.key} className="px-1.5 py-0.5 text-bench-ink">
                              <input
                                type="text"
                                aria-label={`${col.label} row ${idx + 1}`}
                                value={String(r.values[col.key] ?? '')}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const num = Number(raw);
                                  const val = raw.trim() !== '' && Number.isFinite(num) ? num : raw;
                                  if (exp) updateObservationCell(exp.id, r.id, col.key, val);
                                }}
                                className="w-full min-w-[56px] rounded-[2px] bg-transparent px-1 py-0.5 font-mono text-[11px] text-bench-ink focus:bg-bench-panel focus:outline-none focus:ring-1 focus:ring-bench-accent"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1">
                            {exp && (
                              <button
                                onClick={() => deleteObservationRow(exp.id, r.id)}
                                className="text-bench-muted hover:text-bench-danger"
                                aria-label="Delete row"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* GRAPH PLOTTER */}
          {bottomTab === 'graphs' && tableSpec && (
            <div className="flex h-full items-center gap-4">
              {!tableSpec.xAxisKey || !tableSpec.yAxisKeys || rows.length < 2 ? (
                <div className="flex h-full w-full items-center justify-center rounded-panel border border-dashed border-bench-border text-bench-muted">
                  Record at least 2 observations (or click <strong className="mx-1 text-bench-ink">Auto-Sweep</strong>) to plot live characteristic curves.
                </div>
              ) : (() => {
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

                const W = 580;
                const H = 156;
                const pad = { l: 50, r: 20, t: 14, b: 30 };
                const plotW = W - pad.l - pad.r;
                const plotH = H - pad.t - pad.b;

                const sx = (x: number) => pad.l + ((x - minX) / spanX) * plotW;
                const sy = (y: number) => pad.t + plotH - ((y - minY) / spanY) * plotH;
                const palette = ['#0d9488', '#d97706', '#2563eb'];

                return (
                  <div className="flex h-full w-full items-center gap-4">
                    <svg
                      ref={graphSvgRef}
                      viewBox={`0 0 ${W} ${H}`}
                      className="h-full max-w-2xl flex-1 rounded-sharp border border-bench-border bg-bench-panel"
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                        const y = pad.t + f * plotH;
                        const val = maxY - f * spanY;
                        return (
                          <g key={`gy-${f}`}>
                            <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="var(--border)" />
                            <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize={8.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                              {val.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}
                      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                        const x = pad.l + f * plotW;
                        const val = minX + f * spanX;
                        return (
                          <g key={`gx-${f}`}>
                            <line x1={x} y1={pad.t} x2={x} y2={H - pad.b} stroke="var(--border)" />
                            <text x={x} y={H - pad.b + 12} textAnchor="middle" fontSize={8.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                              {val.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}
                      <text x={pad.l + plotW / 2} y={H - 4} textAnchor="middle" fontSize={9.5} fill="var(--ink)" fontWeight={600}>
                        {tableSpec.xLabel}
                      </text>
                      <text
                        x={12}
                        y={pad.t + plotH / 2}
                        textAnchor="middle"
                        fontSize={9.5}
                        fill="var(--ink)"
                        fontWeight={600}
                        transform={`rotate(-90 12 ${pad.t + plotH / 2})`}
                      >
                        {tableSpec.yLabel}
                      </text>

                      {ptsBySeries.map((pts, sIdx) => {
                        const color = palette[sIdx % palette.length];
                        const pathD = pts
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
                          .join(' ');
                        return (
                          <g key={yKeys[sIdx]}>
                            <path d={pathD} fill="none" stroke={color} strokeWidth={2} />
                            {pts.map((p, i) => (
                              <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={color} />
                            ))}
                          </g>
                        );
                      })}
                    </svg>

                    <div className="hidden w-56 space-y-2 text-[11px] sm:block">
                      <div className="font-semibold text-bench-ink">Plot Legend & Derived Metrics</div>
                      {yKeys.map((yk, i) => (
                        <div key={yk} className="flex items-center gap-2 font-mono">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: palette[i % palette.length] }}
                          />
                          <span className="text-bench-muted">{yk}</span>
                        </div>
                      ))}
                      {derivedStats.map((st) => (
                        <div
                          key={st.label}
                          className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 font-mono text-[11px]"
                        >
                          <div className="text-[10px] text-bench-muted">{st.label}</div>
                          <div className="font-semibold text-bench-accent">{st.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* DIAGNOSTICS & SOLVER CONSOLE */}
          {bottomTab === 'console' && (
            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between rounded-sharp border border-bench-border bg-bench-panel px-2.5 py-1.5">
                <span>
                  MNA Solver Status:{' '}
                  <strong className={simulation.converged ? 'text-bench-success' : 'text-bench-amber'}>
                    {simulation.converged ? 'CONVERGED' : 'ITERATION LIMIT'}
                  </strong>{' '}
                  ({simulation.iterations} Newton-Raphson iterations)
                </span>
                <span className="text-bench-muted">
                  Active Nodes: {Object.keys(simulation.nodeVoltages).length - 1}
                </span>
              </div>

              {simulation.diagnostics.length === 0 ? (
                <div className="px-2 py-3 text-bench-success">
                  ✓ No electrical errors, polarity faults, or over-current conditions detected.
                </div>
              ) : (
                simulation.diagnostics.map((d) => (
                  <div
                    key={d.id}
                    className={`flex items-start gap-2 rounded-sharp border px-2.5 py-1.5 ${
                      d.severity === 'error'
                        ? 'border-red-500/40 bg-red-500/10 text-bench-danger'
                        : d.severity === 'warning'
                          ? 'border-amber-500/40 bg-amber-500/10 text-bench-amber'
                          : 'border-bench-border bg-bench-panel text-bench-muted'
                    }`}
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div>
                      <strong>{d.title}:</strong> {d.message}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
