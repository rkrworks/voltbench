import React, { useMemo, useState } from 'react';
import { GitCompare, LineChart, Pin, RotateCcw } from 'lucide-react';
import { formatResistance } from '../../engine/colorCode';
import {
  DEFAULT_EXPLORER_PARAMS,
  ExplorerDeviceId,
  ExplorerParams,
  runExplorerSweep,
} from '../../engine/explorer';

const DEVICE_OPTIONS: { id: ExplorerDeviceId; label: string; group: string }[] = [
  { id: 'diode_si', label: 'Silicon Diode (BY127)', group: 'Diodes' },
  { id: 'diode_zener', label: 'Zener Breakdown (EZ)', group: 'Diodes' },
  { id: 'led', label: 'LED Characteristics', group: 'Diodes' },
  { id: 'bjt_output', label: 'BJT Output (IC vs VCE)', group: 'Transistors' },
  { id: 'bjt_input', label: 'BJT Input (IB vs VBE)', group: 'Transistors' },
  { id: 'jfet', label: 'JFET Drain (BFW10)', group: 'Transistors' },
  { id: 'mosfet', label: 'MOSFET Drain (2N7000)', group: 'Transistors' },
  { id: 'opamp', label: 'Op-Amp Transfer (741/358)', group: 'ICs' },
  { id: 'rc_transient', label: 'RC Charge / Discharge', group: 'Passives' },
  { id: 'cap_reactance', label: 'Capacitor Reactance Xc', group: 'Passives' },
  { id: 'resistor_net', label: 'Resistor Networks', group: 'Passives' },
];

export const CharacteristicExplorerView: React.FC = () => {
  const [params, setParams] = useState<ExplorerParams>(DEFAULT_EXPLORER_PARAMS);
  const [pinnedA, setPinnedA] = useState<ExplorerParams | null>(null);
  const [showTheory, setShowTheory] = useState(true);

  const resultB = useMemo(() => runExplorerSweep(params), [params]);
  const resultA = useMemo(
    () => (pinnedA && pinnedA.device === params.device ? runExplorerSweep(pinnedA) : null),
    [pinnedA, params.device]
  );

  const patch = (p: Partial<ExplorerParams>) => setParams((prev) => ({ ...prev, ...p }));

  const handleSelectDevice = (device: ExplorerDeviceId) => {
    setPinnedA(null);
    setParams((prev) => ({ ...prev, device }));
  };

  // Compute unified plot bounds
  const W = 680;
  const H = 310;
  const pad = { l: 58, r: 22, t: 22, b: 40 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const allPts = [
    ...resultB.points,
    ...(resultA ? resultA.points : []),
  ];
  const xs = allPts.map((p) => p.x);
  const ys = allPts.flatMap((p) =>
    showTheory && p.yTheory !== undefined ? [p.ySim, p.yTheory] : [p.ySim]
  );

  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 10;
  const minY = ys.length ? Math.min(0, ...ys) : 0;
  const maxY = ys.length ? Math.max(1e-3, ...ys) : 10;
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);

  const sx = (x: number) => pad.l + ((x - minX) / spanX) * plotW;
  const sy = (y: number) => pad.t + plotH - ((y - minY) / spanY) * plotH;

  const buildPath = (pts: { x: number; y: number }[]) =>
    pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${sx(pt.x).toFixed(1)} ${sy(pt.y).toFixed(1)}`).join(' ');

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bench-bg lg:flex-row">
      {/* Left: Device & Parameter Controls */}
      <aside className="w-full shrink-0 overflow-y-auto border-b border-bench-border bg-bench-surface p-3 lg:w-80 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-bench-border pb-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-bench-ink">
            <LineChart className="h-4 w-4 text-bench-accent" />
            Characteristic Explorer
          </div>
          <button
            onClick={() => {
              setPinnedA(null);
              setParams(DEFAULT_EXPLORER_PARAMS);
            }}
            className="rounded-sharp border border-bench-border p-1 text-bench-muted hover:text-bench-ink"
            title="Reset parameters"
            aria-label="Reset Explorer Parameters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Device Selector */}
        <div className="mt-3">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-bench-muted">
            Select Component / Circuit
          </div>
          <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {DEVICE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleSelectDevice(opt.id)}
                className={`flex items-center justify-between rounded-sharp border px-2.5 py-1.5 text-left text-xs transition-colors ${
                  params.device === opt.id
                    ? 'border-bench-accent bg-bench-accent-soft font-semibold text-bench-accent'
                    : 'border-bench-border bg-bench-panel text-bench-ink hover:border-bench-border-strong'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                <span className="ml-1 font-mono text-[9px] text-bench-muted">{opt.group}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Adjustable Parameters */}
        <div className="mt-4 space-y-3 rounded-panel border border-bench-border bg-bench-panel p-3 text-xs">
          <div className="font-semibold text-bench-ink">Sweep Parameters</div>

          {(params.device === 'diode_si' ||
            params.device === 'diode_zener' ||
            params.device === 'led' ||
            params.device === 'bjt_output' ||
            params.device === 'jfet' ||
            params.device === 'mosfet' ||
            params.device === 'rc_transient') && (
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-bench-muted">Supply Voltage Max</span>
                <strong className="text-bench-ink">{params.supplyMaxV.toFixed(1)} V</strong>
              </div>
              <input
                type="range"
                min={3}
                max={24}
                step={0.5}
                value={params.supplyMaxV}
                onChange={(e) => patch({ supplyMaxV: Number(e.target.value) })}
                className="mt-1 w-full accent-teal-600"
              />
            </label>
          )}

          {(params.device === 'diode_si' ||
            params.device === 'diode_zener' ||
            params.device === 'led' ||
            params.device === 'opamp' ||
            params.device === 'rc_transient' ||
            params.device === 'resistor_net') && (
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-bench-muted">
                  {params.device === 'opamp' ? 'Rin' : params.device === 'resistor_net' ? 'R1' : 'Resistance R'}
                </span>
                <strong className="text-bench-ink">{formatResistance(params.resistance)}</strong>
              </div>
              <input
                type="range"
                min={100}
                max={10000}
                step={100}
                value={params.resistance}
                onChange={(e) => patch({ resistance: Number(e.target.value) })}
                className="mt-1 w-full accent-teal-600"
              />
            </label>
          )}

          {(params.device === 'opamp' || params.device === 'resistor_net') && (
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-bench-muted">{params.device === 'opamp' ? 'Feedback Rf' : 'R2'}</span>
                <strong className="text-bench-ink">{formatResistance(params.resistance2)}</strong>
              </div>
              <input
                type="range"
                min={200}
                max={22000}
                step={200}
                value={params.resistance2}
                onChange={(e) => patch({ resistance2: Number(e.target.value) })}
                className="mt-1 w-full accent-teal-600"
              />
            </label>
          )}

          {params.device === 'diode_si' && (
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-bench-muted">Junction Temp</span>
                <strong className="text-bench-amber">{params.temperatureC} °C</strong>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={params.temperatureC}
                onChange={(e) => patch({ temperatureC: Number(e.target.value) })}
                className="mt-1 w-full accent-amber-500"
              />
            </label>
          )}

          {params.device === 'diode_zener' && (
            <div>
              <div className="mb-1 font-mono text-[11px] text-bench-muted">Zener Vz</div>
              <div className="grid grid-cols-4 gap-1">
                {[3.3, 4.7, 5.6, 9.1].map((vz) => (
                  <button
                    key={vz}
                    onClick={() => patch({ vz })}
                    className={`rounded-sharp border py-1 font-mono text-[10px] ${
                      params.vz === vz
                        ? 'border-bench-accent bg-bench-accent text-white'
                        : 'border-bench-border bg-bench-surface text-bench-ink'
                    }`}
                  >
                    {vz}V
                  </button>
                ))}
              </div>
            </div>
          )}

          {params.device === 'led' && (
            <div>
              <div className="mb-1 font-mono text-[11px] text-bench-muted">LED Colour</div>
              <div className="grid grid-cols-5 gap-1">
                {(['red', 'green', 'yellow', 'blue', 'white'] as const).map((c) => (
                  <button
                    key={c}
                    onClick={() => patch({ ledColor: c })}
                    className={`rounded-sharp border py-1 font-mono text-[10px] capitalize ${
                      params.ledColor === c
                        ? 'border-bench-accent bg-bench-accent text-white'
                        : 'border-bench-border bg-bench-surface text-bench-ink'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(params.device === 'bjt_output' || params.device === 'bjt_input') && (
            <>
              <label className="block">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-bench-muted">Transistor β (hfe)</span>
                  <strong className="text-bench-ink">{params.beta}</strong>
                </div>
                <input
                  type="range"
                  min={50}
                  max={280}
                  step={10}
                  value={params.beta}
                  onChange={(e) => patch({ beta: Number(e.target.value) })}
                  className="mt-1 w-full accent-teal-600"
                />
              </label>
              {params.device === 'bjt_output' && (
                <label className="block">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-bench-muted">Base Current IB</span>
                    <strong className="text-bench-ink">{params.ibBiasUa} µA</strong>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={10}
                    value={params.ibBiasUa}
                    onChange={(e) => patch({ ibBiasUa: Number(e.target.value) })}
                    className="mt-1 w-full accent-teal-600"
                  />
                </label>
              )}
            </>
          )}

          {(params.device === 'jfet' || params.device === 'mosfet') && (
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-bench-muted">Gate Bias VGS</span>
                <strong className="text-bench-ink">
                  {params.device === 'jfet' ? `${params.vgsBias.toFixed(1)} V` : `+${(Math.abs(params.vgsBias) + 2.5).toFixed(1)} V`}
                </strong>
              </div>
              <input
                type="range"
                min={-3.5}
                max={0}
                step={0.5}
                value={params.vgsBias}
                onChange={(e) => patch({ vgsBias: Number(e.target.value) })}
                className="mt-1 w-full accent-teal-600"
              />
            </label>
          )}

          {(params.device === 'rc_transient' || params.device === 'cap_reactance') && (
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-bench-muted">Capacitance C</span>
                <strong className="text-bench-ink">{params.capacitanceUf} µF</strong>
              </div>
              <input
                type="range"
                min={0.1}
                max={47}
                step={0.1}
                value={params.capacitanceUf}
                onChange={(e) => patch({ capacitanceUf: Number(e.target.value) })}
                className="mt-1 w-full accent-teal-600"
              />
            </label>
          )}

          {params.device === 'rc_transient' && (
            <div className="grid grid-cols-2 gap-1">
              {(['charge', 'discharge'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => patch({ rcMode: m })}
                  className={`rounded-sharp border py-1 font-mono text-[10px] capitalize ${
                    params.rcMode === m
                      ? 'border-bench-accent bg-bench-accent text-white'
                      : 'border-bench-border bg-bench-surface text-bench-ink'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {params.device === 'opamp' && (
            <>
              <div className="grid grid-cols-2 gap-1">
                {(['opamp_741', 'opamp_358'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => patch({ opampModel: m })}
                    className={`rounded-sharp border py-1 font-mono text-[10px] ${
                      params.opampModel === m
                        ? 'border-bench-accent bg-bench-accent text-white'
                        : 'border-bench-border bg-bench-surface text-bench-ink'
                    }`}
                  >
                    {m === 'opamp_741' ? 'LM741' : 'LM358'}
                  </button>
                ))}
              </div>
              <label className="block">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-bench-muted">Supply Rails (±V)</span>
                  <strong className="text-bench-ink">±{params.railVoltage} V</strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={18}
                  step={1}
                  value={params.railVoltage}
                  onChange={(e) => patch({ railVoltage: Number(e.target.value) })}
                  className="mt-1 w-full accent-teal-600"
                />
              </label>
            </>
          )}

          {params.device === 'resistor_net' && (
            <div className="grid grid-cols-3 gap-1">
              {(['divider', 'series', 'parallel'] as const).map((nm) => (
                <button
                  key={nm}
                  onClick={() => patch({ networkMode: nm })}
                  className={`rounded-sharp border py-1 font-mono text-[10px] capitalize ${
                    params.networkMode === nm
                      ? 'border-bench-accent bg-bench-accent text-white'
                      : 'border-bench-border bg-bench-surface text-bench-ink'
                  }`}
                >
                  {nm}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Right: Live Plot, Overlay Controls, Metrics & Table */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-bench-accent">
                Live MNA Characteristic Laboratory • [SIMULATED]
              </span>
              <h1 className="text-base font-bold text-bench-ink">{resultB.title}</h1>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-bench-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={showTheory}
                  onChange={(e) => setShowTheory(e.target.checked)}
                  className="accent-teal-600"
                />
                Theory Curve
              </label>
              <button
                onClick={() => setPinnedA(pinnedA ? null : { ...params })}
                className={`flex items-center gap-1.5 rounded-sharp border px-2.5 py-1 text-xs font-medium ${
                  pinnedA
                    ? 'border-amber-500 bg-amber-500/15 text-bench-amber'
                    : 'border-bench-border bg-bench-surface text-bench-ink hover:border-bench-accent'
                }`}
              >
                {pinnedA ? <GitCompare className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                {pinnedA ? 'Clear Config A' : 'Pin Config A to Compare'}
              </button>
            </div>
          </div>

          {/* Interactive Vector Curve */}
          <div className="rounded-frame border border-bench-border bg-bench-surface p-3 sm:p-4">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-sharp border border-bench-border bg-bench-panel">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const y = pad.t + f * plotH;
                return (
                  <g key={`gy-${f}`}>
                    <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="var(--border)" />
                    <text x={pad.l - 7} y={y + 3} textAnchor="end" fontSize={9.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                      {(maxY - f * spanY).toFixed(2)}
                    </text>
                  </g>
                );
              })}
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const x = pad.l + f * plotW;
                return (
                  <g key={`gx-${f}`}>
                    <line x1={x} y1={pad.t} x2={x} y2={H - pad.b} stroke="var(--border)" />
                    <text x={x} y={H - pad.b + 14} textAnchor="middle" fontSize={9.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                      {(minX + f * spanX).toFixed(2)}
                    </text>
                  </g>
                );
              })}
              <text x={pad.l + plotW / 2} y={H - 6} textAnchor="middle" fontSize={10.5} fill="var(--ink)" fontWeight={600}>
                {resultB.xLabel}
              </text>
              <text
                x={14}
                y={pad.t + plotH / 2}
                textAnchor="middle"
                fontSize={10.5}
                fill="var(--ink)"
                fontWeight={600}
                transform={`rotate(-90 14 ${pad.t + plotH / 2})`}
              >
                {resultB.yLabel}
              </text>

              {/* Theoretical Dashed Curve */}
              {showTheory && resultB.points.some((pt) => pt.yTheory !== undefined) && (
                <path
                  d={buildPath(
                    resultB.points
                      .filter((pt) => pt.yTheory !== undefined)
                      .map((pt) => ({ x: pt.x, y: pt.yTheory! }))
                  )}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />
              )}

              {/* Pinned Config A Curve */}
              {resultA && (
                <g>
                  <path
                    d={buildPath(resultA.points.map((pt) => ({ x: pt.x, y: pt.ySim })))}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={2.2}
                  />
                  {resultA.points.map((pt, i) => (
                    <circle key={`a-${i}`} cx={sx(pt.x)} cy={sy(pt.ySim)} r={3} fill="#f59e0b" />
                  ))}
                </g>
              )}

              {/* Active Simulated Curve */}
              <path
                d={buildPath(resultB.points.map((pt) => ({ x: pt.x, y: pt.ySim })))}
                fill="none"
                stroke="#14b8a6"
                strokeWidth={2.5}
              />
              {resultB.points.map((pt, i) => (
                <circle key={`b-${i}`} cx={sx(pt.x)} cy={sy(pt.ySim)} r={3.5} fill="#14b8a6" />
              ))}
            </svg>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-4 font-mono">
                <span className="flex items-center gap-1.5 text-bench-ink">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-teal-500" />
                  {pinnedA ? 'Config B (Active)' : 'MNA Simulated'}
                </span>
                {resultA && (
                  <span className="flex items-center gap-1.5 text-bench-amber">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
                    Config A (Pinned)
                  </span>
                )}
                {showTheory && (
                  <span className="flex items-center gap-1.5 text-bench-muted">
                    <span className="inline-block w-4 border-t-2 border-dashed border-slate-500" />
                    Theoretical Model
                  </span>
                )}
              </div>
              <span className="text-bench-muted">{resultB.theoryNote}</span>
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {resultB.metrics.map((m, idx) => (
              <div key={m.label} className="rounded-panel border border-bench-border bg-bench-surface p-3">
                <div className="text-[10.5px] text-bench-muted">{m.label}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-bench-accent">{m.value}</div>
                {resultA?.metrics[idx] && (
                  <div className="mt-0.5 font-mono text-[10px] text-bench-amber">
                    A: {resultA.metrics[idx].value}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Numerical Comparison Table */}
          <div className="overflow-x-auto rounded-panel border border-bench-border bg-bench-surface">
            <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-bench-border bg-bench-panel text-bench-muted">
                  <th className="px-3 py-2">{resultB.xLabel}</th>
                  <th className="px-3 py-2">{pinnedA ? 'Config B (Sim)' : 'Simulated'}</th>
                  {resultA && <th className="px-3 py-2 text-bench-amber">Config A (Sim)</th>}
                  {showTheory && <th className="px-3 py-2">Theoretical</th>}
                </tr>
              </thead>
              <tbody>
                {resultB.points.map((pt, i) => (
                  <tr key={i} className="border-b border-bench-border/50">
                    <td className="px-3 py-1.5 text-bench-ink">{pt.x}</td>
                    <td className="px-3 py-1.5 font-semibold text-bench-accent">{pt.ySim}</td>
                    {resultA && (
                      <td className="px-3 py-1.5 text-bench-amber">
                        {resultA.points[i]?.ySim ?? '—'}
                      </td>
                    )}
                    {showTheory && (
                      <td className="px-3 py-1.5 text-bench-muted">{pt.yTheory ?? '—'}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};
