import React from 'react';
import { formatCurrent, formatVoltage } from '../../engine/colorCode';
import { formatHoleLabel } from '../../engine/breadboard';
import { ComponentExplanation, HoleId, WireExplanation } from '../../engine/types';

export type HoverTooltipTarget =
  | { kind: 'wire'; data: WireExplanation }
  | { kind: 'component'; data: ComponentExplanation }
  | { kind: 'gnd_hole'; hole: HoleId; label: string }
  | null;

interface HoverTooltipProps {
  target: HoverTooltipTarget;
  x: number;
  y: number;
}

/**
 * Part 4: Cursor-following, non-blocking, light/dark-readable hover explanation card
 * for wires, components, and GND terminals.
 */
export const HoverTooltip: React.FC<HoverTooltipProps> = ({ target, x, y }) => {
  if (!target) return null;

  // Viewport clamping so the card never clips off-screen
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardW = 310;
  const cardH = target.kind === 'wire' ? 235 : target.kind === 'component' ? 210 : 96;
  const left = Math.min(vw - cardW - 12, Math.max(12, x + 16));
  const top = y + cardH + 18 > vh ? Math.max(12, y - cardH - 12) : y + 16;

  return (
    <div
      style={{ left, top, width: cardW }}
      className="pointer-events-none fixed z-50 rounded-panel border border-bench-border-strong bg-bench-surface/95 p-3 text-[11px] text-bench-ink shadow-xl backdrop-blur-sm"
    >
      {target.kind === 'gnd_hole' && (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-sharp bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
              ⏚ GND
            </span>
            <span className="font-semibold text-bench-ink">{target.label}</span>
          </div>
          <p className="leading-snug text-bench-muted">
            0 V reference terminal ({formatHoleLabel(target.hole)}). Accepts only GND (black) connections — never wire +V or signals here.
          </p>
        </div>
      )}

      {target.kind === 'wire' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-bench-border pb-1.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-bench-accent">
              {target.data.netName}
            </span>
            <span
              className={`rounded-sharp px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                target.data.role === 'Ground Return'
                  ? 'bg-slate-900 text-white'
                  : target.data.role === 'Supply'
                    ? 'bg-red-500/15 text-red-400'
                    : target.data.role === 'Feedback'
                      ? 'bg-amber-500/15 text-amber-400'
                      : 'bg-teal-500/15 text-teal-400'
              }`}
            >
              {target.data.role}
            </span>
          </div>

          <div className="text-[11px] font-medium leading-snug text-bench-ink">
            {target.data.connectionText}
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 font-mono text-[10px] tabular-nums">
            <div>
              <div className="text-[9px] text-bench-muted">V (From)</div>
              <div className="font-semibold">{formatVoltage(target.data.voltageFrom)}</div>
            </div>
            <div>
              <div className="text-[9px] text-bench-muted">V (To)</div>
              <div className="font-semibold">{formatVoltage(target.data.voltageTo)}</div>
            </div>
            <div>
              <div className="text-[9px] text-bench-muted">Current</div>
              <div className="font-semibold text-bench-accent">
                {formatCurrent(target.data.current)}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[9.5px] font-semibold uppercase tracking-wide text-bench-muted">
              How it works
            </div>
            <p className="mt-0.5 leading-relaxed text-bench-ink">{target.data.howItWorks}</p>
          </div>

          {target.data.commonMistake && (
            <div className="rounded-sharp border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] leading-snug text-bench-amber">
              <strong>Watch out:</strong> {target.data.commonMistake}
            </div>
          )}
        </div>
      )}

      {target.kind === 'component' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between border-b border-bench-border pb-1">
            <div>
              <span className="font-mono font-bold text-bench-accent">{target.data.label}</span>
              <span className="ml-1.5 font-semibold text-bench-ink">{target.data.name}</span>
            </div>
            {target.data.region && (
              <span className="rounded-sharp bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-bench-amber">
                {target.data.region}
              </span>
            )}
          </div>

          <p className="leading-snug text-bench-muted">{target.data.liveSummary}</p>

          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 font-mono text-[10px] tabular-nums">
            {target.data.pins.slice(0, 6).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-1">
                <span className="truncate text-bench-muted">
                  {p.isGnd && <span className="mr-0.5 font-bold text-bench-ink">⏚</span>}
                  {p.label.split(' ')[0]}
                </span>
                <span className="font-semibold text-bench-ink">{formatVoltage(p.voltage)}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-bench-muted">
            <span>
              I: <strong className="text-bench-accent">{formatCurrent(target.data.current)}</strong>
            </span>
            <span>
              P: <strong className="text-bench-ink">{(target.data.power * 1000).toFixed(2)} mW</strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
