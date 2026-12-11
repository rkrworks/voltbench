import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Copy,
  Download,
  Layers,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  RotateCw,
  Trash2,
  Waypoints,
  ZoomIn,
  ZoomOut,
  Zap,
} from 'lucide-react';
import { COMPONENT_LIBRARY } from '../../data/components';
import { EXPERIMENTS } from '../../data/experiments';
import {
  BREADBOARD_COLS,
  buildBreadboardConnectivity,
  clampComponentAnchor,
  findComponentOverlap,
  formatHoleLabel,
  getComponentFootprint,
  getComponentPinHoles,
  makeMainHoleId,
  makeRailHoleId,
  parseMainHoleId,
  parseRailHoleId,
  RAIL_COLS,
  ROW_LETTERS,
} from '../../engine/breadboard';
import {
  formatCapacitance,
  formatInductance,
  formatResistance,
  getCapacitor3DigitCode,
  getResistorColorBands,
} from '../../engine/colorCode';
import { buildConnectionGuide } from '../../engine/connectionGuide';
import { buildComponentExplanation, buildWireExplanation } from '../../engine/explanations';
import { getGroundPinHoles, isDownwardGroundWire } from '../../engine/gnd';
import { buildTerminalInspection } from '../../engine/terminalTooltip';
import { HeatmapMode, HoleId, PlacedComponent, WireColor } from '../../engine/types';
import { useLabStore } from '../../store/labStore';
import { HoverTooltip, HoverTooltipTarget } from './HoverTooltip';

// Breadboard SVG geometry constants
const PITCH = 18;
const BOARD_PAD_X = 48;
const BOARD_PAD_Y = 34;
const BOARD_W = BOARD_PAD_X * 2 + (BREADBOARD_COLS - 1) * PITCH; // 1212
const RAIL_TOP_POS_Y = BOARD_PAD_Y + 14;
const RAIL_TOP_NEG_Y = BOARD_PAD_Y + 32;
const MAIN_TOP_Y = BOARD_PAD_Y + 66; // rows 0..4 (a..e)
const TRENCH_GAP = 32; // central IC gap between row 4 (e) and row 5 (f)
const MAIN_BOT_Y = MAIN_TOP_Y + 4 * PITCH + TRENCH_GAP; // rows 5..9 (f..j)
const RAIL_BOT_POS_Y = MAIN_BOT_Y + 4 * PITCH + 34;
const RAIL_BOT_NEG_Y = RAIL_BOT_POS_Y + 18;
const BOARD_H = RAIL_BOT_NEG_Y + 32;

const WIRE_COLORS: { hex: WireColor; name: string }[] = [
  { hex: '#ef4444', name: 'Red (+V)' },
  { hex: '#1e293b', name: 'Black (GND)' },
  { hex: '#eab308', name: 'Yellow' },
  { hex: '#22c55e', name: 'Green' },
  { hex: '#3b82f6', name: 'Blue' },
  { hex: '#f97316', name: 'Orange' },
  { hex: '#06b6d4', name: 'Cyan' },
  { hex: '#e2e8f0', name: 'White' },
];

export function holeToXY(holeId: HoleId): { x: number; y: number } {
  const main = parseMainHoleId(holeId);
  if (main) {
    const x = BOARD_PAD_X + (main.col - 1) * PITCH;
    const y =
      main.row < 5
        ? MAIN_TOP_Y + main.row * PITCH
        : MAIN_BOT_Y + (main.row - 5) * PITCH;
    return { x, y };
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    const x = BOARD_PAD_X + (rail.col - 1) * PITCH;
    const yMap = {
      'top+': RAIL_TOP_POS_Y,
      'top-': RAIL_TOP_NEG_Y,
      'bot+': RAIL_BOT_POS_Y,
      'bot-': RAIL_BOT_NEG_Y,
    };
    return { x, y: yMap[rail.rail] };
  }
  return { x: BOARD_PAD_X, y: MAIN_TOP_Y };
}

function xyToNearestMainHole(x: number, y: number): { col: number; row: number } {
  const col = Math.max(1, Math.min(BREADBOARD_COLS, Math.round((x - BOARD_PAD_X) / PITCH) + 1));
  const midY = (MAIN_TOP_Y + 4 * PITCH + MAIN_BOT_Y) / 2;
  let row: number;
  if (y < midY) {
    row = Math.max(0, Math.min(4, Math.round((y - MAIN_TOP_Y) / PITCH)));
  } else {
    row = Math.max(5, Math.min(9, 5 + Math.round((y - MAIN_BOT_Y) / PITCH)));
  }
  return { col, row };
}

function xyToNearestAnyHole(x: number, y: number): HoleId {
  if (y < MAIN_TOP_Y - 12 || y > MAIN_BOT_Y + 4 * PITCH + 12) {
    const railCandidates: { rail: 'top+' | 'top-' | 'bot+' | 'bot-'; y: number }[] = [
      { rail: 'top+', y: RAIL_TOP_POS_Y },
      { rail: 'top-', y: RAIL_TOP_NEG_Y },
      { rail: 'bot+', y: RAIL_BOT_POS_Y },
      { rail: 'bot-', y: RAIL_BOT_NEG_Y },
    ];
    let bestRail = railCandidates[0].rail;
    let bestDy = Infinity;
    for (const rc of railCandidates) {
      const dy = Math.abs(y - rc.y);
      if (dy < bestDy) {
        bestDy = dy;
        bestRail = rc.rail;
      }
    }
    const rawCol = Math.round((x - BOARD_PAD_X) / PITCH) + 1;
    let bestCol = RAIL_COLS[0];
    let bestDx = Infinity;
    for (const c of RAIL_COLS) {
      const dx = Math.abs(c - rawCol);
      if (dx < bestDx) {
        bestDx = dx;
        bestCol = c;
      }
    }
    return makeRailHoleId(bestRail, bestCol);
  }
  const { col, row } = xyToNearestMainHole(x, y);
  return makeMainHoleId(col, row);
}

function get2DHeatmapStroke(
  mode: HeatmapMode,
  v: number,
  current: number,
  netNode: number,
  fallback: string
): string {
  if (mode === 'off') return fallback;
  if (mode === 'voltage') {
    if (Math.abs(v) < 0.05) return '#475569';
    if (v > 0) return v > 7 ? '#ef4444' : v > 3 ? '#f59e0b' : '#22c55e';
    return '#3b82f6';
  }
  if (mode === 'current') {
    const a = Math.abs(current);
    if (a < 1e-4) return '#475569';
    return a > 0.015 ? '#ef4444' : '#f59e0b';
  }
  if (mode === 'connectivity') {
    if (netNode === 0) return '#0f172a';
    const hues = ['#0d9488', '#2563eb', '#d97706', '#9333ea', '#16a34a', '#dc2626', '#0891b2'];
    return hues[netNode % hues.length];
  }
  return fallback;
}

interface StaticGridProps {
  isDark: boolean;
  splitRails: boolean;
  onHoleEnter: (hole: HoleId, clientX: number, clientY: number) => void;
  onHoleLeave: () => void;
  onHoleClick: (hole: HoleId) => void;
  onHoleFocus: (hole: HoleId, el: Element) => void;
}

const StaticBreadboardGrid = React.memo<StaticGridProps>(
  ({ isDark, splitRails, onHoleEnter, onHoleLeave, onHoleClick, onHoleFocus }) => {
    const boardBg = isDark ? '#161b24' : '#f4f1e8';
    const boardStroke = isDark ? '#2a3342' : '#cfc8b6';
    const holeFill = isDark ? '#0a0d12' : '#2d2b26';
    const trenchFill = isDark ? '#0e1219' : '#e6e1d3';
    const textSilk = isDark ? '#78869b' : '#57534e';
    const splitMidX = BOARD_PAD_X + 31 * PITCH;
    const gndRailStroke = isDark ? '#3b82f6' : '#1d4ed8';

    const renderStripe = (y: number, color: string, width = 2.2) => {
      if (!splitRails) {
        return (
          <line
            x1={BOARD_PAD_X}
            y1={y}
            x2={BOARD_W - BOARD_PAD_X}
            y2={y}
            stroke={color}
            strokeWidth={width}
            opacity={0.9}
          />
        );
      }
      return (
        <g>
          <line x1={BOARD_PAD_X} y1={y} x2={splitMidX - 10} y2={y} stroke={color} strokeWidth={width} opacity={0.9} />
          <line x1={splitMidX + 10} y1={y} x2={BOARD_W - BOARD_PAD_X} y2={y} stroke={color} strokeWidth={width} opacity={0.9} />
          <rect x={splitMidX - 4} y={y - 3} width={8} height={6} rx={1} fill={boardStroke} opacity={0.75} />
        </g>
      );
    };

    return (
      <g>
        {/* 840-Point Breadboard Outer Chassis */}
        <rect
          x={10}
          y={10}
          width={BOARD_W - 20}
          height={BOARD_H - 20}
          rx={10}
          fill={boardBg}
          stroke={boardStroke}
          strokeWidth={2}
          data-bg="true"
        />

        {/* Top Power Rail Stripes (+V Red, −/GND Blue) */}
        {renderStripe(RAIL_TOP_POS_Y - 7, '#ef4444', 2)}
        {renderStripe(RAIL_TOP_NEG_Y + 7, gndRailStroke, 2.3)}
        <text x={28} y={RAIL_TOP_POS_Y + 4} fontSize={12} fontWeight={700} fill="#ef4444">+</text>
        <text x={20} y={RAIL_TOP_NEG_Y + 3.5} fontSize={7.5} fontWeight={700} fill={gndRailStroke} fontFamily="JetBrains Mono, monospace">−GND</text>

        {/* Bottom Power Rail Stripes (+V Red, −/GND Blue) */}
        {renderStripe(RAIL_BOT_POS_Y - 7, '#ef4444', 2)}
        {renderStripe(RAIL_BOT_NEG_Y + 7, gndRailStroke, 2.5)}
        <text x={28} y={RAIL_BOT_POS_Y + 4} fontSize={12} fontWeight={700} fill="#ef4444">+</text>
        <text x={20} y={RAIL_BOT_NEG_Y + 3.5} fontSize={7.5} fontWeight={700} fill={gndRailStroke} fontFamily="JetBrains Mono, monospace">⏚GND</text>

        {/* Central DIP IC Isolation Trench */}
        <rect
          x={BOARD_PAD_X - 8}
          y={MAIN_TOP_Y + 4 * PITCH + 9}
          width={BOARD_W - 2 * BOARD_PAD_X + 16}
          height={TRENCH_GAP - 18}
          rx={3}
          fill={trenchFill}
          stroke={boardStroke}
          strokeWidth={1}
          data-bg="true"
        />
        <text
          x={BOARD_W / 2}
          y={MAIN_TOP_Y + 4 * PITCH + TRENCH_GAP / 2 + 3}
          textAnchor="middle"
          fontSize={8.5}
          fontWeight={600}
          fill={textSilk}
          opacity={0.78}
          fontFamily="JetBrains Mono, monospace"
          className="pointer-events-none select-none"
        >
          VOLTBENCH 840-POINT SOLDERLESS BREADBOARD • CENTRAL IC ISOLATION CHANNEL
        </text>

        {/* Column Numbers (1..63) */}
        {Array.from({ length: BREADBOARD_COLS }, (_, idx) => {
          const col = idx + 1;
          const x = BOARD_PAD_X + idx * PITCH;
          const show = col === 1 || col % 5 === 0 || col === BREADBOARD_COLS;
          if (!show) return null;
          return (
            <g key={`col-${col}`} className="pointer-events-none select-none">
              <text x={x} y={MAIN_TOP_Y - 11} textAnchor="middle" fontSize={8.5} fontWeight={600} fill={textSilk} fontFamily="JetBrains Mono, monospace">
                {col}
              </text>
              <text x={x} y={MAIN_BOT_Y + 4 * PITCH + 18} textAnchor="middle" fontSize={8.5} fontWeight={600} fill={textSilk} fontFamily="JetBrains Mono, monospace">
                {col}
              </text>
            </g>
          );
        })}

        {/* Row Letters (A..E, F..J) */}
        {ROW_LETTERS.map((letter, rIdx) => {
          const y = rIdx < 5 ? MAIN_TOP_Y + rIdx * PITCH + 3 : MAIN_BOT_Y + (rIdx - 5) * PITCH + 3;
          return (
            <g key={`row-${letter}`} className="pointer-events-none select-none">
              <text x={28} y={y} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={textSilk} fontFamily="JetBrains Mono, monospace">
                {letter.toUpperCase()}
              </text>
              <text x={BOARD_W - 28} y={y} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={textSilk} fontFamily="JetBrains Mono, monospace">
                {letter.toUpperCase()}
              </text>
            </g>
          );
        })}

        {/* Power Rail Holes */}
        {(['top+', 'top-', 'bot+', 'bot-'] as const).map((rail) =>
          RAIL_COLS.map((col) => {
            const hId = makeRailHoleId(rail, col);
            const { x, y } = holeToXY(hId);
            return (
              <rect
                key={hId}
                x={x - 3.6}
                y={y - 3.6}
                width={7.2}
                height={7.2}
                rx={1.4}
                fill={holeFill}
                stroke={boardStroke}
                strokeWidth={0.7}
                className="cursor-pointer"
                tabIndex={0}
                role="button"
                aria-label={formatHoleLabel(hId)}
                onMouseEnter={(e) => onHoleEnter(hId, e.clientX, e.clientY)}
                onMouseLeave={onHoleLeave}
                onFocus={(e) => onHoleFocus(hId, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onHoleClick(hId);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onHoleClick(hId);
                }}
              />
            );
          })
        )}

        {/* Main 63x10 Terminal Strip Holes */}
        {Array.from({ length: BREADBOARD_COLS }, (_, cIdx) => {
          const col = cIdx + 1;
          return ROW_LETTERS.map((_, rIdx) => {
            const hId = makeMainHoleId(col, rIdx);
            const { x, y } = holeToXY(hId);
            return (
              <rect
                key={hId}
                x={x - 3.8}
                y={y - 3.8}
                width={7.6}
                height={7.6}
                rx={1.4}
                fill={holeFill}
                stroke={boardStroke}
                strokeWidth={0.7}
                className="cursor-pointer"
                onMouseEnter={(e) => onHoleEnter(hId, e.clientX, e.clientY)}
                onMouseLeave={onHoleLeave}
                onClick={(e) => {
                  e.stopPropagation();
                  onHoleClick(hId);
                }}
              />
            );
          });
        })}
      </g>
    );
  }
);

export const BreadboardCanvas: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const {
    components,
    wires,
    occupancyIndex,
    selectedComponentId,
    selectedWireId,
    activeTool,
    wireColor,
    pendingWireStart,
    hoveredHole,
    currentFlowMode,
    setCurrentFlowMode,
    heatmapMode,
    setHeatmapMode,
    workMode,
    activeExperimentId,
    activeAltPreset,
    replicateStepIndex,
    showVoltageOverlay,
    dmm,
    scope,
    psu,
    fg,
    simulation,
    theme,
    splitRails,
    toggleSplitRails,
    routeHoleToLowerGroundRail,
    activeFaultSession,
    copilotHighlightHoles,
    setActiveTool,
    setWireColor,
    setHoveredHole,
    setShowVoltageOverlay,
    selectComponent,
    selectWire,
    addComponent,
    duplicateComponent,
    beginComponentDrag,
    moveComponent,
    commitComponentDrag,
    cancelComponentDrag,
    rotateComponent,
    tidyLayout,
    removeComponent,
    handleHoleClick,
    cancelWire,
    moveWireEndpoint,
    beginWireRouteDrag,
    updateWireRoute,
    commitWireRouteDrag,
    cancelWireRouteDrag,
    removeWire,
    updateComponentProps,
    pushToast,
  } = useLabStore();

  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [draggingCompId, setDraggingCompId] = useState<string | null>(null);
  const wireDrag2DRef = useRef<{
    wireId: string;
    end: 'from' | 'to' | 'mid';
    startX: number;
    startY: number;
    baseCtrlX: number;
    baseCtrlY: number;
    previewHole: HoleId | null;
  } | null>(null);
  const dragMetaRef = useRef<{
    compId: string;
    grabOffsetX: number;
    grabOffsetY: number;
    origCol: number;
    origRow: number;
    lastValidCol: number;
    lastValidRow: number;
  } | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    compId: string;
    snapCol: number;
    snapRow: number;
    deltaX: number;
    deltaY: number;
    unsnapped: boolean;
    valid: boolean;
  } | null>(null);
  const [cursorSvg, setCursorSvg] = useState<{ x: number; y: number } | null>(null);
  const [tooltip, setTooltip] = useState<{ target: HoverTooltipTarget; x: number; y: number }>({
    target: null,
    x: 0,
    y: 0,
  });
  const [pinnedTooltip, setPinnedTooltip] = useState<{
    target: HoverTooltipTarget;
    x: number;
    y: number;
  } | null>(null);
  const [clickedHole, setClickedHole] = useState<HoleId | null>(null);
  const [clickHighlights, setClickHighlights] = useState<{
    pinHole: HoleId | null;
    wireIds: string[];
    groundWireIds: string[];
    isPositiveRail?: boolean;
    isGroundRail?: boolean;
  }>({ pinHole: null, wireIds: [], groundWireIds: [] });
  const touchTimerRef = useRef<number | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const pendingHoverKeyRef = useRef<string>('');

  const clearTouchTimer = useCallback(() => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  }, []);

  const scheduleTooltip = useCallback(
    (key: string, next: { target: HoverTooltipTarget; x: number; y: number }) => {
      if (hoverTimerRef.current && pendingHoverKeyRef.current !== key) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
      if (!next.target) {
        pendingHoverKeyRef.current = '';
        setTooltip((prev) => (prev.target ? { ...prev, target: null } : prev));
        return;
      }
      if (pendingHoverKeyRef.current === key && !hoverTimerRef.current) {
        setTooltip(next);
        return;
      }
      pendingHoverKeyRef.current = key;
      if (!hoverTimerRef.current) {
        hoverTimerRef.current = window.setTimeout(() => {
          hoverTimerRef.current = null;
          setTooltip(next);
        }, 65);
      }
    },
    []
  );

  const replicateTargetHoles = useMemo<Set<HoleId>>(() => {
    if (workMode !== 'replicate') return new Set();
    const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
    if (!exp) return new Set();
    const guide = buildConnectionGuide(exp, activeAltPreset);
    return new Set(guide[replicateStepIndex]?.targetHoles ?? []);
  }, [workMode, activeExperimentId, activeAltPreset, replicateStepIndex]);

  const gndPinMarkers = useMemo(() => getGroundPinHoles(components, wires), [components, wires]);

  const hideFaultDetails = Boolean(activeFaultSession && !activeFaultSession.submitted);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  // Build connectivity for hover node highlighting
  const conn = useMemo(
    () => buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY, [], splitRails),
    [components, wires, splitRails]
  );

  const selectedRouteableGnd = useMemo(() => {
    if (!selectedComponentId) return null;
    const comp = components.find((c) => c.id === selectedComponentId);
    const def = comp ? COMPONENT_LIBRARY[comp.type] : undefined;
    if (!comp || !def) return null;
    const ph = getComponentPinHoles(comp, def);
    for (const p of def.pins) {
      const h = ph[p.id];
      if (!h) continue;
      const info = buildTerminalInspection({
        holeId: h,
        compPin: { comp, pinId: p.id },
        components,
        wires,
        sim: simulation,
        psu,
        fg,
        conn,
        splitRails,
      });
      if (info.canRouteToLowerGnd) {
        return { holeId: h, compLabel: comp.label, pinLabel: info.terminalName };
      }
    }
    return null;
  }, [selectedComponentId, components, wires, simulation, psu, fg, conn, splitRails]);

  // Highlight ONLY clicked holes/rails/pins (never flash highlights on passive hover)
  const highlightedHoles = useMemo(() => {
    if (!clickedHole) return new Set<HoleId>();
    const allKnown = Object.keys(conn.holeToNode);
    return new Set(conn.getConnectedHoles(clickedHole, allKnown));
  }, [clickedHole, conn]);

  const clientToSvgCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  }, []);

  // Non-passive wheel zoom handler to avoid passive listener warnings
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      setZoom((z) => Math.max(0.55, Math.min(2.6, Number((z * factor).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Track window pointer moves while drawing a rubber-band wire so leaving SVG temporarily never breaks wiring
  useEffect(() => {
    if (!pendingWireStart) {
      setCursorSvg(null);
      return;
    }
    const onWinMove = (e: PointerEvent) => {
      setCursorSvg(clientToSvgCoords(e.clientX, e.clientY));
    };
    window.addEventListener('pointermove', onWinMove);
    return () => window.removeEventListener('pointermove', onWinMove);
  }, [pendingWireStart, clientToSvgCoords]);

  // Escape cancels an active component drag and restores pre-drag coordinates
  useEffect(() => {
    if (!draggingCompId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelComponentDrag();
        dragMetaRef.current = null;
        setDraggingCompId(null);
        setDragGhost(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draggingCompId, cancelComponentDrag]);

  const handleHoleEnter = useCallback(
    (hole: HoleId, clientX: number, clientY: number) => {
      setHoveredHole(hole);
      if (hideFaultDetails) return;
      const tData = buildTerminalInspection({
        holeId: hole,
        components,
        wires,
        sim: simulation,
        psu,
        fg,
        conn,
        splitRails,
      });
      scheduleTooltip(`hole:${hole}`, {
        target: { kind: 'terminal', data: tData },
        x: clientX,
        y: clientY,
      });
    },
    [setHoveredHole, hideFaultDetails, components, wires, simulation, psu, fg, conn, splitRails, scheduleTooltip]
  );
  const handleHoleLeave = useCallback(() => {
    setHoveredHole(null);
    scheduleTooltip('', { target: null, x: 0, y: 0 });
  }, [setHoveredHole, scheduleTooltip]);
  const handleHoleFocus = useCallback(
    (hole: HoleId, el: Element) => {
      setHoveredHole(hole);
      setClickedHole(hole);
      if (hideFaultDetails) return;
      const rect = el.getBoundingClientRect();
      const tData = buildTerminalInspection({
        holeId: hole,
        components,
        wires,
        sim: simulation,
        psu,
        fg,
        conn,
        splitRails,
      });
      setClickHighlights({
        pinHole: hole,
        wireIds: tData.connectedWireIds,
        groundWireIds: tData.groundPathWireIds,
        isPositiveRail: tData.railInfo ? tData.polarity === 'positive' : false,
        isGroundRail: tData.railInfo ? tData.polarity === 'ground' || tData.polarity === 'negative' : false,
      });
      setPinnedTooltip({
        target: { kind: 'terminal', data: tData },
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    },
    [setHoveredHole, hideFaultDetails, components, wires, simulation, psu, fg, conn, splitRails]
  );
  const handleHoleClickCb = useCallback(
    (hole: HoleId) => {
      if (activeTool === 'select' && !pendingWireStart) {
        selectComponent(null);
        selectWire(null);
        setClickedHole(hole);
        if (!hideFaultDetails) {
          const tData = buildTerminalInspection({
            holeId: hole,
            components,
            wires,
            sim: simulation,
            psu,
            fg,
            conn,
            splitRails,
          });
          setClickHighlights({
            pinHole: hole,
            wireIds: tData.connectedWireIds,
            groundWireIds: tData.groundPathWireIds,
            isPositiveRail: tData.railInfo ? tData.polarity === 'positive' : false,
            isGroundRail: tData.railInfo ? tData.polarity === 'ground' || tData.polarity === 'negative' : false,
          });
        }
        return;
      }
      handleHoleClick(hole);
    },
    [activeTool, pendingWireStart, selectComponent, selectWire, hideFaultDetails, components, wires, simulation, psu, fg, conn, splitRails, handleHoleClick]
  );

  const handlePointerDownCanvas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsPanning(true);
      panStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      return;
    }
    if (e.target === svgRef.current || (e.target as Element).getAttribute('data-bg') === 'true') {
      selectComponent(null);
      selectWire(null);
      setClickedHole(null);
      setClickHighlights({ pinHole: null, wireIds: [], groundWireIds: [] });
      setPinnedTooltip(null);
      if (pendingWireStart) cancelWire();
    }
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isPanning) {
      setPan({
        x: panStart.current.panX + (e.clientX - panStart.current.x),
        y: panStart.current.panY + (e.clientY - panStart.current.y),
      });
      return;
    }
    if (draggingCompId && dragMetaRef.current) {
      const meta = dragMetaRef.current;
      const comp = components.find((c) => c.id === meta.compId);
      const def = comp ? COMPONENT_LIBRARY[comp.type] : undefined;
      if (!comp || !def) return;

      const coords = clientToSvgCoords(e.clientX, e.clientY);
      const targetX = coords.x - meta.grabOffsetX;
      const targetY = coords.y - meta.grabOffsetY;
      const nearest = xyToNearestMainHole(targetX, targetY);
      const clamped = clampComponentAnchor(nearest.col, nearest.row, comp.rotation, def);
      const conflict = findComponentOverlap(
        { id: comp.id, type: comp.type, col: clamped.col, row: clamped.row, rotation: comp.rotation },
        components,
        COMPONENT_LIBRARY,
        occupancyIndex
      );
      const valid = conflict === null;
      const unsnapped = e.shiftKey;

      if (valid && !unsnapped) {
        if (clamped.col !== comp.col || clamped.row !== comp.row) {
          moveComponent(comp.id, clamped.col, clamped.row, true);
        }
        meta.lastValidCol = clamped.col;
        meta.lastValidRow = clamped.row;
      }

      const baseXY = holeToXY(makeMainHoleId(valid && !unsnapped ? clamped.col : comp.col, valid && !unsnapped ? clamped.row : comp.row));
      const snapXY = holeToXY(makeMainHoleId(clamped.col, clamped.row));
      const deltaX = unsnapped ? targetX - baseXY.x : snapXY.x - baseXY.x;
      const deltaY = unsnapped ? targetY - baseXY.y : snapXY.y - baseXY.y;

      setDragGhost({
        compId: comp.id,
        snapCol: clamped.col,
        snapRow: clamped.row,
        deltaX,
        deltaY,
        unsnapped,
        valid,
      });
    } else if (wireDrag2DRef.current) {
      const wd = wireDrag2DRef.current;
      const coords = clientToSvgCoords(e.clientX, e.clientY);
      if (wd.end === 'mid') {
        const dx = (coords.x - wd.startX) / 70;
        const dy = -(coords.y - wd.startY) / 70;
        updateWireRoute(
          wd.wireId,
          [{ x: Number((wd.baseCtrlX + dx).toFixed(3)), y: Number((wd.baseCtrlY + dy).toFixed(3)), z: 0 }],
          true
        );
      } else {
        const hole = xyToNearestAnyHole(coords.x, coords.y);
        wd.previewHole = hole;
        setHoveredHole(hole);
      }
    }
  };

  const handlePointerUpOrCancelCanvas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
    setIsPanning(false);

    if (wireDrag2DRef.current) {
      const wd = wireDrag2DRef.current;
      if (e.type === 'pointercancel') {
        cancelWireRouteDrag();
      } else if (wd.end === 'mid') {
        commitWireRouteDrag();
      } else if (wd.previewHole) {
        moveWireEndpoint(wd.wireId, wd.end, wd.previewHole);
      }
      wireDrag2DRef.current = null;
    }

    if (draggingCompId && dragMetaRef.current) {
      const meta = dragMetaRef.current;
      if (e.type === 'pointercancel') {
        cancelComponentDrag();
      } else if (dragGhost && dragGhost.valid) {
        moveComponent(meta.compId, dragGhost.snapCol, dragGhost.snapRow, true);
        commitComponentDrag();
      } else {
        moveComponent(meta.compId, meta.lastValidCol, meta.lastValidRow, true);
        commitComponentDrag();
        pushToast('warning', 'Slot occupied — snapped back to last free position.');
      }
    }
    dragMetaRef.current = null;
    setDraggingCompId(null);
    setDragGhost(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const compType = e.dataTransfer.getData('application/x-voltbench-comp');
    if (!compType || !(compType in COMPONENT_LIBRARY)) return;
    const coords = clientToSvgCoords(e.clientX, e.clientY);
    const { col, row } = xyToNearestMainHole(coords.x, coords.y);
    const placed = addComponent(compType as keyof typeof COMPONENT_LIBRARY, col, row, true);
    if (placed) {
      const shifted = placed.col !== col || placed.row !== row;
      pushToast(
        'info',
        `${shifted ? 'Nearest free slot picked — placed' : 'Placed'} ${COMPONENT_LIBRARY[compType as keyof typeof COMPONENT_LIBRARY].shortName} at ${ROW_LETTERS[placed.row].toUpperCase()}${placed.col}`
      );
    }
  };

  const exportSvgImage = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltbench-breadboard-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported breadboard circuit SVG.');
  };

  const renderComponentVisual = (comp: PlacedComponent) => {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) return null;
    const pinHoles = getComponentPinHoles(comp, def);
    const pinCoords = Object.entries(pinHoles).map(([pid, h]) => ({
      pid,
      hole: h,
      ...holeToXY(h),
    }));
    const isSelected = selectedComponentId === comp.id;
    const simComp = simulation.components[comp.id];

    const xs = pinCoords.map((p) => p.x);
    const ys = pinCoords.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const p0 = pinCoords[0];
    const p1 = pinCoords[1];
    const angleDeg =
      p0 && p1 ? (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI : 0;

    return (
      <g
        key={comp.id}
        className="cursor-grab active:cursor-grabbing"
        onMouseEnter={(e) => {
          if (draggingCompId || hideFaultDetails) return;
          const data = buildComponentExplanation(comp, components, wires, simulation);
          if (data) setTooltip({ target: { kind: 'component', data }, x: e.clientX, y: e.clientY });
        }}
        onMouseMove={(e) => {
          if (draggingCompId) return;
          setTooltip((prev) =>
            prev.target?.kind === 'component' ? { ...prev, x: e.clientX, y: e.clientY } : prev
          );
        }}
        onMouseLeave={() =>
          setTooltip((prev) => (prev.target?.kind === 'component' ? { ...prev, target: null } : prev))
        }
        onTouchStart={(e) => {
          if (hideFaultDetails) return;
          const touch = e.touches[0];
          if (!touch) return;
          clearTouchTimer();
          touchTimerRef.current = window.setTimeout(() => {
            const data = buildComponentExplanation(comp, components, wires, simulation);
            if (data) setTooltip({ target: { kind: 'component', data }, x: touch.clientX, y: touch.clientY });
          }, 380);
        }}
        onTouchEnd={clearTouchTimer}
        onPointerDown={(e) => {
          clearTouchTimer();
          setTooltip((prev) => ({ ...prev, target: null }));
          if (e.button !== 0 || e.shiftKey) return;
          e.stopPropagation();
          if (activeTool === 'select') {
            selectComponent(comp.id);
            setClickedHole(null);
            const firstPin = pinCoords[0];
            if (firstPin && !hideFaultDetails) {
              const firstData = buildTerminalInspection({
                holeId: firstPin.hole,
                compPin: { comp, pinId: firstPin.pid },
                components,
                wires,
                sim: simulation,
                psu,
                fg,
                conn,
                splitRails,
              });
              setClickHighlights({
                pinHole: null,
                wireIds: firstData.connectedWireIds,
                groundWireIds: firstData.groundPathWireIds,
              });
            }
            const coords = clientToSvgCoords(e.clientX, e.clientY);
            const anchorXY = holeToXY(makeMainHoleId(comp.col, comp.row));
            dragMetaRef.current = {
              compId: comp.id,
              grabOffsetX: coords.x - anchorXY.x,
              grabOffsetY: coords.y - anchorXY.y,
              origCol: comp.col,
              origRow: comp.row,
              lastValidCol: comp.col,
              lastValidRow: comp.row,
            };
            beginComponentDrag(comp.id);
            setDraggingCompId(comp.id);
            setDragGhost({
              compId: comp.id,
              snapCol: comp.col,
              snapRow: comp.row,
              deltaX: 0,
              deltaY: 0,
              unsnapped: false,
              valid: true,
            });
            svgRef.current?.setPointerCapture?.(e.pointerId);
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (comp.type === 'switch_spst' || comp.type === 'push_button') {
            updateComponentProps(comp.id, { closed: !comp.props.closed });
          } else if (comp.type === 'switch_spdt') {
            updateComponentProps(comp.id, {
              spdtThrow: comp.props.spdtThrow === 'A' ? 'B' : 'A',
            });
          } else {
            rotateComponent(comp.id);
          }
        }}
      >
        {/* Generous transparent hit box so grabbing anywhere on component body drags smoothly */}
        <rect
          x={minX - 6}
          y={minY - 11}
          width={Math.max(24, maxX - minX + 12)}
          height={Math.max(24, maxY - minY + 22)}
          rx={4}
          fill="transparent"
        />

        {/* Selection bounding halo */}
        {isSelected && (
          <rect
            x={minX - 10}
            y={minY - 12}
            width={Math.max(24, maxX - minX + 20)}
            height={Math.max(24, maxY - minY + 24)}
            rx={5}
            fill="rgba(20, 184, 166, 0.13)"
            stroke="#14b8a6"
            strokeWidth={1.6}
            strokeDasharray="4 2"
          />
        )}

        {/* Metallic component leads to breadboard holes */}
        {!def.isDip &&
          pinCoords.map((p) => (
            <g key={p.pid}>
              <line
                x1={p.x}
                y1={p.y}
                x2={cx}
                y2={cy}
                stroke={isDark ? '#94a3b8' : '#475569'}
                strokeWidth={2}
              />
              <circle cx={p.x} cy={p.y} r={3.3} fill="#cbd5e1" stroke="#334155" strokeWidth={0.9} />
            </g>
          ))}

        {/* Specific component graphics */}
        {(comp.type === 'resistor' || comp.type === 'variable_resistor') && (() => {
          const bands = getResistorColorBands(comp.props.resistance ?? 1000);
          return (
            <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
              <rect
                x={-20}
                y={-6.5}
                width={40}
                height={13}
                rx={4}
                fill={comp.type === 'variable_resistor' ? '#2563eb' : '#d6b98c'}
                stroke="#475569"
                strokeWidth={1}
              />
              {comp.type === 'resistor' ? (
                <>
                  <rect x={-13} y={-6} width={3.5} height={12} fill={bands[0]} />
                  <rect x={-6} y={-6} width={3.5} height={12} fill={bands[1]} />
                  <rect x={1} y={-6} width={3.5} height={12} fill={bands[2]} />
                  <rect x={10} y={-6} width={3.5} height={12} fill={bands[3]} />
                </>
              ) : (
                <>
                  <line x1={-12} y1={9} x2={12} y2={-9} stroke="#f59e0b" strokeWidth={1.8} />
                  <polygon points="12,-9 6,-8 10,-3" fill="#f59e0b" />
                </>
              )}
            </g>
          );
        })()}

        {comp.type === 'potentiometer' && (
          <g transform={`translate(${cx}, ${cy})`}>
            <rect x={-16} y={-12} width={32} height={24} rx={4} fill="#1d4ed8" stroke="#93c5fd" strokeWidth={1} />
            <circle cx={0} cy={0} r={7} fill="#e2e8f0" stroke="#334155" strokeWidth={1} />
            <line
              x1={0}
              y1={0}
              x2={Math.cos(((comp.props.wiper ?? 0.5) * 240 - 210) * (Math.PI / 180)) * 5.5}
              y2={Math.sin(((comp.props.wiper ?? 0.5) * 240 - 210) * (Math.PI / 180)) * 5.5}
              stroke="#0f172a"
              strokeWidth={2}
            />
          </g>
        )}

        {comp.type === 'capacitor_ceramic' && (
          <g transform={`translate(${cx}, ${cy})`}>
            <circle r={10} fill="#d97706" stroke="#78350f" strokeWidth={1.2} />
            <text textAnchor="middle" dy={3.5} fontSize={7.5} fontWeight={700} fill="#fff">
              {getCapacitor3DigitCode(comp.props.capacitance ?? 1e-7)}
            </text>
          </g>
        )}

        {comp.type === 'capacitor_electrolytic' && (
          <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
            <rect x={-11} y={-11} width={22} height={22} rx={11} fill="#1e293b" stroke="#64748b" strokeWidth={1.2} />
            <path d="M 4 -10 A 10 10 0 0 1 4 10 L 4 -10 Z" fill="#cbd5e1" />
            <text x={-6} y={3} fontSize={8} fontWeight={700} fill="#ef4444">+</text>
            <text x={5} y={3} fontSize={8} fontWeight={700} fill="#0f172a">−</text>
          </g>
        )}

        {comp.type === 'inductor' && (
          <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
            <rect x={-20} y={-6} width={40} height={12} rx={5} fill="#0f766e" stroke="#134e4a" strokeWidth={1} />
            <path d="M -14 0 Q -10 -7 -6 0 Q -2 -7 2 0 Q 6 -7 10 0 Q 14 -7 18 0" fill="none" stroke="#99f6e4" strokeWidth={1.5} />
          </g>
        )}

        {(comp.type === 'diode_si' || comp.type === 'diode_zener' || comp.type === 'photodiode') && (
          <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
            <rect
              x={-16}
              y={-6.5}
              width={32}
              height={13}
              rx={2.5}
              fill={comp.type === 'diode_zener' ? '#b45309' : '#18181b'}
              stroke="#64748b"
              strokeWidth={1}
            />
            <rect
              x={8}
              y={-6}
              width={4.5}
              height={12}
              fill={comp.type === 'diode_zener' ? '#18181b' : '#e2e8f0'}
            />
            <text x={-12} y={3} fontSize={6.5} fill="#94a3b8" fontWeight={600}>A</text>
            <text x={1} y={3} fontSize={6.5} fill="#cbd5e1" fontWeight={600}>K</text>
          </g>
        )}

        {comp.type === 'led' && (() => {
          const colorMap: Record<string, string> = {
            red: '#ef4444',
            green: '#22c55e',
            yellow: '#eab308',
            blue: '#3b82f6',
            white: '#f8fafc',
          };
          const ledHex = colorMap[comp.props.ledColor ?? 'red'] ?? '#ef4444';
          const bright = simComp?.ledBrightness ?? 0;
          return (
            <g transform={`translate(${cx}, ${cy})`}>
              {bright > 0.05 && (
                <circle r={14 + bright * 8} fill={ledHex} opacity={0.18 + bright * 0.35} />
              )}
              <circle
                r={9.5}
                fill={ledHex}
                fillOpacity={0.35 + bright * 0.65}
                stroke={ledHex}
                strokeWidth={1.5}
              />
              <circle cx={-3} cy={-3} r={2.5} fill="#ffffff" opacity={0.6} />
            </g>
          );
        })()}

        {(comp.type === 'bjt_npn' || comp.type === 'bjt_pnp' || comp.type === 'jfet_n' || comp.type === 'mosfet_n' || comp.type === 'lm35') && (
          <g transform={`translate(${cx}, ${cy - 4})`}>
            <path
              d="M -18 4 L -18 -6 A 18 11 0 0 1 18 -6 L 18 4 Z"
              fill={comp.type === 'jfet_n' ? '#334155' : '#1e293b'}
              stroke="#94a3b8"
              strokeWidth={1.1}
            />
            <text textAnchor="middle" y={-3} fontSize={7.5} fontWeight={600} fill="#e2e8f0">
              {comp.props.partNumber ?? def.shortName}
            </text>
            {pinCoords.map((p) => (
              <text
                key={p.pid}
                x={p.x - cx}
                y={14}
                textAnchor="middle"
                fontSize={7}
                fontWeight={700}
                fill="#14b8a6"
              >
                {p.pid.toUpperCase()}
              </text>
            ))}
          </g>
        )}

        {def.isDip && (
          <g>
            <rect
              x={minX - 6}
              y={minY + 3}
              width={maxX - minX + 12}
              height={maxY - minY - 6}
              rx={3}
              fill={comp.type === 'myrio' ? '#0f172a' : '#18181b'}
              stroke={comp.type === 'myrio' ? '#14b8a6' : '#64748b'}
              strokeWidth={1.4}
            />
            <path d={`M ${minX - 6} ${cy - 6} A 6 6 0 0 1 ${minX - 6} ${cy + 6}`} fill="#334155" />
            <circle cx={minX + 1} cy={maxY - 9} r={2} fill="#94a3b8" />
            <text
              x={cx}
              y={cy + 3}
              textAnchor="middle"
              fontSize={9}
              fontWeight={700}
              fill={comp.type === 'myrio' ? '#2dd4bf' : '#e2e8f0'}
              fontFamily="JetBrains Mono, monospace"
            >
              {comp.props.partNumber ?? def.shortName}
            </text>
            {pinCoords.map((p) => (
              <rect
                key={p.pid}
                x={p.x - 2.5}
                y={p.y - 2.5}
                width={5}
                height={5}
                rx={1}
                fill="#cbd5e1"
                stroke="#475569"
                strokeWidth={0.7}
              />
            ))}
          </g>
        )}

        {(comp.type === 'dc_supply_tap' || comp.type === 'battery' || comp.type === 'func_gen_tap' || comp.type === 'ac_transformer') && (
          <g transform={`translate(${cx}, ${cy})`}>
            <rect
              x={-(maxX - minX) / 2 - 4}
              y={-11}
              width={maxX - minX + 8}
              height={22}
              rx={4}
              fill={
                comp.type === 'ac_transformer'
                  ? '#0f766e'
                  : comp.type === 'func_gen_tap'
                    ? '#b45309'
                    : '#1e293b'
              }
              stroke="#94a3b8"
              strokeWidth={1.2}
            />
            <text textAnchor="middle" y={3.5} fontSize={8} fontWeight={700} fill="#f8fafc" fontFamily="JetBrains Mono, monospace">
              {comp.label}
            </text>
          </g>
        )}

        {comp.type === 'ground' && (
          <g transform={`translate(${cx}, ${cy})`}>
            <line x1={0} y1={0} x2={0} y2={8} stroke="#14b8a6" strokeWidth={2} />
            <line x1={-9} y1={8} x2={9} y2={8} stroke="#14b8a6" strokeWidth={2} />
            <line x1={-6} y1={12} x2={6} y2={12} stroke="#14b8a6" strokeWidth={1.8} />
            <line x1={-3} y1={16} x2={3} y2={16} stroke="#14b8a6" strokeWidth={1.5} />
          </g>
        )}

        {(comp.type === 'switch_spst' || comp.type === 'push_button' || comp.type === 'switch_spdt') && (
          <g transform={`translate(${cx}, ${cy})`}>
            <rect x={-16} y={-9} width={32} height={18} rx={3} fill="#334155" stroke="#94a3b8" strokeWidth={1} />
            <circle
              cx={comp.props.closed || comp.props.spdtThrow === 'A' ? -6 : 6}
              cy={0}
              r={5}
              fill={comp.props.closed ? '#22c55e' : '#ef4444'}
            />
          </g>
        )}

        {(comp.type === 'ldr' || comp.type === 'thermistor_ntc') && (
          <g transform={`translate(${cx}, ${cy})`}>
            <circle r={11} fill={comp.type === 'ldr' ? '#7c2d12' : '#1e3a8a'} stroke="#f59e0b" strokeWidth={1.3} />
            <path d="M -7 -2 L -3 3 L 1 -3 L 5 3 L 7 -1" fill="none" stroke="#fde68a" strokeWidth={1.4} />
          </g>
        )}

        {(comp.type === 'lamp' || comp.type === 'buzzer' || comp.type === 'hc05') && (
          <g transform={`translate(${cx}, ${cy})`}>
            {comp.type === 'buzzer' && simComp?.buzzerOn && (
              <circle r={18} fill="#ef4444" opacity={0.25} />
            )}
            <rect
              x={comp.type === 'hc05' ? -28 : -14}
              y={-11}
              width={comp.type === 'hc05' ? 56 : 28}
              height={22}
              rx={comp.type === 'hc05' ? 3 : 11}
              fill={comp.type === 'hc05' ? '#1e40af' : '#18181b'}
              stroke={simComp?.buzzerOn ? '#ef4444' : '#94a3b8'}
              strokeWidth={1.4}
            />
            <text textAnchor="middle" y={3} fontSize={7.5} fontWeight={700} fill="#f8fafc">
              {comp.type === 'hc05' ? 'HC-05 BT' : comp.type === 'buzzer' ? (simComp?.buzzerOn ? 'BEEP!' : 'BUZ') : 'LAMP'}
            </text>
          </g>
        )}

        {/* Component designator & value label */}
        <text
          x={cx}
          y={minY - 12}
          textAnchor="middle"
          fontSize={9}
          fontWeight={600}
          fill={isSelected ? '#14b8a6' : isDark ? '#cbd5e1' : '#334155'}
          fontFamily="JetBrains Mono, monospace"
          className="pointer-events-none select-none"
        >
          {comp.label}
          {!hideFaultDetails && (comp.type === 'resistor' || comp.type === 'variable_resistor')
            ? ` ${formatResistance(comp.props.resistance ?? 1000)}`
            : comp.type === 'capacitor_ceramic' || comp.type === 'capacitor_electrolytic'
              ? ` ${formatCapacitance(comp.props.capacitance ?? 1e-6)}`
              : comp.type === 'inductor'
                ? ` ${formatInductance(comp.props.inductance ?? 10e-3)}`
                : ''}
        </text>
        {/* Pin labels when selected */}
        {isSelected && !def.isDip && pinCoords.length <= 3 &&
          pinCoords.map((p) => (
            <text
              key={`pl-${p.pid}`}
              x={p.x}
              y={p.y + 13}
              textAnchor="middle"
              fontSize={6.8}
              fontWeight={700}
              fill={isDark ? '#2dd4bf' : '#0f766e'}
              fontFamily="JetBrains Mono, monospace"
              className="pointer-events-none select-none"
            >
              {p.pid.toUpperCase()}
            </text>
          ))}

        {/* Individual Pin Hover Tooltip + Click/Touch/Focus Highlight Hit Targets */}
        {!hideFaultDetails &&
          pinCoords.map((p) => {
            const pinDef = def.pins.find((d) => d.id === p.pid);
            const isPinHi = clickHighlights.pinHole === p.hole;
            const buildPinInfo = () =>
              buildTerminalInspection({
                holeId: p.hole,
                compPin: { comp, pinId: p.pid },
                components,
                wires,
                sim: simulation,
                psu,
                fg,
                conn,
                splitRails,
              });
            return (
              <circle
                key={`pinhit-${p.pid}`}
                cx={p.x}
                cy={p.y}
                r={7}
                fill={isPinHi ? 'rgba(245, 158, 11, 0.25)' : 'transparent'}
                stroke={isPinHi ? '#f59e0b' : 'transparent'}
                strokeWidth={1.6}
                className="cursor-pointer focus:outline-none"
                tabIndex={0}
                role="button"
                aria-label={`${comp.label} ${pinDef?.label ?? p.pid} at ${formatHoleLabel(p.hole)}`}
                onMouseEnter={(e) => {
                  e.stopPropagation();
                  if (draggingCompId) return;
                  const tData = buildPinInfo();
                  setHoveredHole(p.hole);
                  scheduleTooltip(`pin:${comp.id}:${p.pid}`, {
                    target: { kind: 'terminal', data: tData },
                    x: e.clientX,
                    y: e.clientY,
                  });
                }}
                onMouseMove={(e) => {
                  if (draggingCompId) return;
                  setTooltip((prev) => (prev.target ? { ...prev, x: e.clientX, y: e.clientY } : prev));
                }}
                onMouseLeave={() => {
                  setHoveredHole(null);
                  scheduleTooltip('', { target: null, x: 0, y: 0 });
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (activeTool !== 'select' || pendingWireStart) {
                    handleHoleClick(p.hole);
                    return;
                  }
                  const tData = buildPinInfo();
                  selectComponent(comp.id);
                  setClickedHole(p.hole);
                  setClickHighlights({
                    pinHole: p.hole,
                    wireIds: tData.connectedWireIds,
                    groundWireIds: tData.groundPathWireIds,
                    isPositiveRail: tData.polarity === 'positive',
                    isGroundRail: tData.polarity === 'ground',
                  });
                }}
                onFocus={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const tData = buildPinInfo();
                  setHoveredHole(p.hole);
                  setClickedHole(p.hole);
                  setClickHighlights({
                    pinHole: p.hole,
                    wireIds: tData.connectedWireIds,
                    groundWireIds: tData.groundPathWireIds,
                    isPositiveRail: tData.polarity === 'positive',
                    isGroundRail: tData.polarity === 'ground',
                  });
                  setPinnedTooltip({
                    target: { kind: 'terminal', data: tData },
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2,
                  });
                }}
                onTouchStart={(e) => {
                  const touch = e.touches[0];
                  if (!touch) return;
                  e.stopPropagation();
                  clearTouchTimer();
                  const tData = buildPinInfo();
                  setHoveredHole(p.hole);
                  setClickedHole(p.hole);
                  setClickHighlights({
                    pinHole: p.hole,
                    wireIds: tData.connectedWireIds,
                    groundWireIds: tData.groundPathWireIds,
                    isPositiveRail: tData.polarity === 'positive',
                    isGroundRail: tData.polarity === 'ground',
                  });
                  setPinnedTooltip({
                    target: { kind: 'terminal', data: tData },
                    x: touch.clientX,
                    y: touch.clientY,
                  });
                }}
              />
            );
          })}
      </g>
    );
  };

  // Render probe markers
  const renderProbe = (hole: HoleId | null, label: string, color: string, dimmed = false) => {
    if (!hole) return null;
    const { x, y } = holeToXY(hole);
    return (
      <g key={label} className="pointer-events-none" opacity={dimmed ? 0.5 : 1}>
        <circle cx={x} cy={y} r={6} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.8} />
        <line x1={x} y1={y - 6} x2={x + 12} y2={y - 22} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
        <rect x={x + 8} y={y - 34} width={34} height={15} rx={3} fill={color} />
        <text
          x={x + 25}
          y={y - 23.5}
          textAnchor="middle"
          fontSize={8.5}
          fontWeight={700}
          fill="#ffffff"
          fontFamily="JetBrains Mono, monospace"
        >
          {label}
        </text>
      </g>
    );
  };

  // Visual strip continuity bar ONLY for clicked/focused hole or rail
  const clickedStripLine = useMemo(() => {
    if (!clickedHole) return null;
    const main = parseMainHoleId(clickedHole);
    if (main) {
      const startRow = main.row < 5 ? 0 : 5;
      const pTop = holeToXY(makeMainHoleId(main.col, startRow));
      const pBot = holeToXY(makeMainHoleId(main.col, startRow + 4));
      return { x1: pTop.x, y1: pTop.y, x2: pBot.x, y2: pBot.y };
    }
    const rail = parseRailHoleId(clickedHole);
    if (rail) {
      const colsInSeg = RAIL_COLS.filter((c) => !splitRails || (rail.col <= 31 ? c <= 31 : c >= 33));
      const pLeft = holeToXY(makeRailHoleId(rail.rail, colsInSeg[0] ?? RAIL_COLS[0]));
      const pRight = holeToXY(makeRailHoleId(rail.rail, colsInSeg[colsInSeg.length - 1] ?? RAIL_COLS[RAIL_COLS.length - 1]));
      return { x1: pLeft.x, y1: pLeft.y, x2: pRight.x, y2: pRight.y };
    }
    return null;
  }, [clickedHole, splitRails]);

  return (
    <div className="bench-dot-grid relative flex h-full w-full flex-col overflow-hidden">
      {/* Compact Breadboard Floating Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border bg-bench-surface/95 px-3 py-1.5 text-xs backdrop-blur-sm">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTool('select')}
            aria-pressed={activeTool === 'select'}
            className={`flex items-center gap-1.5 rounded-sharp px-2.5 py-1 font-medium transition-colors ${
              activeTool === 'select'
                ? 'bg-bench-accent text-white'
                : 'text-bench-muted hover:bg-bench-elevated hover:text-bench-ink'
            }`}
            title="Select & Move Components (V)"
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            Select
          </button>
          <button
            onClick={() => setActiveTool('wire')}
            aria-pressed={activeTool === 'wire'}
            className={`flex items-center gap-1.5 rounded-sharp px-2.5 py-1 font-medium transition-colors ${
              activeTool === 'wire'
                ? 'bg-bench-accent text-white'
                : 'text-bench-muted hover:bg-bench-elevated hover:text-bench-ink'
            }`}
            title="Connect Jumper Wire (W)"
          >
            <Waypoints className="h-3.5 w-3.5" />
            Wire
          </button>

          {/* Wire colour swatches */}
          <div className="ml-1 flex items-center gap-1 border-l border-bench-border pl-2">
            {WIRE_COLORS.map((wc) => (
              <button
                key={wc.hex}
                onClick={() => {
                  setWireColor(wc.hex);
                  setActiveTool('wire');
                }}
                title={wc.name}
                aria-label={`Wire colour ${wc.name}`}
                aria-pressed={wireColor === wc.hex}
                className={`h-4 w-4 rounded-full border transition-transform ${
                  wireColor === wc.hex
                    ? 'scale-110 ring-2 ring-bench-accent ring-offset-1 ring-offset-bench-surface'
                    : 'border-bench-border-strong hover:scale-105'
                }`}
                style={{ backgroundColor: wc.hex }}
              />
            ))}
          </div>
        </div>

        {/* Context actions for selected component/wire + view tools */}
        <div className="flex items-center gap-1.5">
          {selectedComponentId && (
            <>
              <button
                onClick={() => rotateComponent(selectedComponentId)}
                className="flex items-center gap-1 rounded-sharp border border-bench-border px-2 py-1 text-bench-ink hover:bg-bench-elevated"
                title="Rotate 90° (R)"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Rotate</span>
              </button>
              <button
                onClick={() => duplicateComponent(selectedComponentId)}
                className="flex items-center gap-1 rounded-sharp border border-bench-border px-2 py-1 text-bench-ink hover:bg-bench-elevated"
                title="Duplicate Selected"
              >
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Dup</span>
              </button>
              <button
                onClick={() => removeComponent(selectedComponentId)}
                className="flex items-center gap-1 rounded-sharp border border-bench-danger/40 px-2 py-1 text-bench-danger hover:bg-bench-danger/10"
                title="Delete Component (Del)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            </>
          )}
          {selectedWireId && (
            <button
              onClick={() => removeWire(selectedWireId)}
              className="flex items-center gap-1 rounded-sharp border border-bench-danger/40 px-2 py-1 text-bench-danger hover:bg-bench-danger/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Wire
            </button>
          )}

          <button
            onClick={() =>
              setCurrentFlowMode(
                currentFlowMode === 'off'
                  ? 'conventional'
                  : currentFlowMode === 'conventional'
                    ? 'electron'
                    : 'off'
              )
            }
            aria-pressed={currentFlowMode !== 'off'}
            className={`flex items-center gap-1 rounded-sharp border px-2 py-1 text-[11px] font-medium transition-colors ${
              currentFlowMode !== 'off'
                ? 'border-bench-amber bg-amber-500/15 text-bench-amber'
                : 'border-bench-border text-bench-muted hover:text-bench-ink'
            }`}
            title="Show current flow animation on wires (Conventional / Electron / Off)"
          >
            <Zap className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {currentFlowMode === 'off'
                ? 'Show current flow'
                : currentFlowMode === 'conventional'
                  ? 'Current flow: Conv'
                  : 'Current flow: Elec'}
            </span>
          </button>

          <button
            onClick={() => setShowVoltageOverlay(!showVoltageOverlay)}
            aria-pressed={showVoltageOverlay}
            className={`flex items-center gap-1 rounded-sharp border px-2 py-1 transition-colors ${
              showVoltageOverlay
                ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                : 'border-bench-border text-bench-muted hover:text-bench-ink'
            }`}
            title="Show simulated node voltages on breadboard"
          >
            <Zap className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Voltages</span>
          </button>

          <div className="hidden items-center gap-1 rounded-sharp border border-bench-border px-1.5 py-0.5 lg:flex">
            <Layers className="h-3.5 w-3.5 text-bench-accent" />
            <select
              aria-label="2D Live Electrical Heatmap"
              value={heatmapMode}
              onChange={(e) => setHeatmapMode(e.target.value as HeatmapMode)}
              className="bg-transparent font-mono text-[10px] text-bench-ink focus:outline-none"
            >
              <option value="off">Heatmap: Off</option>
              <option value="voltage">Voltage Map</option>
              <option value="current">Current Map</option>
              <option value="power">Power Map</option>
              <option value="connectivity">Connectivity Map</option>
            </select>
          </div>

          {selectedRouteableGnd && (
            <button
              onClick={() =>
                routeHoleToLowerGroundRail(
                  selectedRouteableGnd.holeId,
                  `${selectedRouteableGnd.compLabel} GND`
                )
              }
              className="flex items-center gap-1 rounded-sharp bg-slate-900 px-2 py-1 text-white hover:bg-slate-800"
              title={`Route ${selectedRouteableGnd.compLabel} ${selectedRouteableGnd.pinLabel} down to Lower GND Rail`}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ground Pin</span>
            </button>
          )}

          <button
            onClick={toggleSplitRails}
            className={`hidden items-center gap-1 rounded-sharp border px-2 py-1 font-mono text-[10.5px] transition-colors md:flex ${
              splitRails
                ? 'border-blue-500/60 bg-blue-600/15 text-blue-700 dark:text-blue-300'
                : 'border-bench-border text-bench-muted hover:text-bench-ink'
            }`}
            title="Toggle Split Power Rails (electrically separates Cols 3–31 and Cols 33–61)"
          >
            {splitRails ? 'Rails: Split' : 'Rails: Full'}
          </button>

          <button
            onClick={tidyLayout}
            disabled={components.length === 0}
            className="flex items-center gap-1 rounded-sharp border border-bench-border px-2 py-1 text-bench-muted transition-colors hover:bg-bench-elevated hover:text-bench-ink disabled:opacity-40"
            title="Tidy layout into non-overlapping rows preserving connections"
            aria-label="Tidy breadboard layout"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tidy</span>
          </button>

          <div className="flex items-center rounded-sharp border border-bench-border bg-bench-panel">
            <button
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
              className="p-1 text-bench-muted hover:text-bench-ink"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] tabular-nums text-bench-ink">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.15).toFixed(2))))}
              className="p-1 text-bench-muted hover:text-bench-ink"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(1.0);
                setPan({ x: 0, y: 0 });
              }}
              className="border-l border-bench-border p-1 text-bench-muted hover:text-bench-ink"
              title="Reset zoom & pan"
              aria-label="Fit breadboard to screen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            onClick={exportSvgImage}
            className="flex items-center gap-1 rounded-sharp border border-bench-border px-2 py-1 text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
            title="Export breadboard circuit SVG"
            aria-label="Export breadboard SVG"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Active probe / wire status banner */}
      {(activeTool !== 'select' || pendingWireStart) && (
        <div className="flex items-center justify-between border-b border-bench-accent/30 bg-bench-accent-soft px-3 py-1 text-[11px] text-bench-ink">
          <span>
            {activeTool === 'wire'
              ? pendingWireStart
                ? `Click destination hole to connect from ${formatHoleLabel(pendingWireStart)} (Esc to cancel)`
                : 'Wire Tool: Click a starting breadboard hole, then click a destination hole.'
              : `Probe Placement: Click any breadboard hole to attach ${activeTool.replace('_', ' ').toUpperCase()}.`}
          </span>
          <button
            onClick={() => {
              cancelWire();
              setActiveTool('select');
            }}
            className="font-medium text-bench-accent hover:underline"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Main Interactive SVG Breadboard Viewport */}
      <div
        ref={viewportRef}
        className="bench-dot-grid relative flex flex-1 items-center justify-center overflow-hidden select-none"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
          className="h-full w-full touch-none"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          onPointerDown={handlePointerDownCanvas}
          onPointerMove={handlePointerMoveCanvas}
          onPointerUp={handlePointerUpOrCancelCanvas}
          onPointerCancel={handlePointerUpOrCancelCanvas}
        >
          {/* Subtle workspace click target */}
          <rect
            x={-200}
            y={-200}
            width={BOARD_W + 400}
            height={BOARD_H + 400}
            fill="transparent"
            data-bg="true"
          />

          <StaticBreadboardGrid
            isDark={isDark}
            splitRails={splitRails}
            onHoleEnter={handleHoleEnter}
            onHoleLeave={handleHoleLeave}
            onHoleClick={handleHoleClickCb}
            onHoleFocus={handleHoleFocus}
          />

          {/* Electrical strip continuity bar + connected node hole highlights (CLICK-ONLY) */}
          {clickedStripLine && (
            <line
              x1={clickedStripLine.x1}
              y1={clickedStripLine.y1}
              x2={clickedStripLine.x2}
              y2={clickedStripLine.y2}
              stroke={
                clickHighlights.isPositiveRail
                  ? '#ef4444'
                  : clickHighlights.isGroundRail
                    ? '#3b82f6'
                    : '#14b8a6'
              }
              strokeWidth={10}
              strokeLinecap="round"
              opacity={0.22}
              className="pointer-events-none"
            />
          )}
          {Array.from(highlightedHoles).map((hId) => {
            const { x, y } = holeToXY(hId);
            const strokeCol = clickHighlights.isPositiveRail
              ? '#ef4444'
              : clickHighlights.isGroundRail
                ? '#3b82f6'
                : '#14b8a6';
            return (
              <circle
                key={`hi-${hId}`}
                cx={x}
                cy={y}
                r={5.8}
                fill={strokeCol}
                fillOpacity={0.25}
                stroke={strokeCol}
                strokeWidth={1.3}
                className="pointer-events-none"
              />
            );
          })}
          {/* Single tiny target ring while actively wiring or placing probes */}
          {(activeTool !== 'select' || Boolean(pendingWireStart)) && hoveredHole && (() => {
            const { x, y } = holeToXY(hoveredHole);
            return (
              <circle
                cx={x}
                cy={y}
                r={5.5}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={1.6}
                className="pointer-events-none"
              />
            );
          })()}
          {pendingWireStart && (() => {
            const { x, y } = holeToXY(pendingWireStart);
            return (
              <circle
                cx={x}
                cy={y}
                r={6.2}
                fill="#f59e0b"
                fillOpacity={0.35}
                stroke="#f59e0b"
                strokeWidth={1.8}
                className="pointer-events-none"
              />
            );
          })()}

          {/* Jumper Wires */}
          {wires.map((w) => {
            const p1 = holeToXY(w.from);
            const p2 = holeToXY(w.to);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy);
            const arch = Math.min(42, Math.max(12, dist * 0.16));
            const ctrl = w.controlPoints?.[0];
            const downwardGnd = isDownwardGroundWire(w);
            const mx = (p1.x + p2.x) / 2 + (ctrl ? ctrl.x * 70 : 0);
            const my = ctrl
              ? (p1.y + p2.y) / 2 - arch - ctrl.y * 70
              : downwardGnd
                ? Math.max(p1.y, p2.y) + Math.min(26, Math.max(10, dist * 0.11))
                : (p1.y + p2.y) / 2 - arch;
            const dPath = `M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`;
            const isSel = selectedWireId === w.id;
            const isClickWire = clickHighlights.wireIds.includes(w.id);
            const isGndPath = clickHighlights.groundWireIds.includes(w.id);
            const iWire = simulation.wireCurrents[w.id] ?? 0;
            const nFrom = conn.getNodeForHole(w.from);
            const vFrom = simulation.nodeVoltages[nFrom] ?? 0;
            const effectiveColor = get2DHeatmapStroke(heatmapMode, vFrom, iWire, nFrom, w.color);
            const hasFlow = currentFlowMode !== 'off' && Math.abs(iWire) > 1e-5;
            const flowClass =
              (iWire >= 0 && currentFlowMode === 'conventional') ||
              (iWire < 0 && currentFlowMode === 'electron')
                ? 'animate-current-fwd'
                : 'animate-current-rev';
            const needsContrastCasing = effectiveColor === '#e2e8f0' || (!isDark && effectiveColor === '#eab308');

            // Curve midpoint t = 0.5 for Quadratic Bezier
            const handleMidX = 0.25 * p1.x + 0.5 * mx + 0.25 * p2.x;
            const handleMidY = 0.25 * p1.y + 0.5 * my + 0.25 * p2.y;

            return (
              <g
                key={w.id}
                className="cursor-pointer"
                onMouseEnter={(e) => {
                  const data = buildWireExplanation(w, components, wires, simulation, conn);
                  setTooltip({ target: { kind: 'wire', data }, x: e.clientX, y: e.clientY });
                }}
                onMouseMove={(e) => {
                  setTooltip((prev) =>
                    prev.target?.kind === 'wire' ? { ...prev, x: e.clientX, y: e.clientY } : prev
                  );
                }}
                onMouseLeave={() =>
                  setTooltip((prev) => (prev.target?.kind === 'wire' ? { ...prev, target: null } : prev))
                }
                onTouchStart={(e) => {
                  const touch = e.touches[0];
                  if (!touch) return;
                  clearTouchTimer();
                  touchTimerRef.current = window.setTimeout(() => {
                    const data = buildWireExplanation(w, components, wires, simulation, conn);
                    setTooltip({ target: { kind: 'wire', data }, x: touch.clientX, y: touch.clientY });
                  }, 380);
                }}
                onTouchEnd={clearTouchTimer}
                onClick={(e) => {
                  e.stopPropagation();
                  selectWire(w.id);
                  setClickedHole(null);
                  setClickHighlights({
                    pinHole: w.from,
                    wireIds: [w.id],
                    groundWireIds: isDownwardGroundWire(w) ? [w.id] : [],
                  });
                }}
              >
                <path d={dPath} fill="none" stroke="transparent" strokeWidth={12} />
                <path
                  d={dPath}
                  fill="none"
                  stroke={needsContrastCasing ? 'rgba(15,23,42,0.55)' : 'rgba(0,0,0,0.28)'}
                  strokeWidth={needsContrastCasing ? 5.2 : 4.5}
                  strokeLinecap="round"
                  transform={needsContrastCasing ? undefined : 'translate(0, 2)'}
                />
                <path
                  d={dPath}
                  fill="none"
                  stroke={effectiveColor}
                  strokeWidth={isSel ? 4.4 : 3.2}
                  strokeLinecap="round"
                />
                {(isSel || isClickWire || isGndPath) && (
                  <path
                    d={dPath}
                    fill="none"
                    stroke={isGndPath ? '#3b82f6' : isClickWire ? '#f59e0b' : '#14b8a6'}
                    strokeWidth={6.5}
                    strokeOpacity={0.38}
                    strokeLinecap="round"
                  />
                )}
                {hasFlow && (
                  <path
                    d={dPath}
                    fill="none"
                    stroke={currentFlowMode === 'conventional' ? '#fde047' : '#38bdf8'}
                    strokeWidth={1.8}
                    strokeDasharray="4 8"
                    strokeLinecap="round"
                    className={flowClass}
                  />
                )}
                <circle cx={p1.x} cy={p1.y} r={3} fill={effectiveColor} stroke="#0f172a" strokeWidth={0.8} />
                <circle cx={p2.x} cy={p2.y} r={3} fill={effectiveColor} stroke="#0f172a" strokeWidth={0.8} />
                {w.label && (
                  <text
                    x={handleMidX}
                    y={handleMidY - 6}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight={600}
                    fill={isDark ? '#f8fafc' : '#0f172a'}
                    fontFamily="JetBrains Mono, monospace"
                    className="pointer-events-none select-none"
                  >
                    {w.label}
                  </text>
                )}
                {isSel && (
                  <>
                    <circle
                      cx={p1.x}
                      cy={p1.y}
                      r={5.5}
                      fill="#f97316"
                      stroke="#ffffff"
                      strokeWidth={1.2}
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        svgRef.current?.setPointerCapture?.(e.pointerId);
                        wireDrag2DRef.current = {
                          wireId: w.id,
                          end: 'from',
                          startX: 0,
                          startY: 0,
                          baseCtrlX: 0,
                          baseCtrlY: 0,
                          previewHole: w.from,
                        };
                      }}
                    />
                    <circle
                      cx={p2.x}
                      cy={p2.y}
                      r={5.5}
                      fill="#f97316"
                      stroke="#ffffff"
                      strokeWidth={1.2}
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        svgRef.current?.setPointerCapture?.(e.pointerId);
                        wireDrag2DRef.current = {
                          wireId: w.id,
                          end: 'to',
                          startX: 0,
                          startY: 0,
                          baseCtrlX: 0,
                          baseCtrlY: 0,
                          previewHole: w.to,
                        };
                      }}
                    />
                    <circle
                      cx={handleMidX}
                      cy={handleMidY}
                      r={5.5}
                      fill="#14b8a6"
                      stroke="#ffffff"
                      strokeWidth={1.2}
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const pt = clientToSvgCoords(e.clientX, e.clientY);
                        svgRef.current?.setPointerCapture?.(e.pointerId);
                        beginWireRouteDrag(w.id);
                        wireDrag2DRef.current = {
                          wireId: w.id,
                          end: 'mid',
                          startX: pt.x,
                          startY: pt.y,
                          baseCtrlX: ctrl?.x ?? 0,
                          baseCtrlY: ctrl?.y ?? 0,
                          previewHole: null,
                        };
                      }}
                    />
                  </>
                )}
              </g>
            );
          })}

          {/* Pending rubber-band wire preview */}
          {pendingWireStart && cursorSvg && (() => {
            const p1 = holeToXY(pendingWireStart);
            return (
              <line
                x1={p1.x}
                y1={p1.y}
                x2={cursorSvg.x}
                y2={cursorSvg.y}
                stroke={wireColor}
                strokeWidth={2.5}
                strokeDasharray="5 3"
                className="pointer-events-none"
              />
            );
          })()}

          {/* Placed Electronic Components */}
          {components.map(renderComponentVisual)}

          {/* Drag Footprint Ghost Preview (Green = free, Red = overlap conflict) */}
          {dragGhost && (() => {
            const gComp = components.find((c) => c.id === dragGhost.compId);
            const gDef = gComp ? COMPONENT_LIBRARY[gComp.type] : undefined;
            if (!gComp || !gDef) return null;
            const anchorXY = holeToXY(makeMainHoleId(gComp.col, gComp.row));
            const previewXY = { x: anchorXY.x + dragGhost.deltaX, y: anchorXY.y + dragGhost.deltaY };
            const fp = getComponentFootprint(
              { col: dragGhost.snapCol, row: dragGhost.snapRow, rotation: gComp.rotation, type: gComp.type },
              gDef,
              0
            );
            const tl = holeToXY(makeMainHoleId(fp.coreBox.minCol, fp.coreBox.minRow));
            const br = holeToXY(makeMainHoleId(fp.coreBox.maxCol, fp.coreBox.maxRow));
            const snapAnchorXY = holeToXY(makeMainHoleId(dragGhost.snapCol, dragGhost.snapRow));
            const gx = previewXY.x - (snapAnchorXY.x - tl.x) - 9;
            const gy = previewXY.y - (snapAnchorXY.y - tl.y) - 9;
            const gw = Math.max(18, br.x - tl.x + 18);
            const gh = Math.max(18, br.y - tl.y + 18);
            const stroke = dragGhost.valid ? '#22c55e' : '#ef4444';
            const fill = dragGhost.valid ? 'rgba(34, 197, 94, 0.16)' : 'rgba(239, 68, 68, 0.22)';
            return (
              <g className="pointer-events-none select-none">
                <rect
                  x={gx}
                  y={gy}
                  width={gw}
                  height={gh}
                  rx={5}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
                <rect x={gx} y={gy - 14} width={dragGhost.valid ? 42 : 56} height={13} rx={2.5} fill={stroke} />
                <text
                  x={gx + (dragGhost.valid ? 21 : 28)}
                  y={gy - 4.5}
                  textAnchor="middle"
                  fontSize={7.5}
                  fontWeight={700}
                  fill="#ffffff"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {dragGhost.valid ? (dragGhost.unsnapped ? 'FREE*' : 'FREE') : 'OVERLAP'}
                </text>
              </g>
            );
          })()}

          {/* Optional Node Voltage Overlay */}
          {showVoltageOverlay &&
            components.map((comp) => {
              const def = COMPONENT_LIBRARY[comp.type];
              if (!def) return null;
              const pins = getComponentPinHoles(comp, def);
              const firstHole = Object.values(pins)[0];
              if (!firstHole) return null;
              const { x, y } = holeToXY(firstHole);
              const v = simulation.nodeVoltages[conn.getNodeForHole(firstHole)] ?? 0;
              return (
                <g key={`v-${comp.id}`} className="pointer-events-none">
                  <rect x={x - 18} y={y + 8} width={36} height={13} rx={2} fill="#0f172a" fillOpacity={0.88} />
                  <text
                    x={x}
                    y={y + 17.5}
                    textAnchor="middle"
                    fontSize={8}
                    fill="#2dd4bf"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {v.toFixed(2)}V
                  </text>
                </g>
              );
            })}

          {/* Black GND markings on dedicated component GND pins */}
          {gndPinMarkers.map((m) => {
            const { x, y } = holeToXY(m.hole);
            return (
              <g key={`gnd-mark-${m.compId}-${m.pinId}`} className="pointer-events-none">
                <rect x={x - 10} y={y + 5} width={20} height={9.5} rx={1.5} fill="#090d16" stroke="#f8fafc" strokeWidth={0.5} />
                <text
                  x={x}
                  y={y + 12}
                  textAnchor="middle"
                  fontSize={6.5}
                  fontWeight={700}
                  fill="#f8fafc"
                  fontFamily="JetBrains Mono, monospace"
                >
                  GND
                </text>
              </g>
            );
          })}

          {/* Replicate & Copilot Mode Target Hole Highlights */}
          {Array.from(new Set([...replicateTargetHoles, ...copilotHighlightHoles])).map((hId) => {
            const { x, y } = holeToXY(hId);
            return (
              <g key={`rep-target-${hId}`} className="pointer-events-none">
                <circle cx={x} cy={y} r={9} fill="none" stroke="#14b8a6" strokeWidth={2.2} strokeDasharray="3 2" />
                <circle cx={x} cy={y} r={5} fill="#14b8a6" fillOpacity={0.35} />
              </g>
            );
          })}

          {/* Virtual Instrument Probes */}
          {renderProbe(dmm.redProbe, 'DMM+', '#ef4444')}
          {renderProbe(dmm.blackProbe, 'DMM−', '#334155')}
          {renderProbe(scope.ch1Probe, 'CH1', '#0d9488', !scope.enabled)}
          {renderProbe(scope.ch2Probe, 'CH2', '#d97706', !scope.enabled)}
        </svg>

        {/* Bottom-left live hole telemetry badge */}
        <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-3 rounded-sharp border border-bench-border bg-bench-surface/95 px-2.5 py-1 font-mono text-[11px] tabular-nums text-bench-muted shadow-sm">
          <span>
            Hole:{' '}
            <strong className="text-bench-ink">
              {hoveredHole ? formatHoleLabel(hoveredHole) : '—'}
            </strong>
          </span>
          {hoveredHole && (
            <>
              <span className="text-bench-border-strong">|</span>
              <span>
                Node:{' '}
                <strong className="text-bench-accent">
                  N{conn.getNodeForHole(hoveredHole)}
                </strong>
              </span>
              <span className="text-bench-border-strong">|</span>
              <span>
                V:{' '}
                <strong className="text-bench-ink">
                  {(simulation.nodeVoltages[conn.getNodeForHole(hoveredHole)] ?? 0).toFixed(3)} V
                </strong>
              </span>
            </>
          )}
          <span className="hidden text-bench-border-strong lg:inline">|</span>
          <span className="hidden lg:inline">
            Drag: Move (Hold Shift: Free, Esc: Cancel) • Shift+Drag Bg: Pan • Wheel: Zoom
          </span>
        </div>
      </div>
      <HoverTooltip
        target={pinnedTooltip ? pinnedTooltip.target : tooltip.target}
        x={pinnedTooltip ? pinnedTooltip.x : tooltip.x}
        y={pinnedTooltip ? pinnedTooltip.y : tooltip.y}
        pinned={Boolean(pinnedTooltip)}
        onDismiss={() => setPinnedTooltip(null)}
        onRouteToLowerGnd={(holeId, label) => {
          routeHoleToLowerGroundRail(holeId, label);
          setPinnedTooltip(null);
        }}
      />
    </div>
  );
};
