import React, { useMemo, useState } from 'react';
import { Camera, GitCompare, History, RotateCcw, Trash2 } from 'lucide-react';
import { formatCurrent } from '../../engine/colorCode';
import { diffCircuitVersions } from '../../engine/versioning';
import { useLabStore } from '../../store/labStore';

export const ComparisonView: React.FC = () => {
  const {
    circuitVersions,
    saveCircuitVersion,
    restoreCircuitVersion,
    deleteCircuitVersion,
  } = useLabStore();

  const [verName, setVerName] = useState('');
  const [verNotes, setVerNotes] = useState('');
  const [idA, setIdA] = useState<string>(circuitVersions[1]?.id ?? circuitVersions[0]?.id ?? '');
  const [idB, setIdB] = useState<string>(circuitVersions[0]?.id ?? '');
  const [onlyChanged, setOnlyChanged] = useState(false);

  const verA = circuitVersions.find((v) => v.id === idA) ?? circuitVersions[1] ?? circuitVersions[0];
  const verB = circuitVersions.find((v) => v.id === idB) ?? circuitVersions[0];

  const diff = useMemo(() => {
    if (!verA || !verB) return null;
    return diffCircuitVersions(verA, verB);
  }, [verA, verB]);

  const handleCapture = () => {
    saveCircuitVersion(verName, verNotes);
    setVerName('');
    setVerNotes('');
  };

  // Overlaid CRO waveform SVG for Version A vs Version B
  const renderWaveformOverlay = () => {
    if (!verA || !verB) return null;
    const chA = verA.simulation.scope.ch2;
    const chB = verB.simulation.scope.ch2;
    if (chA.length < 2 && chB.length < 2) return null;

    const all = [...chA, ...chB];
    const minV = Math.min(-1, ...all);
    const maxV = Math.max(1, ...all);
    const spanV = Math.max(0.5, maxV - minV);
    const W = 560;
    const H = 150;
    const pad = { l: 42, r: 16, t: 12, b: 22 };
    const pW = W - pad.l - pad.r;
    const pH = H - pad.t - pad.b;

    const toPath = (arr: number[]) =>
      arr
        .map((v, i) => {
          const x = pad.l + (i / Math.max(1, arr.length - 1)) * pW;
          const y = pad.t + pH - ((v - minV) / spanV) * pH;
          return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-sharp border border-bench-border bg-bench-panel">
        {[0, 0.5, 1].map((f) => {
          const y = pad.t + f * pH;
          return (
            <g key={f}>
              <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="var(--border)" />
              <text x={pad.l - 5} y={y + 3} textAnchor="end" fontSize={8.5} fill="var(--muted)" fontFamily="JetBrains Mono, monospace">
                {(maxV - f * spanV).toFixed(1)}V
              </text>
            </g>
          );
        })}
        {chA.length > 1 && <path d={toPath(chA)} fill="none" stroke="#14b8a6" strokeWidth={2} />}
        {chB.length > 1 && <path d={toPath(chB)} fill="none" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 3" />}
      </svg>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bench-bg lg:flex-row">
      {/* Left: Snapshot Capture & Experiment Timeline */}
      <aside className="w-full shrink-0 overflow-y-auto border-b border-bench-border bg-bench-surface p-3 lg:w-80 lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-1.5 border-b border-bench-border pb-2.5 text-xs font-semibold text-bench-ink">
          <History className="h-4 w-4 text-bench-accent" />
          Circuit Versions & Timeline
        </div>

        <div className="mt-3 space-y-2 rounded-panel border border-bench-border bg-bench-panel p-2.5 text-xs">
          <div className="font-medium text-bench-ink">Capture Current Breadboard</div>
          <input
            type="text"
            value={verName}
            onChange={(e) => setVerName(e.target.value)}
            placeholder="e.g. Circuit A (1 kΩ RL)"
            aria-label="Version name"
            className="w-full rounded-sharp border border-bench-border bg-bench-surface px-2 py-1.5 text-xs text-bench-ink"
          />
          <input
            type="text"
            value={verNotes}
            onChange={(e) => setVerNotes(e.target.value)}
            placeholder="Optional notes..."
            aria-label="Version notes"
            className="w-full rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-[11px] text-bench-ink"
          />
          <button
            onClick={handleCapture}
            className="flex w-full items-center justify-center gap-1.5 rounded-sharp bg-bench-accent py-1.5 font-semibold text-white hover:bg-bench-accent-hover"
          >
            <Camera className="h-3.5 w-3.5" />
            Save Version Snapshot
          </button>
        </div>

        <div className="mt-3 space-y-1.5">
          {circuitVersions.length === 0 ? (
            <p className="p-3 text-center text-[11px] text-bench-muted">
              No snapshots yet. Save a version (e.g. RL = 1 kΩ), change a resistor on the breadboard, and save another (RL = 2.2 kΩ) to compare side-by-side.
            </p>
          ) : (
            circuitVersions.map((v) => (
              <div
                key={v.id}
                className="rounded-panel border border-bench-border bg-bench-panel p-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-bench-ink">{v.name}</div>
                    <div className="font-mono text-[10px] text-bench-muted">
                      {new Date(v.createdAt).toLocaleTimeString()} • {v.components.length} parts • DMM {v.simulation.dmm.display}
                    </div>
                    {v.notes && <div className="mt-0.5 text-[11px] text-bench-muted">{v.notes}</div>}
                  </div>
                  <button
                    onClick={() => deleteCircuitVersion(v.id)}
                    className="p-1 text-bench-muted hover:text-bench-danger"
                    aria-label="Delete version"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[10px]">
                  <button
                    onClick={() => setIdA(v.id)}
                    className={`rounded-sharp border px-2 py-0.5 font-mono ${
                      verA?.id === v.id
                        ? 'border-teal-500 bg-teal-500/15 font-semibold text-bench-accent'
                        : 'border-bench-border text-bench-muted'
                    }`}
                  >
                    Set A
                  </button>
                  <button
                    onClick={() => setIdB(v.id)}
                    className={`rounded-sharp border px-2 py-0.5 font-mono ${
                      verB?.id === v.id
                        ? 'border-amber-500 bg-amber-500/15 font-semibold text-bench-amber'
                        : 'border-bench-border text-bench-muted'
                    }`}
                  >
                    Set B
                  </button>
                  <button
                    onClick={() => restoreCircuitVersion(v.id)}
                    className="ml-auto flex items-center gap-1 font-medium text-bench-accent hover:underline"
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

      {/* Right: A/B Side-by-Side Comparison & Diff Highlight */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border pb-3">
            <div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-bench-accent">
                <GitCompare className="h-3.5 w-3.5" />
                Circuit Versioning & A/B Comparison
              </div>
              <h1 className="text-base font-bold text-bench-ink">
                Side-by-Side Electrical & Topology Diff
              </h1>
            </div>
            {diff && (
              <label className="flex items-center gap-1.5 text-xs text-bench-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyChanged}
                  onChange={(e) => setOnlyChanged(e.target.checked)}
                  className="accent-teal-600"
                />
                Highlight changes only
              </label>
            )}
          </div>

          {!verA || !verB || !diff ? (
            <div className="rounded-frame border border-dashed border-bench-border bg-bench-surface p-10 text-center text-xs text-bench-muted">
              Capture at least 1–2 circuit snapshots in the left panel (or click <strong>Snapshot</strong> in the TopBar) to inspect side-by-side differences, waveforms, and component currents.
            </div>
          ) : (
            <>
              {/* Version A vs Version B Headers */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-panel border border-teal-500/40 bg-bench-surface p-3">
                  <div className="font-mono text-[10px] font-semibold uppercase text-bench-accent">
                    Version A (Baseline)
                  </div>
                  <select
                    value={verA.id}
                    onChange={(e) => setIdA(e.target.value)}
                    aria-label="Select Version A"
                    className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs font-semibold text-bench-ink"
                  >
                    {circuitVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({new Date(v.createdAt).toLocaleTimeString()})
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                    <div>DMM: <strong>{verA.simulation.dmm.display}</strong></div>
                    <div>CRO CH2 Vdc: <strong>{verA.simulation.scope.ch2Vdc.toFixed(2)}V</strong></div>
                    <div>PSU Ch A: <strong>{verA.psu.chAVoltage.toFixed(1)}V</strong></div>
                    <div>Phase: <strong>{verA.simulation.scope.phaseShiftDeg.toFixed(1)}°</strong></div>
                  </div>
                </div>

                <div className="rounded-panel border border-amber-500/40 bg-bench-surface p-3">
                  <div className="font-mono text-[10px] font-semibold uppercase text-bench-amber">
                    Version B (Variant)
                  </div>
                  <select
                    value={verB.id}
                    onChange={(e) => setIdB(e.target.value)}
                    aria-label="Select Version B"
                    className="mt-1 w-full rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 text-xs font-semibold text-bench-ink"
                  >
                    {circuitVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({new Date(v.createdAt).toLocaleTimeString()})
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                    <div>DMM: <strong>{verB.simulation.dmm.display}</strong></div>
                    <div>CRO CH2 Vdc: <strong>{verB.simulation.scope.ch2Vdc.toFixed(2)}V</strong></div>
                    <div>PSU Ch A: <strong>{verB.psu.chAVoltage.toFixed(1)}V</strong></div>
                    <div>Phase: <strong>{verB.simulation.scope.phaseShiftDeg.toFixed(1)}°</strong></div>
                  </div>
                </div>
              </div>

              {/* Instrument / Wire Diff Summary */}
              {(diff.wiresAdded > 0 || diff.wiresRemoved > 0 || diff.psuChanges.length > 0 || diff.fgChanges.length > 0) && (
                <div className="rounded-panel border border-bench-border bg-bench-surface p-3 text-xs">
                  <div className="font-semibold text-bench-ink">Configuration Differences (A → B)</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[11px]">
                    {diff.wiresAdded > 0 && (
                      <span className="rounded-sharp bg-emerald-500/15 px-2 py-0.5 text-bench-success">
                        +{diff.wiresAdded} wires
                      </span>
                    )}
                    {diff.wiresRemoved > 0 && (
                      <span className="rounded-sharp bg-red-500/15 px-2 py-0.5 text-bench-danger">
                        −{diff.wiresRemoved} wires
                      </span>
                    )}
                    {[...diff.psuChanges, ...diff.fgChanges].map((chg, idx) => (
                      <span key={idx} className="rounded-sharp bg-amber-500/15 px-2 py-0.5 text-bench-amber">
                        {chg}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Overlaid CRO Waveform Comparison */}
              <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-bench-ink">CRO CH2 Waveform Comparison [SIMULATED]</span>
                  <div className="flex gap-3 font-mono text-[10px]">
                    <span className="text-bench-accent">── Version A</span>
                    <span className="text-bench-amber">- - Version B</span>
                  </div>
                </div>
                {renderWaveformOverlay() ?? (
                  <p className="py-4 text-center text-xs text-bench-muted">
                    No transient AC waveform present in these snapshots.
                  </p>
                )}
              </div>

              {/* Component-by-Component Diff Table */}
              <div className="overflow-x-auto rounded-panel border border-bench-border bg-bench-surface">
                <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-bench-border bg-bench-panel text-bench-muted">
                      <th className="px-3 py-2">Component</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Changes</th>
                      <th className="px-3 py-2 text-bench-accent">Current (A)</th>
                      <th className="px-3 py-2 text-bench-amber">Current (B)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diff.componentDiffs
                      .filter((d) => !onlyChanged || d.status !== 'unchanged')
                      .map((d) => (
                        <tr
                          key={d.key}
                          className={`border-b border-bench-border/50 ${
                            d.status !== 'unchanged' ? 'bg-amber-500/5' : ''
                          }`}
                        >
                          <td className="px-3 py-1.5 font-semibold text-bench-ink">{d.label}</td>
                          <td className="px-3 py-1.5">
                            <span
                              className={`rounded-sharp px-1.5 py-0.5 text-[10px] uppercase ${
                                d.status === 'added'
                                  ? 'bg-emerald-500/15 text-bench-success'
                                  : d.status === 'removed'
                                    ? 'bg-red-500/15 text-bench-danger'
                                    : d.status === 'modified'
                                      ? 'bg-amber-500/15 text-bench-amber'
                                      : 'bg-bench-elevated text-bench-muted'
                              }`}
                            >
                              {d.status}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-bench-muted">
                            {d.details.length > 0 ? d.details.join(' • ') : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-bench-accent">
                            {d.currentA !== undefined ? formatCurrent(d.currentA) : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-bench-amber">
                            {d.currentB !== undefined ? formatCurrent(d.currentB) : '—'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
