import React, { useMemo, useState } from 'react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import { buildBreadboardConnectivity, formatHoleLabel, getComponentPinHoles } from '../../engine/breadboard';
import { formatCurrent, formatResistance, formatVoltage } from '../../engine/colorCode';
import { buildTerminalInspection } from '../../engine/terminalTooltip';
import { PlacedComponent } from '../../engine/types';
import { useLabStore } from '../../store/labStore';
import { HoverTooltip, HoverTooltipTarget } from './HoverTooltip';

/**
 * Renders recognizable IEC/IEEE schematic symbols inside a 92x58 local coordinate box.
 */
export const SchematicSymbolSvg: React.FC<{ comp: PlacedComponent; color?: string }> = ({
  comp,
  color = 'currentColor',
}) => {
  switch (comp.type) {
    case 'resistor':
    case 'variable_resistor':
    case 'ldr':
    case 'thermistor_ntc':
      return (
        <g stroke={color} strokeWidth={1.7} fill="none" strokeLinejoin="round">
          <line x1={6} y1={28} x2={22} y2={28} />
          <polyline points="22,28 26,20 33,36 40,20 47,36 54,20 60,28" />
          <line x1={60} y1={28} x2={84} y2={28} />
          {comp.type === 'variable_resistor' && <line x1={26} y1={38} x2={56} y2={16} />}
          {(comp.type === 'ldr' || comp.type === 'thermistor_ntc') && (
            <line x1={26} y1={14} x2={56} y2={40} strokeDasharray="3 2" />
          )}
        </g>
      );
    case 'potentiometer':
      return (
        <g stroke={color} strokeWidth={1.7} fill="none" strokeLinejoin="round">
          <line x1={6} y1={30} x2={22} y2={30} />
          <polyline points="22,30 26,22 33,38 40,22 47,38 54,22 60,30" />
          <line x1={60} y1={30} x2={84} y2={30} />
          <line x1={41} y1={8} x2={41} y2={20} />
          <polyline points="37,16 41,21 45,16" />
        </g>
      );
    case 'capacitor_ceramic':
    case 'capacitor_electrolytic':
      return (
        <g stroke={color} strokeWidth={1.8} fill="none">
          <line x1={6} y1={28} x2={38} y2={28} />
          <line x1={38} y1={14} x2={38} y2={42} />
          {comp.type === 'capacitor_electrolytic' ? (
            <path d="M 48 14 Q 42 28 48 42" />
          ) : (
            <line x1={46} y1={14} x2={46} y2={42} />
          )}
          <line x1={46} y1={28} x2={84} y2={28} />
          {comp.type === 'capacitor_electrolytic' && (
            <text x={28} y={20} fontSize={10} fill={color} stroke="none" fontWeight={700}>
              +
            </text>
          )}
        </g>
      );
    case 'inductor':
      return (
        <g stroke={color} strokeWidth={1.7} fill="none">
          <line x1={6} y1={28} x2={22} y2={28} />
          <path d="M22,28 A7,7 0 0,1 36,28 A7,7 0 0,1 50,28 A7,7 0 0,1 64,28" />
          <line x1={64} y1={28} x2={84} y2={28} />
        </g>
      );
    case 'diode_si':
    case 'diode_zener':
    case 'led':
    case 'photodiode':
      return (
        <g stroke={color} strokeWidth={1.7} fill="none">
          <line x1={6} y1={28} x2={34} y2={28} />
          <polygon points="34,16 34,40 54,28" fill="none" />
          {comp.type === 'diode_zener' ? (
            <polyline points="49,14 54,16 54,40 59,42" />
          ) : (
            <line x1={54} y1={15} x2={54} y2={41} />
          )}
          <line x1={54} y1={28} x2={84} y2={28} />
          {(comp.type === 'led' || comp.type === 'photodiode') && (
            <>
              <line x1={42} y1={11} x2={50} y2={4} />
              <line x1={51} y1={13} x2={59} y2={6} />
            </>
          )}
        </g>
      );
    case 'bjt_npn':
    case 'bjt_pnp':
      return (
        <g stroke={color} strokeWidth={1.6} fill="none">
          <circle cx={45} cy={28} r={17} strokeOpacity={0.65} />
          <line x1={12} y1={28} x2={38} y2={28} />
          <line x1={38} y1={17} x2={38} y2={39} strokeWidth={2.4} />
          <line x1={38} y1={23} x2={58} y2={10} />
          <line x1={38} y1={33} x2={58} y2={46} />
          <line x1={58} y1={10} x2={78} y2={10} />
          <line x1={58} y1={46} x2={78} y2={46} />
          {comp.type === 'bjt_npn' ? (
            <polygon points="52,40 57,45 50,45" fill={color} />
          ) : (
            <polygon points="44,24 39,23 43,19" fill={color} />
          )}
        </g>
      );
    case 'jfet_n':
    case 'mosfet_n':
      return (
        <g stroke={color} strokeWidth={1.6} fill="none">
          <circle cx={46} cy={28} r={17} strokeOpacity={0.65} />
          <line x1={10} y1={28} x2={36} y2={28} />
          {comp.type === 'mosfet_n' ? (
            <>
              <line x1={36} y1={17} x2={36} y2={39} />
              <line x1={41} y1={15} x2={41} y2={22} />
              <line x1={41} y1={25} x2={41} y2={31} />
              <line x1={41} y1={34} x2={41} y2={41} />
            </>
          ) : (
            <line x1={40} y1={16} x2={40} y2={40} strokeWidth={2.2} />
          )}
          <line x1={41} y1={19} x2={76} y2={19} />
          <line x1={41} y1={37} x2={76} y2={37} />
        </g>
      );
    case 'opamp_741':
    case 'opamp_358':
      return (
        <g stroke={color} strokeWidth={1.6} fill="none">
          <polygon points="24,10 24,46 66,28" />
          <line x1={6} y1={20} x2={24} y2={20} />
          <line x1={6} y1={36} x2={24} y2={36} />
          <line x1={66} y1={28} x2={84} y2={28} />
          <line x1={42} y1={4} x2={42} y2={18} />
          <line x1={42} y1={38} x2={42} y2={52} />
          <text x={28} y={23} fontSize={10} fill={color} stroke="none" fontWeight={700}>
            −
          </text>
          <text x={28} y={39} fontSize={10} fill={color} stroke="none" fontWeight={700}>
            +
          </text>
        </g>
      );
    case 'ground':
      return (
        <g stroke={color} strokeWidth={1.8} fill="none">
          <line x1={45} y1={8} x2={45} y2={26} />
          <line x1={28} y1={26} x2={62} y2={26} />
          <line x1={34} y1={33} x2={56} y2={33} />
          <line x1={40} y1={40} x2={50} y2={40} />
        </g>
      );
    case 'dc_supply_tap':
    case 'battery':
    case 'ac_transformer':
    case 'func_gen_tap':
      return (
        <g stroke={color} strokeWidth={1.6} fill="none">
          <circle cx={45} cy={28} r={16} />
          <line x1={8} y1={28} x2={29} y2={28} />
          <line x1={61} y1={28} x2={82} y2={28} />
          <text x={45} y={32} textAnchor="middle" fontSize={11} fill={color} stroke="none" fontWeight={700}>
            {comp.type === 'ac_transformer' || comp.type === 'func_gen_tap' ? '~' : '+V'}
          </text>
        </g>
      );
    case 'switch_spst':
    case 'switch_spdt':
    case 'push_button':
      return (
        <g stroke={color} strokeWidth={1.8} fill="none">
          <line x1={8} y1={30} x2={30} y2={30} />
          <circle cx={32} cy={30} r={2.5} fill={color} />
          <line x1={34} y1={28} x2={58} y2={comp.props.closed ? 30 : 18} />
          <circle cx={60} cy={30} r={2.5} fill={color} />
          <line x1={62} y1={30} x2={84} y2={30} />
        </g>
      );
    default:
      return (
        <g stroke={color} strokeWidth={1.6} fill="none">
          <rect x={22} y={10} width={46} height={36} rx={3} />
          <line x1={6} y1={20} x2={22} y2={20} />
          <line x1={6} y1={36} x2={22} y2={36} />
          <line x1={68} y1={20} x2={84} y2={20} />
          <line x1={68} y1={36} x2={84} y2={36} />
          <text x={45} y={31} textAnchor="middle" fontSize={8.5} fill={color} stroke="none" fontWeight={700}>
            {COMPONENT_LIBRARY[comp.type]?.shortName.slice(0, 6)}
          </text>
        </g>
      );
  }
};

/**
 * Interactive Electronic Schematic Diagram & Live Netlist Telemetry View (Phase 6).
 * Synchronizes component & wire selection cleanly with the 3D and 2D breadboard views.
 */
export const SchematicView: React.FC = () => {
  const {
    components,
    wires,
    psu,
    fg,
    splitRails,
    activeExperimentId,
    simulation,
    selectComponent,
    selectedComponentId,
    selectedWireId,
    selectWire,
    routeHoleToLowerGroundRail,
    workMode,
  } = useLabStore();
  const [tooltip, setTooltip] = useState<{ target: HoverTooltipTarget; x: number; y: number; pinned?: boolean }>({
    target: null,
    x: 0,
    y: 0,
  });
  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
  const conn = useMemo(
    () => buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY, [], splitRails),
    [components, wires, splitRails]
  );

  // Compute deterministic schematic layout grid positions synced to component breadboard columns
  const nodePositions = useMemo(() => {
    const sorted = [...components].sort((a, b) => a.col - b.col || a.row - b.row);
    const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(sorted.length))));
    const positions = new Map<string, { x: number; y: number }>();
    sorted.forEach((c, idx) => {
      const gx = idx % cols;
      const gy = Math.floor(idx / cols);
      positions.set(c.id, { x: 50 + gx * 210, y: 45 + gy * 130 });
    });
    return {
      positions,
      svgWidth: Math.max(480, cols * 210 + 70),
      svgHeight: Math.max(240, Math.ceil(sorted.length / cols) * 130 + 60),
    };
  }, [components]);

  // Build schematic net connection lines between component pins that share the same electrical node
  const schematicNetEdges = useMemo(() => {
    const nodePins = new Map<number, { compId: string; x: number; y: number; pinLabel: string }[]>();
    for (const c of components) {
      const def = COMPONENT_LIBRARY[c.type];
      const basePos = nodePositions.positions.get(c.id);
      if (!def || !basePos) continue;
      const pinHoles = getComponentPinHoles(c, def);
      def.pins.forEach((pin, idx) => {
        const node = conn.getNodeForHole(pinHoles[pin.id]);
        const px = basePos.x + (idx % 2 === 0 ? 12 : 84);
        const py = basePos.y + 28 + Math.floor(idx / 2) * 12;
        const arr = nodePins.get(node) ?? [];
        arr.push({ compId: c.id, x: px, y: py, pinLabel: pin.label });
        nodePins.set(node, arr);
      });
    }
    const edges: { key: string; node: number; x1: number; y1: number; x2: number; y2: number; voltage: number }[] = [];
    for (const [node, pins] of nodePins.entries()) {
      if (pins.length < 2) continue;
      const v = simulation.nodeVoltages[node] ?? 0;
      for (let i = 1; i < pins.length; i++) {
        if (pins[i - 1].compId === pins[i].compId) continue;
        edges.push({
          key: `net-${node}-${i}`,
          node,
          x1: pins[i - 1].x,
          y1: pins[i - 1].y,
          x2: pins[i].x,
          y2: pins[i].y,
          voltage: v,
        });
      }
    }
    return edges;
  }, [components, conn, nodePositions, simulation.nodeVoltages]);

  return (
    <div className="bench-dot-grid flex h-full flex-col overflow-y-auto p-4">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-bench-border pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-bench-accent">
              Synchronized Electronic Schematic & Netlist •{' '}
              {workMode === 'independent' ? 'Circuit Studio (Free Practice)' : `Exp ${exp?.number ?? ''}`}
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-bench-ink">
              {workMode === 'independent' ? 'Custom Circuit Schematic' : exp?.title}
            </h2>
          </div>
          <div className="rounded-sharp border border-bench-border bg-bench-surface px-3 py-1.5 font-mono text-xs tabular-nums text-bench-muted">
            Nodes: <strong className="text-bench-ink">{conn.nodeCount}</strong> • Parts:{' '}
            <strong className="text-bench-ink">{components.length}</strong> • Wires:{' '}
            <strong className="text-bench-ink">{wires.length}</strong> •{' '}
            <strong className={simulation.converged ? 'text-bench-success' : 'text-bench-amber'}>
              {simulation.converged ? 'Converged' : 'Iter limit'}
            </strong>
          </div>
        </div>

        {/* True Vector Schematic Canvas */}
        <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-bench-ink">
              Interactive IEC Schematic Diagram (Click any symbol to highlight on 3D/2D breadboard)
            </span>
            <span className="font-mono text-bench-muted">
              GND = N0 (0.00 V) • Junction dots show shared electrical nodes
            </span>
          </div>

          {components.length === 0 ? (
            <div className="py-14 text-center text-xs text-bench-muted">
              Breadboard is empty. Drag components onto the 3D Breadboard or choose a CBIT Experiment.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-sharp border border-bench-border bg-bench-panel p-2">
              <svg
                viewBox={`0 0 ${nodePositions.svgWidth} ${nodePositions.svgHeight}`}
                className="mx-auto min-h-[220px] w-full max-w-4xl"
              >
                {/* Orthogonal net connection traces & junction dots */}
                {schematicNetEdges.map((edge) => {
                  const midX = (edge.x1 + edge.x2) / 2;
                  const strokeColor =
                    edge.node === 0
                      ? '#475569'
                      : Math.abs(edge.voltage) > 0.2
                        ? '#0f766e'
                        : '#64748b';
                  return (
                    <g key={edge.key}>
                      <polyline
                        points={`${edge.x1},${edge.y1} ${midX},${edge.y1} ${midX},${edge.y2} ${edge.x2},${edge.y2}`}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={1.6}
                        strokeOpacity={0.75}
                      />
                      <circle cx={edge.x1} cy={edge.y1} r={3} fill={strokeColor} />
                      <circle cx={edge.x2} cy={edge.y2} r={3} fill={strokeColor} />
                      <text
                        x={midX}
                        y={(edge.y1 + edge.y2) / 2 - 4}
                        textAnchor="middle"
                        fontSize={8}
                        fontWeight={600}
                        fill="var(--accent)"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        N{edge.node} ({edge.voltage.toFixed(1)}V)
                      </text>
                    </g>
                  );
                })}

                {/* Electronic Symbols */}
                {components.map((comp) => {
                  const pos = nodePositions.positions.get(comp.id);
                  if (!pos) return null;
                  const isSel = selectedComponentId === comp.id;
                  const def = COMPONENT_LIBRARY[comp.type];
                  const simC = simulation.components[comp.id];
                  return (
                    <g
                      key={comp.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      className="cursor-pointer"
                      onClick={() => selectComponent(comp.id)}
                    >
                      <rect
                        x={-6}
                        y={-6}
                        width={106}
                        height={80}
                        rx={5}
                        fill={isSel ? 'var(--accent-soft)' : 'var(--surface)'}
                        stroke={isSel ? 'var(--accent)' : 'var(--border-strong)'}
                        strokeWidth={isSel ? 2 : 1}
                      />
                      <text
                        x={47}
                        y={8}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={700}
                        fill={isSel ? 'var(--accent)' : 'var(--ink)'}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {comp.label}
                      </text>
                      <g transform="translate(2, 10)" style={{ color: 'var(--ink)' }}>
                        <SchematicSymbolSvg comp={comp} />
                      </g>
                      <text
                        x={47}
                        y={68}
                        textAnchor="middle"
                        fontSize={8}
                        fill="var(--muted)"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {simC ? `${formatCurrent(simC.current)}${simC.region ? ` • ${simC.region}` : ''}` : def?.shortName}
                      </text>
                      {/* Interactive synchronized terminal pins for hover/touch/keyboard inspection */}
                      {def &&
                        (() => {
                          const pinHoles = getComponentPinHoles(comp, def);
                          return def.pins.map((pin, idx) => {
                            const pHole = pinHoles[pin.id];
                            if (!pHole) return null;
                            const px = idx % 2 === 0 ? 12 : 84;
                            const py = 28 + Math.floor(idx / 2) * 12;
                            return (
                              <circle
                                key={`sch-pin-${comp.id}-${pin.id}`}
                                cx={px}
                                cy={py}
                                r={5}
                                fill="var(--surface)"
                                stroke="var(--accent)"
                                strokeWidth={1.3}
                                className="cursor-pointer focus:outline-none"
                                tabIndex={0}
                                role="button"
                                aria-label={`${comp.label} ${pin.label} (${formatHoleLabel(pHole)})`}
                                onMouseEnter={(e) => {
                                  const tData = buildTerminalInspection({
                                    holeId: pHole,
                                    compPin: { comp, pinId: pin.id },
                                    components,
                                    wires,
                                    sim: simulation,
                                    psu,
                                    fg,
                                    conn,
                                    splitRails,
                                  });
                                  setTooltip({
                                    target: { kind: 'terminal', data: tData },
                                    x: e.clientX,
                                    y: e.clientY,
                                  });
                                }}
                                onMouseLeave={() =>
                                  setTooltip((prev) => (prev.pinned ? prev : { target: null, x: 0, y: 0 }))
                                }
                                onFocus={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const tData = buildTerminalInspection({
                                    holeId: pHole,
                                    compPin: { comp, pinId: pin.id },
                                    components,
                                    wires,
                                    sim: simulation,
                                    psu,
                                    fg,
                                    conn,
                                    splitRails,
                                  });
                                  setTooltip({
                                    target: { kind: 'terminal', data: tData },
                                    x: rect.left + rect.width / 2,
                                    y: rect.top + rect.height / 2,
                                    pinned: true,
                                  });
                                }}
                              />
                            );
                          });
                        })()}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Live Netlist Cards + Wire List */}
        {components.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {components.map((comp) => {
              const def = COMPONENT_LIBRARY[comp.type];
              const pins = getComponentPinHoles(comp, def);
              const simC = simulation.components[comp.id];
              const isSel = selectedComponentId === comp.id;
              return (
                <button
                  key={comp.id}
                  onClick={() => selectComponent(comp.id)}
                  className={`rounded-panel border p-3 text-left transition-colors ${
                    isSel
                      ? 'border-bench-accent bg-bench-accent-soft'
                      : 'border-bench-border bg-bench-surface hover:border-bench-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-bench-ink">{comp.label}</span>
                    <span className="rounded-sharp bg-bench-elevated px-1.5 py-0.5 font-mono text-[10px] text-bench-muted">
                      {def.shortName}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
                    {Object.entries(pins).map(([pid, hole]) => {
                      const node = conn.getNodeForHole(hole);
                      const v = simulation.nodeVoltages[node] ?? 0;
                      return (
                        <div key={pid} className="flex justify-between text-bench-muted">
                          <span>
                            {pid.toUpperCase()} (N{node})
                          </span>
                          <span className="text-bench-ink">{formatVoltage(v)}</span>
                        </div>
                      );
                    })}
                    <div className="mt-1.5 flex justify-between border-t border-bench-border pt-1.5 text-bench-accent">
                      <span>Branch I</span>
                      <span>{formatCurrent(simC?.current ?? 0)}</span>
                    </div>
                    {(comp.type === 'resistor' || comp.type === 'variable_resistor') && (
                      <div className="flex justify-between text-bench-muted">
                        <span>Value</span>
                        <span>{formatResistance(comp.props.resistance ?? 1000)}</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Wires Strip */}
        {wires.length > 0 && (
          <div className="rounded-panel border border-bench-border bg-bench-surface p-3">
            <div className="mb-2 text-xs font-semibold text-bench-ink">Active Wires ({wires.length})</div>
            <div className="flex flex-wrap gap-1.5">
              {wires.map((w) => (
                <button
                  key={w.id}
                  onClick={() => selectWire(w.id)}
                  className={`flex items-center gap-1.5 rounded-sharp border px-2 py-1 font-mono text-[10.5px] ${
                    selectedWireId === w.id
                      ? 'border-bench-accent bg-bench-accent-soft text-bench-ink'
                      : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full border border-black/30" style={{ backgroundColor: w.color }} />
                  <span>{w.label ?? `${w.from} → ${w.to}`}</span>
                  <span className="text-bench-accent">({formatCurrent(simulation.wireCurrents[w.id] ?? 0)})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* CBIT Formulae & Reference Strip when in Guided Mode */}
        {exp && workMode !== 'independent' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
              <h3 className="text-xs font-semibold text-bench-ink">CBIT R-26 Governing Formulae</h3>
              <div className="mt-2.5 space-y-2">
                {exp.formulas.map((f) => (
                  <div key={f.label} className="rounded-sharp border border-bench-border bg-bench-panel px-3 py-2">
                    <div className="text-[11px] text-bench-muted">{f.label}</div>
                    <div className="mt-0.5 font-mono text-xs font-medium text-bench-ink">{f.expression}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
              <h3 className="text-xs font-semibold text-bench-ink">Expected Behaviour & Graph Shape</h3>
              <p className="mt-2 text-xs leading-relaxed text-bench-ink">{exp.expectedTrend}</p>
              <p className="mt-2 text-xs leading-relaxed text-bench-muted">{exp.expectedGraphDescription}</p>
            </div>
          </div>
        )}
      </div>
      <HoverTooltip
        target={tooltip.target}
        x={tooltip.x}
        y={tooltip.y}
        pinned={Boolean(tooltip.pinned)}
        onDismiss={() => setTooltip({ target: null, x: 0, y: 0 })}
        onRouteToLowerGnd={(holeId, label) => {
          routeHoleToLowerGroundRail(holeId, label);
          setTooltip({ target: null, x: 0, y: 0 });
        }}
      />
    </div>
  );
};
