import React from 'react';
import { X, ArrowDownToLine } from 'lucide-react';
import { formatCurrent, formatVoltage } from '../../engine/colorCode';
import { formatHoleLabel } from '../../engine/breadboard';
import { TerminalInspectionData, TerminalPolarity } from '../../engine/terminalTooltip';
import { ComponentExplanation, HoleId, WireExplanation } from '../../engine/types';

export type HoverTooltipTarget =
  | { kind: 'terminal'; data: TerminalInspectionData }
  | { kind: 'wire'; data: WireExplanation }
  | { kind: 'component'; data: ComponentExplanation }
  | { kind: 'gnd_hole'; hole: HoleId; label: string }
  | null;

interface HoverTooltipProps {
  target: HoverTooltipTarget;
  x: number;
  y: number;
  /** When true (touch tap or keyboard focus inspection), keeps card interactive & dismissible */
  pinned?: boolean;
  onDismiss?: () => void;
  onRouteToLowerGnd?: (holeId: HoleId, label?: string) => void;
}

function getPolarityClasses(polarity: TerminalPolarity): string {
  switch (polarity) {
    case 'positive':
      return 'border-red-600/35 bg-red-500/12 text-red-700 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-300';
    case 'negative':
      return 'border-blue-600/35 bg-blue-500/12 text-blue-800 dark:border-blue-400/40 dark:bg-blue-500/15 dark:text-blue-300';
    case 'ground':
      return 'border-slate-700/50 bg-slate-900 text-white dark:border-slate-500/60 dark:bg-slate-800 dark:text-slate-100';
    case 'output':
      return 'border-amber-600/35 bg-amber-500/12 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-300';
    case 'signal':
      return 'border-teal-600/35 bg-teal-500/12 text-teal-800 dark:border-teal-400/40 dark:bg-teal-500/15 dark:text-teal-300';
    case 'non_polarized':
    default:
      return 'border-bench-border-strong bg-bench-elevated text-bench-ink';
  }
}

/**
 * Smart terminal & wire hover/tap inspection tooltip across 3D, 2D, and Schematic views.
 * Shows explicit polarity symbols/text (never colour alone), pin number, function, configured value,
 * live simulated voltage, connected net/wires, and ground-path status without flickering off-screen.
 */
export const HoverTooltip: React.FC<HoverTooltipProps> = ({
  target,
  x,
  y,
  pinned = false,
  onDismiss,
  onRouteToLowerGnd,
}) => {
  if (!target) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardW = target.kind === 'terminal' ? 336 : 312;
  const estH =
    target.kind === 'terminal'
      ? 268
      : target.kind === 'wire'
        ? 240
        : target.kind === 'component'
          ? 215
          : 96;

  // Place cleanly offset from pointer so it never obscures component drop or wiring targets
  const offsetX = 22;
  const offsetY = 20;
  const left =
    x + offsetX + cardW + 12 > vw ? Math.max(12, x - cardW - 18) : Math.max(12, x + offsetX);
  const top =
    y + offsetY + estH + 14 > vh ? Math.max(12, y - estH - 14) : Math.max(12, y + offsetY);

  return (
    <div
      role={pinned ? 'dialog' : 'tooltip'}
      aria-label="Terminal Electrical Details"
      style={{ left, top, width: cardW }}
      className={`${
        pinned ? 'pointer-events-auto' : 'pointer-events-none'
      } fixed z-50 rounded-panel border border-bench-border-strong bg-bench-surface/96 p-3 text-[11px] text-bench-ink shadow-xl backdrop-blur-md`}
    >
      {pinned && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss terminal inspection"
          className="absolute right-2 top-2 rounded-sharp border border-bench-border bg-bench-panel p-1 text-bench-muted hover:text-bench-ink"
        >
          <X className="h-3 w-3" />
        </button>
      )}

      {target.kind === 'terminal' && (() => {
        const d = target.data;
        const voltageText = formatVoltage(d.simulatedVoltage ?? 0);
        return (
          <div className="space-y-2">
            {/* Header: Reference + Component + Pin + Explicit Polarity Badge */}
            <div className="border-b border-bench-border pb-1.5 pr-6">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="min-w-0">
                  {d.componentName ? (
                    <div className="truncate font-semibold text-bench-ink">
                      <span className="font-mono font-bold text-bench-accent">{d.referenceLabel}</span>{' '}
                      <span>{d.componentName}</span>
                    </div>
                  ) : (
                    <div className="truncate font-semibold text-bench-ink">{d.terminalName}</div>
                  )}
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-sharp border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${getPolarityClasses(
                    d.polarity
                  )}`}
                >
                  {d.polarityText}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                {d.componentName && (
                  <span className="font-semibold text-bench-ink">
                    {d.pinNumber ? `Pin ${d.pinNumber} · ` : ''}
                    {d.terminalName}
                  </span>
                )}
                <span className="rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.2 font-mono text-[9.5px] text-bench-muted">
                  {d.coordinateLabel}
                </span>
                {d.partNumber && (
                  <span className="font-mono text-[9.5px] text-bench-muted">{d.partNumber}</span>
                )}
              </div>
            </div>

            {/* Function & Pinout */}
            <div className="space-y-1">
              <p className="leading-snug text-bench-ink">{d.functionDescription}</p>
              {d.pinMappingText && (
                <div className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 font-mono text-[9.5px] text-bench-muted">
                  {d.pinMappingText}
                </div>
              )}
              {d.railInfo && (
                <div className="rounded-sharp border border-bench-border bg-bench-panel px-2 py-1 font-mono text-[9.5px] text-bench-muted">
                  Segment: <strong className="text-bench-ink">{d.railInfo.segmentLabel}</strong>
                </div>
              )}
            </div>

            {/* Electrical Readout Grid: Voltage, Net, Value */}
            <div className="grid grid-cols-2 gap-1.5 rounded-sharp border border-bench-border bg-bench-panel px-2 py-1.5 font-mono text-[10px] tabular-nums">
              <div>
                <div className="text-[9px] uppercase text-bench-muted">Simulated Voltage</div>
                <div className="font-bold text-bench-accent">
                  {voltageText}
                  {!d.isEnergized && (
                    <span className="ml-1 font-sans text-[9px] font-normal text-bench-muted">(Off)</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-bench-muted">Electrical Net</div>
                <div className="truncate font-semibold text-bench-ink">
                  {d.netNode === 0 ? 'GND (N0)' : d.isFloating ? 'Floating' : `Node N${d.netNode}`}
                </div>
              </div>
              {d.configuredValue && (
                <div className="col-span-2 border-t border-bench-border/70 pt-1 text-[10px]">
                  <span className="text-bench-muted">Value: </span>
                  <strong className="text-bench-ink">{d.configuredValue}</strong>
                </div>
              )}
            </div>

            {/* Connections & Ground Routing Status */}
            <div className="space-y-1 text-[10px]">
              <div className="flex items-start justify-between gap-2">
                <span className="shrink-0 font-semibold text-bench-muted">Connected:</span>
                <span className="text-right text-bench-ink">
                  {d.connectedPeers.length > 0
                    ? d.connectedPeers.slice(0, 3).join(', ')
                    : d.connectedWires.length > 0
                      ? `${d.connectedWires.length} wire(s)`
                      : 'No component peers'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-bench-muted">Ground Path:</span>
                <span
                  className={`font-mono text-[9.5px] font-medium ${
                    d.connectedToGround ? 'text-bench-success' : 'text-bench-muted'
                  }`}
                >
                  {d.groundStatusText}
                </span>
              </div>
            </div>

            {pinned && d.canRouteToLowerGnd && onRouteToLowerGnd && (
              <button
                type="button"
                onClick={() => onRouteToLowerGnd(d.holeId, d.referenceLabel ? `${d.referenceLabel} GND` : 'GND')}
                className="flex w-full items-center justify-center gap-1.5 rounded-sharp bg-slate-900 px-2.5 py-1.5 font-medium text-white hover:bg-slate-800"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Route down to Lower GND Rail
              </button>
            )}
          </div>
        );
      })()}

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
          <div className="flex items-center justify-between gap-2 border-b border-bench-border pb-1.5 pr-5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-bench-accent">
              {target.data.netName}
            </span>
            <span
              className={`rounded-sharp px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                target.data.role === 'Ground Return'
                  ? 'bg-slate-900 text-white'
                  : target.data.role === 'Supply'
                    ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                    : target.data.role === 'Feedback'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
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
          <div className="flex items-center justify-between border-b border-bench-border pb-1 pr-5">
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
            {target.data.pins.slice(0, 8).map((p) => (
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
