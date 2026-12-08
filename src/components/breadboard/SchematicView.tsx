import React from 'react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import { buildBreadboardConnectivity, getComponentPinHoles } from '../../engine/breadboard';
import { formatCurrent, formatResistance, formatVoltage } from '../../engine/colorCode';
import { useLabStore } from '../../store/labStore';

/**
 * Interactive Schematic & Netlist Inspector view showing live simulated branch
 * currents, node potentials, and the CBIT experiment circuit topology.
 */
export const SchematicView: React.FC = () => {
  const { components, wires, activeExperimentId, simulation, selectComponent, selectedComponentId } =
    useLabStore();
  const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
  const conn = React.useMemo(
    () => buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY),
    [components, wires]
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-bench-bg p-5">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <div className="flex items-start justify-between border-b border-bench-border pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-bench-accent">
              Live Netlist & Schematic Representation • Exp {exp?.number}
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-bench-ink">{exp?.title}</h2>
          </div>
          <div className="rounded-sharp border border-bench-border bg-bench-surface px-3 py-1.5 font-mono text-xs tabular-nums text-bench-muted">
            Nodes: <strong className="text-bench-ink">{conn.nodeCount}</strong> • Components:{' '}
            <strong className="text-bench-ink">{components.length}</strong> • Wires:{' '}
            <strong className="text-bench-ink">{wires.length}</strong>
          </div>
        </div>

        {/* Live Schematic Block Graph */}
        <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-bench-ink">
              Active Circuit Components & Live Branch Telemetry
            </span>
            <span className="font-mono text-[11px] text-bench-muted">
              Solver: {simulation.converged ? `Converged (${simulation.iterations} iter)` : 'Iter limit'}
            </span>
          </div>

          {components.length === 0 ? (
            <div className="py-12 text-center text-xs text-bench-muted">
              Breadboard is empty. Add components in 2D view or load an experiment preset.
            </div>
          ) : (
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
                        : 'border-bench-border bg-bench-panel hover:border-bench-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-bench-ink">
                        {comp.label}
                      </span>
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
                      {simC?.region && (
                        <div className="flex justify-between text-bench-amber">
                          <span>Region</span>
                          <span>{simC.region}</span>
                        </div>
                      )}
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
        </div>

        {/* Formulae & Pinout Reference Strip */}
        {exp && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
              <h3 className="text-xs font-semibold text-bench-ink">CBIT R-26 Governing Formulae</h3>
              <div className="mt-2.5 space-y-2">
                {exp.formulas.map((f) => (
                  <div
                    key={f.label}
                    className="rounded-sharp border border-bench-border bg-bench-panel px-3 py-2"
                  >
                    <div className="text-[11px] text-bench-muted">{f.label}</div>
                    <div className="mt-0.5 font-mono text-xs font-medium text-bench-ink">
                      {f.expression}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-panel border border-bench-border bg-bench-surface p-4">
              <h3 className="text-xs font-semibold text-bench-ink">Expected Behaviour & Graph Shape</h3>
              <p className="mt-2 text-xs leading-relaxed text-bench-ink">{exp.expectedTrend}</p>
              <p className="mt-2 text-xs leading-relaxed text-bench-muted">
                {exp.expectedGraphDescription}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
