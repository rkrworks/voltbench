import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  Grid,
  Image as ImageIcon,
  Pause,
  Pin,
  Play,
  RotateCcw,
} from 'lucide-react';
import { buildGraphStudioDataset, GraphPlotMode, GraphSeries } from '../../engine/graphAnalyzer';
import { useLabStore } from '../../store/labStore';

const MODES: { id: GraphPlotMode; label: string }[] = [
  { id: 'vi_sweep', label: 'V–I Characteristic' },
  { id: 'vt_scope', label: 'V(t) Time Waveform' },
  { id: 'it_transient', label: 'I(t) Branch Current' },
  { id: 'vin_vout', label: 'Vin–Vout Transfer' },
  { id: 'freq_response', label: 'Frequency Response' },
];

export const GraphStudioView: React.FC = () => {
  const { components, wires, psu, fg, dmm, scope, myrio, simulation, pushToast } = useLabStore();
  const [mode, setMode] = useState<GraphPlotMode>('vi_sweep');
  const [paused, setPaused] = useState(false);
  const [sweepStartV, setSweepStartV] = useState(0);
  const [sweepEndV, setSweepEndV] = useState(10);
  const [sweepSteps, setSweepSteps] = useState(20);
  const [includeTheory, setIncludeTheory] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [zoomY, setZoomY] = useState(1);
  const [cursorRatio, setCursorRatio] = useState(0.5);
  const [cursorB, setCursorB] = useState(0.8);
  const [pinnedBaseline, setPinnedBaseline] = useState<GraphSeries | null>(null);
  const [annotation, setAnnotation] = useState('');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const frozenRef = useRef<ReturnType<typeof buildGraphStudioDataset> | null>(null);

  const liveDataset = useMemo(() => {
    if (paused && frozenRef.current) return frozenRef.current;
    const ds = buildGraphStudioDataset({
      mode,
      components,
      wires,
      psu,
      fg,
      dmm,
      scope,
      myrio,
      liveSim: simulation,
      sweepStartV,
      sweepEndV,
      sweepSteps,
      includeTheoryOverlay: includeTheory,
    });
    frozenRef.current = ds;
    return ds;
  }, [
    paused,
    mode,
    components,
    wires,
    psu,
    fg,
    dmm,
    scope,
    myrio,
    simulation,
    sweepStartV,
    sweepEndV,
    sweepSteps,
    includeTheory,
  ]);

  const allSeries = useMemo(() => {
    const base = [...liveDataset.series];
    if (pinnedBaseline) {
      base.push({ ...pinnedBaseline, label: `Baseline A: ${pinnedBaseline.label}`, color: '#ec4899', dashed: true });
    }
    return base;
  }, [liveDataset.series, pinnedBaseline]);

  const allPts = useMemo(() => allSeries.flatMap((s) => s.points), [allSeries]);
  const bounds = useMemo(() => {
    if (allPts.length === 0) return { minX: 0, maxX: 10, minY: 0, maxY: 10 };
    const xs = allPts.map((p) => p.x);
    const ys = allPts.map((p) => p.y);
    const rawMinY = Math.min(0, ...ys);
    const rawMaxY = Math.max(0.1, ...ys);
    const midY = (rawMinY + rawMaxY) / 2;
    const halfSpan = Math.max(0.05, (rawMaxY - rawMinY) / 2) / zoomY;
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: midY - halfSpan,
      maxY: midY + halfSpan,
    };
  }, [allPts, zoomY]);

  const primaryPts = allSeries[0]?.points ?? [];
  const c1Idx = Math.min(primaryPts.length - 1, Math.max(0, Math.round(cursorRatio * (primaryPts.length - 1))));
  const c2Idx = Math.min(primaryPts.length - 1, Math.max(0, Math.round(cursorB * (primaryPts.length - 1))));
  const pt1 = primaryPts[c1Idx];
  const pt2 = primaryPts[c2Idx];
  const cursorDx = pt1 && pt2 ? pt2.x - pt1.x : 0;
  const cursorDy = pt1 && pt2 ? pt2.y - pt1.y : 0;

  const exportCsv = () => {
    if (primaryPts.length === 0) return;
    const header = `"${liveDataset.xLabel}","${liveDataset.yLabel}"`;
    const rows = primaryPts.map((p) => `${p.x},${p.y}`).join('\n');
    const blob = new Blob([`${header}\n${rows}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltbench-${mode}-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported Graph Studio CSV.');
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltbench-${mode}-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported Graph SVG.');
  };

  const exportPng = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1400;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const pngUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `voltbench-${mode}-${Date.now()}.png`;
            a.click();
            URL.revokeObjectURL(pngUrl);
            pushToast('success', 'Exported Graph PNG.');
          }
        });
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const W = 740;
  const H = 340;
  const pad = { l: 60, r: 24, t: 24, b: 42 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const sx = (x: number) => pad.l + ((x - bounds.minX) / Math.max(1e-9, bounds.maxX - bounds.minX)) * plotW;
  const sy = (y: number) => pad.t + plotH - ((y - bounds.minY) / Math.max(1e-9, bounds.maxY - bounds.minY)) * plotH;

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-bench-bg p-4 text-xs">
      <div className="mx-auto w-full max-w-6xl space-y-4">
        {/* Header + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-bench-accent" />
            <h2 className="text-base font-semibold text-bench-ink">Live Measurements & Graphing Studio</h2>
            <span className="rounded-sharp bg-bench-elevated px-2 py-0.5 font-mono text-[10px] text-bench-muted">
              SOLVER-BACKED
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setPaused(!paused)}
              className={`flex items-center gap-1 rounded-sharp border px-2.5 py-1 font-medium ${
                paused
                  ? 'border-bench-amber bg-amber-500/15 text-bench-amber'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-bench-success'
              }`}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              onClick={() => {
                if (allSeries[0]) setPinnedBaseline(allSeries[0]);
              }}
              className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2.5 py-1 text-bench-ink hover:border-bench-accent"
            >
              <Pin className="h-3.5 w-3.5 text-bench-accent" />
              {pinnedBaseline ? 'Update A Overlay' : 'Pin A/B Overlay'}
            </button>
            {pinnedBaseline && (
              <button
                onClick={() => setPinnedBaseline(null)}
                className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-bench-muted hover:text-bench-ink"
              >
                <RotateCcw className="h-3 w-3" /> Clear Pin
              </button>
            )}
            <button onClick={exportCsv} className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-bench-ink hover:border-bench-accent">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button onClick={exportSvg} className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-bench-ink hover:border-bench-accent">
              <Download className="h-3.5 w-3.5" /> SVG
            </button>
            <button onClick={exportPng} className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-bench-ink hover:border-bench-accent">
              <ImageIcon className="h-3.5 w-3.5" /> PNG
            </button>
          </div>
        </div>

        {/* Mode Tabs & Sweep Config */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-bench-border bg-bench-surface p-2.5">
          <div className="flex flex-wrap gap-1">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`rounded-sharp border px-2.5 py-1 font-medium transition-colors ${
                  mode === m.id
                    ? 'border-bench-accent bg-bench-accent text-white'
                    : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            {(mode === 'vi_sweep' || mode === 'vin_vout') && (
              <>
                <label className="flex items-center gap-1 text-bench-muted">
                  From:
                  <input
                    type="number"
                    value={sweepStartV}
                    onChange={(e) => setSweepStartV(Number(e.target.value))}
                    className="w-12 rounded-sharp border border-bench-border bg-bench-panel px-1 py-0.5 text-bench-ink"
                  />
                  V
                </label>
                <label className="flex items-center gap-1 text-bench-muted">
                  To:
                  <input
                    type="number"
                    value={sweepEndV}
                    onChange={(e) => setSweepEndV(Number(e.target.value))}
                    className="w-12 rounded-sharp border border-bench-border bg-bench-panel px-1 py-0.5 text-bench-ink"
                  />
                  V
                </label>
                <label className="flex items-center gap-1 text-bench-muted">
                  Pts:
                  <input
                    type="number"
                    min={5}
                    max={40}
                    value={sweepSteps}
                    onChange={(e) => setSweepSteps(Number(e.target.value))}
                    className="w-12 rounded-sharp border border-bench-border bg-bench-panel px-1 py-0.5 text-bench-ink"
                  />
                </label>
              </>
            )}
            <label className="flex items-center gap-1 text-bench-ink">
              <input type="checkbox" checked={includeTheory} onChange={(e) => setIncludeTheory(e.target.checked)} />
              Theory Overlay
            </label>
            <button
              onClick={() => setShowGrid(!showGrid)}
              className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-0.5 text-bench-muted hover:text-bench-ink"
            >
              <Grid className="h-3 w-3" /> Grid
            </button>
          </div>
        </div>

        {/* Main Plot + Side Analyzer Telemetry */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-panel border border-bench-border bg-bench-surface p-3 lg:col-span-8">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-bench-ink">{liveDataset.title}</span>
              <span className="font-mono text-[10px] text-bench-muted">
                Y-Zoom: {zoomY.toFixed(1)}×
              </span>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="w-full rounded-sharp border border-bench-border bg-bench-panel"
            >
              {showGrid &&
                [0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const y = pad.t + f * plotH;
                  const yVal = bounds.maxY - f * (bounds.maxY - bounds.minY);
                  const x = pad.l + f * plotW;
                  const xVal = bounds.minX + f * (bounds.maxX - bounds.minX);
                  return (
                    <g key={`g-${f}`}>
                      <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="var(--border)" />
                      <text x={pad.l - 8} y={y + 3} textAnchor="end" fontSize={9} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                        {yVal.toFixed(2)}
                      </text>
                      <line x1={x} y1={pad.t} x2={x} y2={H - pad.b} stroke="var(--border)" />
                      <text x={x} y={H - pad.b + 14} textAnchor="middle" fontSize={9} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                        {xVal.toFixed(2)}
                      </text>
                    </g>
                  );
                })}

              <text x={pad.l + plotW / 2} y={H - 8} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--ink)">
                {liveDataset.xLabel}
              </text>
              <text
                x={14}
                y={pad.t + plotH / 2}
                textAnchor="middle"
                fontSize={10}
                fontWeight={600}
                fill="var(--ink)"
                transform={`rotate(-90 14 ${pad.t + plotH / 2})`}
              >
                {liveDataset.yLabel}
              </text>

              {allSeries.map((ser) => {
                const d = ser.points
                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
                  .join(' ');
                return (
                  <g key={ser.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={ser.color}
                      strokeWidth={ser.dashed ? 1.6 : 2.2}
                      strokeDasharray={ser.dashed ? '5 4' : undefined}
                    />
                    {!ser.dashed &&
                      ser.points.length <= 45 &&
                      ser.points.map((p, idx) => (
                        <circle key={idx} cx={sx(p.x)} cy={sy(p.y)} r={2.8} fill={ser.color} />
                      ))}
                  </g>
                );
              })}

              {/* Cursors A & B */}
              {pt1 && (
                <g>
                  <line x1={sx(pt1.x)} y1={pad.t} x2={sx(pt1.x)} y2={H - pad.b} stroke="#14b8a6" strokeDasharray="3 2" />
                  <circle cx={sx(pt1.x)} cy={sy(pt1.y)} r={4.5} fill="#14b8a6" stroke="#ffffff" strokeWidth={1.2} />
                </g>
              )}
              {pt2 && (
                <g>
                  <line x1={sx(pt2.x)} y1={pad.t} x2={sx(pt2.x)} y2={H - pad.b} stroke="#f59e0b" strokeDasharray="3 2" />
                  <circle cx={sx(pt2.x)} cy={sy(pt2.y)} r={4.5} fill="#f59e0b" stroke="#ffffff" strokeWidth={1.2} />
                </g>
              )}

              {annotation && (
                <text x={pad.l + 12} y={pad.t + 16} fontSize={10} fontWeight={600} fill="var(--accent)" fontFamily="JetBrains Mono, monospace">
                  Note: {annotation}
                </text>
              )}
            </svg>

            {/* Cursor Sliders + Zoom + Annotation */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="text-[11px] text-bench-muted">
                Cursor A: <strong className="font-mono text-bench-accent">{pt1 ? `(${pt1.x.toFixed(2)}, ${pt1.y.toFixed(2)})` : '—'}</strong>
                <input type="range" min={0} max={1} step={0.02} value={cursorRatio} onChange={(e) => setCursorRatio(Number(e.target.value))} className="mt-1 w-full accent-teal-600" />
              </label>
              <label className="text-[11px] text-bench-muted">
                Cursor B: <strong className="font-mono text-bench-amber">{pt2 ? `(${pt2.x.toFixed(2)}, ${pt2.y.toFixed(2)})` : '—'}</strong>
                <input type="range" min={0} max={1} step={0.02} value={cursorB} onChange={(e) => setCursorB(Number(e.target.value))} className="mt-1 w-full accent-amber-500" />
              </label>
              <label className="text-[11px] text-bench-muted">
                Y-Axis Zoom ({zoomY.toFixed(1)}×)
                <input type="range" min={0.5} max={4} step={0.25} value={zoomY} onChange={(e) => setZoomY(Number(e.target.value))} className="mt-1 w-full accent-teal-600" />
              </label>
            </div>
          </div>

          {/* Right Analyzer Panel: Cursors Delta, Regression, Extracted Parameters & Legend */}
          <div className="space-y-3 lg:col-span-4">
            <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
              <div className="font-semibold text-bench-ink">Legend</div>
              <div className="mt-2 space-y-1">
                {allSeries.map((s) => (
                  <div key={s.id} className="flex items-center justify-between font-mono text-[11px]">
                    <span className="flex items-center gap-2 text-bench-ink">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </span>
                    <span className="text-bench-muted">{s.points.length} pts</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-panel border border-bench-border bg-bench-surface p-3 font-mono text-[11px] tabular-nums">
              <div className="font-sans font-semibold text-bench-ink">Cursor Δ & Regression</div>
              <div className="mt-2 space-y-1 text-bench-muted">
                <div className="flex justify-between">
                  <span>ΔX (B − A)</span>
                  <strong className="text-bench-ink">{cursorDx.toFixed(3)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>ΔY (B − A)</span>
                  <strong className="text-bench-ink">{cursorDy.toFixed(3)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Cursor Slope ΔY/ΔX</span>
                  <strong className="text-bench-accent">
                    {Math.abs(cursorDx) > 1e-6 ? (cursorDy / cursorDx).toFixed(3) : '∞'}
                  </strong>
                </div>
                {liveDataset.regression && (
                  <>
                    <div className="flex justify-between border-t border-bench-border pt-1">
                      <span>LinFit Slope</span>
                      <strong className="text-bench-ink">{liveDataset.regression.slope.toFixed(4)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Intercept / R²</span>
                      <strong className="text-bench-ink">
                        {liveDataset.regression.intercept.toFixed(2)} / {liveDataset.regression.r2.toFixed(4)}
                      </strong>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
              <div className="font-semibold text-bench-ink">Extracted Engineering Parameters</div>
              <div className="mt-2 space-y-1.5 font-mono text-[11px]">
                {liveDataset.extracted.map((ex) => (
                  <div key={ex.label} className="flex justify-between rounded-sharp border border-bench-border bg-bench-panel px-2 py-1">
                    <span className="text-bench-muted">{ex.label}</span>
                    <strong className="text-bench-accent">{ex.value}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
              <label className="block font-semibold text-bench-ink">Graph Annotation</label>
              <input
                type="text"
                value={annotation}
                onChange={(e) => setAnnotation(e.target.value)}
                placeholder="e.g. Forward knee ~0.68 V @ 5 mA"
                className="mt-1.5 w-full rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs text-bench-ink"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
