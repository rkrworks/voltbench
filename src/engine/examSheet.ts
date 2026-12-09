import { COMPONENT_LIBRARY } from '../data/components';
import {
  BREADBOARD_COLS,
  formatHoleLabel,
  getComponentPinHoles,
  parseMainHoleId,
  parseRailHoleId,
  ROW_LETTERS,
} from './breadboard';
import {
  buildConnectionGuide,
  formatComponentValue,
  formatHoleReadable,
  getWireColorName,
} from './connectionGuide';
import { formatCurrent, formatVoltage } from './colorCode';
import { runCircuitSimulation } from './solver';
import {
  DmmState,
  ExperimentPreset,
  ExperimentRecord,
  FunctionGeneratorState,
  HoleId,
  MyRioState,
  OscilloscopeState,
  PowerSupplyState,
} from './types';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function holeToMiniSvg(holeId: HoleId): { x: number; y: number } {
  const padX = 36;
  const pitch = 13.5;
  const topY = 44;
  const botY = 126;
  const main = parseMainHoleId(holeId);
  if (main) {
    const x = padX + (main.col - 1) * pitch;
    const y = main.row < 5 ? topY + main.row * 13 : botY + (main.row - 5) * 13;
    return { x, y };
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    const x = padX + (rail.col - 1) * pitch;
    const yMap = { 'top+': 16, 'top-': 28, 'bot+': 194, 'bot-': 206 };
    return { x, y: yMap[rail.rail] };
  }
  return { x: padX, y: topY };
}

function buildLabelledBreadboardSvg(preset: ExperimentPreset): string {
  const w = 910;
  const h = 224;
  const padX = 36;
  const pitch = 13.5;

  const holesSvg: string[] = [];
  for (let c = 1; c <= BREADBOARD_COLS; c++) {
    const x = padX + (c - 1) * pitch;
    if (c === 1 || c % 5 === 0 || c === BREADBOARD_COLS) {
      holesSvg.push(
        `<text x="${x.toFixed(1)}" y="39" text-anchor="middle" font-size="7" fill="#475569" font-family="monospace">${c}</text>`
      );
      holesSvg.push(
        `<text x="${x.toFixed(1)}" y="188" text-anchor="middle" font-size="7" fill="#475569" font-family="monospace">${c}</text>`
      );
    }
    for (let r = 0; r < 10; r++) {
      const p = holeToMiniSvg(`c${c}r${r}`);
      holesSvg.push(
        `<rect x="${(p.x - 1.8).toFixed(1)}" y="${(p.y - 1.8).toFixed(1)}" width="3.6" height="3.6" rx="0.6" fill="#cbd5e1"/>`
      );
    }
  }

  const rowLabels = ROW_LETTERS.map((l, idx) => {
    const y = idx < 5 ? 47 + idx * 13 : 129 + (idx - 5) * 13;
    return `<text x="18" y="${y}" text-anchor="middle" font-size="8" font-weight="700" fill="#334155" font-family="monospace">${l.toUpperCase()}</text>`;
  }).join('');

  const wiresSvg = preset.wires
    .map((wire, idx) => {
      const p1 = holeToMiniSvg(wire.from);
      const p2 = holeToMiniSvg(wire.to);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 - Math.min(26, Math.max(8, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.14));
      return `
        <path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="${wire.color}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="${p1.x.toFixed(1)}" cy="${p1.y.toFixed(1)}" r="2.2" fill="${wire.color}"/>
        <circle cx="${p2.x.toFixed(1)}" cy="${p2.y.toFixed(1)}" r="2.2" fill="${wire.color}"/>
        <text x="${mx.toFixed(1)}" y="${(my - 2).toFixed(1)}" text-anchor="middle" font-size="6.5" font-weight="700" fill="#0f172a" font-family="monospace">W${idx + 1}</text>
      `;
    })
    .join('');

  const compsSvg = preset.components
    .map((comp) => {
      const def = COMPONENT_LIBRARY[comp.type];
      if (!def) return '';
      const pins = Object.values(getComponentPinHoles(comp, def)).map(holeToMiniSvg);
      const minX = Math.min(...pins.map((p) => p.x));
      const maxX = Math.max(...pins.map((p) => p.x));
      const minY = Math.min(...pins.map((p) => p.y));
      const maxY = Math.max(...pins.map((p) => p.y));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const bw = Math.max(18, maxX - minX + 10);
      const bh = Math.max(14, maxY - minY + 10);
      const fill = comp.type === 'ground' ? '#0f172a' : def.isDip ? '#1e293b' : '#0f766e';
      return `
        <rect x="${(cx - bw / 2).toFixed(1)}" y="${(cy - bh / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${fill}" fill-opacity="0.9" stroke="#0f172a" stroke-width="0.9"/>
        <text x="${cx.toFixed(1)}" y="${(cy + 2.5).toFixed(1)}" text-anchor="middle" font-size="7.2" font-weight="700" fill="#ffffff" font-family="monospace">${escapeHtml(comp.label)}</text>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="border:1px solid #cbd5e1;border-radius:6px;background:#fafaf9;">
    <line x1="${padX}" y1="12" x2="${w - 24}" y2="12" stroke="#ef4444" stroke-width="1.5"/>
    <line x1="${padX}" y1="31" x2="${w - 24}" y2="31" stroke="#0f172a" stroke-width="1.5"/>
    <text x="16" y="18" font-size="7.5" font-weight="700" fill="#ef4444" font-family="monospace">+V</text>
    <text x="12" y="30" font-size="7" font-weight="700" fill="#0f172a" font-family="monospace">GND</text>
    <rect x="${padX - 6}" y="104" width="${w - padX - 18}" height="14" rx="2" fill="#e2e8f0"/>
    <text x="${w / 2}" y="113.5" text-anchor="middle" font-size="7" fill="#64748b" font-family="monospace">CENTRAL DIP ISOLATION TRENCH</text>
    <line x1="${padX}" y1="191" x2="${w - 24}" y2="191" stroke="#ef4444" stroke-width="1.5"/>
    <line x1="${padX}" y1="210" x2="${w - 24}" y2="210" stroke="#0f172a" stroke-width="1.5"/>
    <text x="16" y="196" font-size="7.5" font-weight="700" fill="#ef4444" font-family="monospace">+V</text>
    <text x="12" y="209" font-size="7" font-weight="700" fill="#0f172a" font-family="monospace">GND</text>
    ${rowLabels}
    ${holesSvg.join('')}
    ${wiresSvg}
    ${compsSvg}
  </svg>`;
}

/**
 * Generates a complete, self-contained printable Exam Sheet HTML document (Print-to-PDF ready)
 * containing: component list, wire connection table, labelled breadboard diagram, and
 * live-simulated expected readings table.
 */
export function generateExamSheetHtml(
  exp: ExperimentRecord,
  useAlt = false
): string {
  const preset: ExperimentPreset = useAlt && exp.altPreset ? exp.altPreset : exp.preset;
  const guide = buildConnectionGuide(exp, useAlt);
  const wireSteps = guide.filter((s) => s.kind === 'wire');

  const psu: PowerSupplyState = {
    enabled: true,
    chAVoltage: 5,
    chACurrentLimit: 1,
    chBVoltage: 5,
    chBCurrentLimit: 1,
    dualRailEnabled: true,
    acTransformerEnabled: false,
    acRmsVoltage: 9,
    acFrequency: 50,
    ...(preset.powerSupply ?? {}),
  };
  const fg: FunctionGeneratorState = {
    enabled: false,
    waveform: 'sine',
    frequency: 1000,
    amplitudeVpp: 10,
    dcOffset: 0,
    ...(preset.funcGen ?? {}),
  };
  const dmm: DmmState = {
    mode: 'DCV',
    redProbe: null,
    blackProbe: null,
    range: 'AUTO',
    ...(preset.dmm ?? {}),
  };
  const scope: OscilloscopeState = {
    enabled: false,
    ch1Probe: null,
    ch2Probe: null,
    ch1VoltsPerDiv: 2,
    ch2VoltsPerDiv: 2,
    timePerDivMs: 0.5,
    ch1Coupling: 'DC',
    ch2Coupling: 'DC',
    xyMode: false,
    triggerLevel: 0,
    paused: false,
    ...(preset.scope ?? {}),
  };
  const myrio: MyRioState = {
    enabled: false,
    mode: 'ldr_pwm',
    thresholdTempC: 35,
    baudRate: 9600,
    uartLog: [],
    ...(preset.myrio ?? {}),
  };

  const sim = runCircuitSimulation({
    components: preset.components,
    wires: preset.wires,
    psu,
    fg,
    dmm,
    scope,
    myrio,
  });

  const compRows = preset.components
    .map((c, i) => {
      const def = COMPONENT_LIBRARY[c.type];
      const pinHoles = def ? getComponentPinHoles(c, def) : {};
      const pinStr = def
        ? def.pins.map((p) => `${p.label}: ${formatHoleLabel(pinHoles[p.id])}`).join('; ')
        : formatHoleLabel(`c${c.col}r${c.row}`);
      return `<tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(c.label)}</strong></td>
        <td>${escapeHtml(def?.name ?? c.type)}</td>
        <td>${escapeHtml(formatComponentValue(c))}</td>
        <td class="mono">${escapeHtml(pinStr)}</td>
      </tr>`;
    })
    .join('');

  const wireRows = wireSteps
    .map((w, i) => {
      return `<tr>
        <td class="mono">W${i + 1}</td>
        <td>${escapeHtml(w.fromDesc ?? formatHoleReadable(w.fromHole ?? ''))}</td>
        <td>${escapeHtml(w.toDesc ?? formatHoleReadable(w.toHole ?? ''))}</td>
        <td><span class="swatch" style="background:${w.wireColor ?? '#1e293b'}"></span>${escapeHtml(w.wireColorName ?? getWireColorName(w.wireColor ?? ''))}</td>
        <td>${escapeHtml(w.reason)}</td>
      </tr>`;
    })
    .join('');

  const readingRows = preset.components
    .filter((c) => c.type !== 'ground')
    .map((c) => {
      const res = sim.components[c.id];
      if (!res) return '';
      const pinV = Object.entries(res.pinVoltages)
        .map(([k, v]) => `${k.toUpperCase()}=${formatVoltage(v)}`)
        .join(', ');
      return `<tr>
        <td><strong>${escapeHtml(c.label)}</strong> (${escapeHtml(formatComponentValue(c))})</td>
        <td class="mono">${escapeHtml(pinV)}</td>
        <td class="mono">${escapeHtml(formatCurrent(res.current))}</td>
        <td class="mono">${(res.power * 1000).toFixed(2)} mW</td>
        <td>${escapeHtml(res.region ?? 'Active')}</td>
      </tr>`;
    })
    .join('');

  const diagramSvg = buildLabelledBreadboardSvg(preset);
  const titleSuffix = useAlt && exp.altPresetName ? ` — ${exp.altPresetName}` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VoltBench Exam Sheet — Exp ${escapeHtml(exp.number)}: ${escapeHtml(exp.shortTitle)}${escapeHtml(titleSuffix)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 24px auto; max-width: 960px; padding: 0 20px; line-height: 1.45; font-size: 12.5px; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f766e; padding-bottom: 10px; margin-bottom: 16px; }
    h1 { font-size: 18px; margin: 0; color: #0f172a; }
    h2 { font-size: 13.5px; margin: 18px 0 8px; color: #0f766e; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .meta { font-family: monospace; font-size: 11px; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
    .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: middle; border: 1px solid rgba(0,0,0,0.25); }
    .banner { background: #f8fafc; border: 1px solid #cbd5e1; border-left: 3px solid #0f766e; padding: 8px 12px; margin-bottom: 12px; }
    .print-bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; }
    .btn { background: #0f766e; color: #fff; border: none; border-radius: 4px; padding: 6px 12px; font-size: 12px; cursor: pointer; font-weight: 600; }
    @media print { .print-bar { display: none; } body { margin: 0; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <header>
    <div>
      <div class="meta">VOLTBENCH • CBIT R-26 BASIC ELECTRONICS LAB • EXAM CONNECTION SHEET</div>
      <h1>Exp ${escapeHtml(exp.number)}: ${escapeHtml(exp.title)}${escapeHtml(titleSuffix)}</h1>
    </div>
    <div class="meta">Source: ${escapeHtml(exp.sourcePages)}</div>
  </header>

  <div class="banner">
    <strong>Aim:</strong> ${escapeHtml(exp.aim)}<br/>
    <strong>GND Rule:</strong> All 0 V ground return wires are strictly <strong>Black</strong>. Never connect a signal or +V wire into a GND terminal.
  </div>

  <h2>1. Labelled Breadboard Layout Diagram</h2>
  ${diagramSvg}

  <h2>2. Component List (${preset.components.length} Parts)</h2>
  <table>
    <thead><tr><th>#</th><th>Ref</th><th>Component</th><th>Value / Part No.</th><th>Breadboard Pin Holes</th></tr></thead>
    <tbody>${compRows}</tbody>
  </table>

  <h2>3. Wire Connection Table (${wireSteps.length} Connections)</h2>
  <table>
    <thead><tr><th>Wire</th><th>From</th><th>To</th><th>Colour</th><th>Purpose</th></tr></thead>
    <tbody>${wireRows}</tbody>
  </table>

  <h2>4. Expected Simulated Readings (Nominal Preset)</h2>
  <table>
    <thead><tr><th>Component</th><th>Pin Voltages</th><th>Branch Current</th><th>Power</th><th>State / Region</th></tr></thead>
    <tbody>${readingRows}</tbody>
  </table>
</body>
</html>`;
}
