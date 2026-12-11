import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AlertTriangle,
  ArrowDownToLine,
  Copy,
  Focus,
  Grid,
  Layers,
  Maximize2,
  MousePointer2,
  RotateCw,
  Trash2,
  Waypoints,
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
import { formatCurrent, formatVoltage } from '../../engine/colorCode';
import { buildConnectionGuide } from '../../engine/connectionGuide';
import { buildWireExplanation } from '../../engine/explanations';
import { isDownwardGroundWire } from '../../engine/gnd';
import { buildTerminalInspection } from '../../engine/terminalTooltip';
import { ComponentType, HeatmapMode, HoleId, Quality3D, WireColor } from '../../engine/types';
import { useLabStore } from '../../store/labStore';
import { HoverTooltip, HoverTooltipTarget } from '../breadboard/HoverTooltip';
import { buildComponent3D, ModelAssetCache } from './componentModels3D';

const PITCH = 0.254; // 2.54 mm scaled to Three.js world units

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

export function holeToWorld3D(holeId: HoleId): THREE.Vector3 {
  const main = parseMainHoleId(holeId);
  if (main) {
    const x = (main.col - (BREADBOARD_COLS + 1) / 2) * PITCH;
    const z =
      main.row < 5
        ? -0.35 - (4 - main.row) * PITCH
        : 0.35 + (main.row - 5) * PITCH;
    return new THREE.Vector3(x, 0.26, z);
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    const x = (rail.col - (BREADBOARD_COLS + 1) / 2) * PITCH;
    const zMap = { 'top+': -2.15, 'top-': -1.85, 'bot+': 1.85, 'bot-': 2.15 };
    return new THREE.Vector3(x, 0.26, zMap[rail.rail]);
  }
  return new THREE.Vector3(0, 0.26, 0);
}

function worldXZToNearestMainHole(wx: number, wz: number): { col: number; row: number } {
  const col = Math.max(
    1,
    Math.min(BREADBOARD_COLS, Math.round(wx / PITCH + (BREADBOARD_COLS + 1) / 2))
  );
  let row: number;
  if (wz < 0) {
    row = Math.max(0, Math.min(4, Math.round(4 + (wz + 0.35) / PITCH)));
  } else {
    row = Math.max(5, Math.min(9, Math.round(5 + (wz - 0.35) / PITCH)));
  }
  return { col, row };
}

function worldXZToNearestAnyHole(wx: number, wz: number): HoleId {
  // Check top/bottom rails first when outside main strip Z bounds
  if (wz < -1.62 || wz > 1.62) {
    let bestRail: 'top+' | 'top-' | 'bot+' | 'bot-' = 'top+';
    let bestDist = Infinity;
    const railZ: Record<'top+' | 'top-' | 'bot+' | 'bot-', number> = {
      'top+': -2.15,
      'top-': -1.85,
      'bot+': 1.85,
      'bot-': 2.15,
    };
    (Object.keys(railZ) as Array<'top+' | 'top-' | 'bot+' | 'bot-'>).forEach((rk) => {
      const d = Math.abs(wz - railZ[rk]);
      if (d < bestDist) {
        bestDist = d;
        bestRail = rk;
      }
    });
    const rawCol = Math.round(wx / PITCH + (BREADBOARD_COLS + 1) / 2);
    let nearestCol = RAIL_COLS[0];
    let colDist = Infinity;
    for (const c of RAIL_COLS) {
      const d = Math.abs(c - rawCol);
      if (d < colDist) {
        colDist = d;
        nearestCol = c;
      }
    }
    return makeRailHoleId(bestRail, nearestCol);
  }
  const main = worldXZToNearestMainHole(wx, wz);
  return makeMainHoleId(main.col, main.row);
}

function getHeatmapColorHex(
  mode: HeatmapMode,
  voltage: number,
  current: number,
  power: number,
  netNode: number,
  fallbackHex: string
): number | string {
  if (mode === 'off') return fallbackHex;
  if (mode === 'voltage') {
    if (Math.abs(voltage) < 0.05) return 0x334155;
    if (voltage > 0) {
      const t = Math.min(1, voltage / 10);
      return new THREE.Color().setHSL(0.11 - t * 0.11, 0.9, 0.5).getHex();
    }
    const t = Math.min(1, Math.abs(voltage) / 10);
    return new THREE.Color().setHSL(0.58, 0.85, 0.55 - t * 0.12).getHex();
  }
  if (mode === 'current') {
    const t = Math.min(1, Math.abs(current) / 0.025);
    if (t < 0.02) return 0x334155;
    return new THREE.Color().setHSL(0.14 - t * 0.13, 0.95, 0.52).getHex();
  }
  if (mode === 'power') {
    const t = Math.min(1, power / 0.25);
    if (t < 0.02) return 0x334155;
    return new THREE.Color().setHSL(0.06 * (1 - t), 0.95, 0.5).getHex();
  }
  if (mode === 'connectivity') {
    if (netNode === 0) return 0x0f172a;
    const hue = ((netNode * 137.5) % 360) / 360;
    return new THREE.Color().setHSL(hue, 0.78, 0.54).getHex();
  }
  return fallbackHex;
}

interface CameraState {
  theta: number;
  phi: number;
  radius: number;
  targetX: number;
  targetZ: number;
}

const DEFAULT_CAM: CameraState = { theta: 0.18, phi: 0.78, radius: 13.0, targetX: 0, targetZ: 0 };

const CAMERA_PRESETS: Record<'reset' | 'fit' | 'top' | 'front' | 'side', CameraState> = {
  reset: DEFAULT_CAM,
  fit: { theta: 0.08, phi: 0.68, radius: 12.2, targetX: 0, targetZ: 0 },
  top: { theta: 0.001, phi: 0.08, radius: 13.8, targetX: 0, targetZ: 0 },
  front: { theta: 0.001, phi: 1.24, radius: 11.8, targetX: 0, targetZ: 0 },
  side: { theta: Math.PI / 2, phi: 1.0, radius: 13.5, targetX: 0, targetZ: 0 },
};

const QUALITY_TIERS: { id: Quality3D; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

/**
 * Interactive 3D-First Electronics Breadboard Workbench (Phase 2, 3, 4, 8, 11).
 * Features incremental Three.js groups, 4 adaptive quality tiers, WebGL context-loss fallback,
 * 3D library drag-and-drop green/red ghost preview, direct 3D wire creation + endpoint/route
 * dragging, heatmap visualization, camera framing/focus, and full sync with 2D & Schematic views.
 */
const Breadboard3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
    components,
    wires,
    occupancyIndex,
    simulation,
    selectedComponentId,
    selectedWireId,
    activeTool,
    wireColor,
    pendingWireStart,
    dmm,
    scope,
    psu,
    fg,
    theme,
    quality3D,
    setQuality3D,
    exploded3D,
    setExploded3D,
    heatmapMode,
    setHeatmapMode,
    splitRails,
    toggleSplitRails,
    routeHoleToLowerGroundRail,
    workMode,
    activeExperimentId,
    activeAltPreset,
    replicateStepIndex,
    activeFaultSession,
    cameraCommand,
    copilotHighlightHoles,
    draggedCatalogType,
    setDraggedCatalogType,
    setViewMode,
    setActiveTool,
    setWireColor,
    selectComponent,
    selectWire,
    addComponent,
    beginComponentDrag,
    moveComponent,
    commitComponentDrag,
    cancelComponentDrag,
    rotateComponent,
    duplicateComponent,
    removeComponent,
    removeWire,
    handleHoleClick,
    cancelWire,
    moveWireEndpoint,
    beginWireRouteDrag,
    updateWireRoute,
    commitWireRouteDrag,
    cancelWireRouteDrag,
    tidyLayout,
    pushToast,
  } = useLabStore();

  const [webglError, setWebglError] = useState<string | null>(null);
  const [fpsValue, setFpsValue] = useState<number>(60);
  const [hoveredHole3D, setHoveredHole3D] = useState<HoleId | null>(null);
  const [hoveredPoint3D, setHoveredPoint3D] = useState<THREE.Vector3 | null>(null);
  const [dragging3DStatus, setDragging3DStatus] = useState<'idle' | 'ok' | 'blocked'>('idle');
  const [dropPreview, setDropPreview] = useState<{
    type: ComponentType;
    col: number;
    row: number;
    valid: boolean;
  } | null>(null);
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
  const [clickHighlights, setClickHighlights] = useState<{
    pinHole: HoleId | null;
    netHoles: HoleId[];
    wireIds: string[];
    groundWireIds: string[];
    isPositiveRail?: boolean;
    isGroundRail?: boolean;
  }>({ pinHole: null, netHoles: [], wireIds: [], groundWireIds: [] });
  const hoverTimerRef = useRef<number | null>(null);
  const pendingHoverKeyRef = useRef<string>('');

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

  const [cam, setCam] = useState<CameraState>(DEFAULT_CAM);
  const camTargetRef = useRef<CameraState>(DEFAULT_CAM);
  const camCurrentRef = useRef<CameraState>({ ...DEFAULT_CAM });

  const camDragRef = useRef<{ active: boolean; mode: 'orbit' | 'pan'; x: number; y: number }>({
    active: false,
    mode: 'orbit',
    x: 0,
    y: 0,
  });
  const touchPinchRef = useRef<{ dist: number; cx: number; cy: number } | null>(null);
  const compDragRef = useRef<{
    compId: string;
    grabOffX: number;
    grabOffZ: number;
    blocked: boolean;
    moved: boolean;
  } | null>(null);
  const wireHandleDragRef = useRef<{
    wireId: string;
    end: 'from' | 'to' | 'mid';
    startPlanePt?: THREE.Vector3;
    baseControl?: { x: number; y: number; z: number };
    previewHole?: HoleId;
  } | null>(null);

  const raycasterRef = useRef(new THREE.Raycaster());
  const boardPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.26));
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const sceneObjectsRef = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    compGroup?: THREE.Group;
    wireGroup?: THREE.Group;
    overlayGroup?: THREE.Group;
    cache?: ModelAssetCache;
    ringMeshes?: THREE.Mesh[];
  }>({});

  const hideFaultDetails = Boolean(activeFaultSession && !activeFaultSession.submitted);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const conn = useMemo(
    () => buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY, [], splitRails),
    [components, wires, splitRails]
  );

  // Check whether currently selected component has any pin ready for one-click downward GND routing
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

  const replicateTargetHoles = useMemo<HoleId[]>(() => {
    if (workMode !== 'replicate') return [];
    const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
    if (!exp) return [];
    const guide = buildConnectionGuide(exp, activeAltPreset);
    return guide[replicateStepIndex]?.targetHoles ?? [];
  }, [workMode, activeExperimentId, activeAltPreset, replicateStepIndex]);

  const focusSelectedComponent = useCallback(() => {
    if (!selectedComponentId) return;
    const comp = components.find((c) => c.id === selectedComponentId);
    if (!comp) return;
    const w = holeToWorld3D(makeMainHoleId(comp.col, comp.row));
    setCam((c) => ({
      ...c,
      targetX: w.x,
      targetZ: w.z,
      radius: Math.min(c.radius, 6.8),
      phi: Math.min(c.phi, 0.78),
    }));
  }, [selectedComponentId, components]);

  // Execute store-dispatched camera commands
  useEffect(() => {
    if (!cameraCommand) return;
    if (cameraCommand.type === 'focus') {
      focusSelectedComponent();
    } else if (cameraCommand.type in CAMERA_PRESETS) {
      setCam({ ...CAMERA_PRESETS[cameraCommand.type as keyof typeof CAMERA_PRESETS] });
    }
  }, [cameraCommand, focusSelectedComponent]);

  useEffect(() => {
    camTargetRef.current = cam;
  }, [cam]);

  // 1. Initialize Three.js WebGL scene cleanly on theme/quality change with context loss & FPS monitor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: quality3D !== 'low',
        powerPreference: quality3D === 'ultra' || quality3D === 'high' ? 'high-performance' : 'default',
      });
    } catch {
      setWebglError('WebGL hardware acceleration is unavailable on this browser/device.');
      return;
    }
    setWebglError(null);

    const cache = new ModelAssetCache(quality3D);
    const studioBgHex = isDark ? 0x0c1017 : 0xf3f3ee;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(studioBgHex);
    scene.fog = new THREE.Fog(studioBgHex, 20, 48);

    const camera = new THREE.PerspectiveCamera(
      38,
      el.clientWidth / Math.max(1, el.clientHeight),
      0.1,
      100
    );
    const maxDpr = quality3D === 'low' ? 1 : quality3D === 'balanced' ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.08 : 1.02;
    renderer.shadowMap.enabled = quality3D !== 'low';
    if (quality3D !== 'low') {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL rendering context was interrupted.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Calibrated Architectural Studio Lighting
    const hemi = new THREE.HemisphereLight(
      isDark ? 0xe2e8f0 : 0xffffff,
      isDark ? 0x1a2232 : 0xd9d8cf,
      quality3D === 'low' ? 1.0 : 0.82
    );
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, quality3D === 'ultra' ? 1.15 : quality3D === 'high' ? 1.05 : 0.9);
    dirLight.position.set(7, 15, 9);
    if (quality3D !== 'low') {
      dirLight.castShadow = true;
      const mapSize = quality3D === 'ultra' ? 2048 : quality3D === 'high' ? 1536 : 1024;
      dirLight.shadow.mapSize.set(mapSize, mapSize);
      dirLight.shadow.camera.left = -11;
      dirLight.shadow.camera.right = 11;
      dirLight.shadow.camera.top = 6;
      dirLight.shadow.camera.bottom = -6;
      dirLight.shadow.bias = -0.00035;
    }
    scene.add(dirLight);

    if (quality3D === 'high' || quality3D === 'ultra') {
      const rim = new THREE.DirectionalLight(isDark ? 0x5eead4 : 0x99f6e4, quality3D === 'ultra' ? 0.45 : 0.32);
      rim.position.set(-10, 7, -9);
      scene.add(rim);
    }

    // Seamless Infinite Studio Horizon Plane (melts cleanly into scene.fog)
    const horizonGeo = cache.getGeo('studio-horizon', () => new THREE.PlaneGeometry(90, 90));
    const horizonMat = new THREE.MeshStandardMaterial({
      color: studioBgHex,
      roughness: 0.96,
      metalness: 0.0,
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    horizonMesh.rotation.x = -Math.PI / 2;
    horizonMesh.position.y = -0.39;
    horizonMesh.receiveShadow = quality3D !== 'low';
    scene.add(horizonMesh);

    // Matte Ruled ESD Engineering Workbench Mat under breadboard
    const deskMatTex = cache.getWorkbenchMatTexture(isDark);
    const deskMatMtl = new THREE.MeshStandardMaterial({
      map: deskMatTex,
      roughness: quality3D === 'ultra' ? 0.65 : 0.85,
      metalness: 0.03,
    });
    const deskMesh = new THREE.Mesh(
      cache.getGeo('desk-mat', () => new THREE.BoxGeometry(22.4, 0.08, 9.8)),
      deskMatMtl
    );
    deskMesh.position.y = -0.34;
    deskMesh.receiveShadow = quality3D !== 'low';
    scene.add(deskMesh);

    // Anodized Metal Mounting Baseplate under ABS Chassis
    const boardW = (BREADBOARD_COLS + 4) * PITCH;
    const boardD = 5.4;
    const basePlate = new THREE.Mesh(
      cache.getGeo('board-baseplate', () => new THREE.BoxGeometry(boardW + 0.35, 0.06, boardD + 0.35)),
      cache.getMat('board-baseplate-mat', {
        color: isDark ? 0x1e293b : 0xcbd5e1,
        roughness: 0.42,
        metalness: 0.55,
      })
    );
    basePlate.position.y = -0.27;
    basePlate.receiveShadow = quality3D !== 'low';
    scene.add(basePlate);

    // Breadboard Plastic Chassis
    const boardMesh = new THREE.Mesh(
      cache.getGeo('board-chassis', () => new THREE.BoxGeometry(boardW, 0.5, boardD)),
      cache.getMat('board-chassis-mat', {
        color: isDark ? 0x1b2230 : 0xf6f3eb,
        roughness: quality3D === 'ultra' || quality3D === 'high' ? 0.32 : 0.62,
        metalness: quality3D === 'ultra' ? 0.08 : 0.02,
        useNormalMap: quality3D === 'high' || quality3D === 'ultra',
      })
    );
    boardMesh.receiveShadow = quality3D !== 'low';
    scene.add(boardMesh);

    // Crisp Silkscreen Coordinate Layer (cols 1..63, rows a..j, +/- rails)
    const silkTex = cache.getBreadboardSilkscreenTexture(isDark, boardW, boardD, PITCH, BREADBOARD_COLS);
    const silkMat = new THREE.MeshBasicMaterial({
      map: silkTex,
      transparent: true,
      depthWrite: false,
    });
    const silkPlane = new THREE.Mesh(
      cache.getGeo('board-silk-plane', () => new THREE.PlaneGeometry(boardW, boardD)),
      silkMat
    );
    silkPlane.rotation.x = -Math.PI / 2;
    silkPlane.position.y = 0.2512;
    scene.add(silkPlane);

    // Central IC isolation trench
    const trench = new THREE.Mesh(
      cache.getGeo('trench', () => new THREE.BoxGeometry(boardW - 0.6, 0.06, 0.36)),
      cache.getMat('trench-mat', { color: isDark ? 0x0e1219 : 0xe0dbd0, roughness: 0.85 })
    );
    trench.position.y = 0.24;
    trench.receiveShadow = quality3D !== 'low';
    scene.add(trench);

    // Power Rail Stripes (+V Red, GND Blue-Black) + optional Split-Rail Center Break Markers
    const addStripe = (z: number, color: number) => {
      if (!splitRails) {
        const m = new THREE.Mesh(
          cache.getGeo(`stripe-${z}`, () => new THREE.BoxGeometry(boardW - 1.0, 0.02, 0.06)),
          cache.getMat(`stripe-mat-${color}`, { color, roughness: 0.5 })
        );
        m.position.set(0, 0.255, z);
        scene.add(m);
      } else {
        const halfW = (boardW - 1.7) / 2;
        for (const sign of [-1, 1]) {
          const m = new THREE.Mesh(
            cache.getGeo(`stripe-split-${z}-${sign}`, () => new THREE.BoxGeometry(halfW, 0.02, 0.06)),
            cache.getMat(`stripe-mat-${color}`, { color, roughness: 0.5 })
          );
          m.position.set(sign * (halfW / 2 + 0.22), 0.255, z);
          scene.add(m);
        }
      }
    };
    addStripe(-2.35, 0xef4444);
    addStripe(-1.68, 0x1d4ed8);
    addStripe(1.68, 0xef4444);
    addStripe(2.35, 0x1d4ed8);

    const topGndLbl = cache.getLabelSprite('− GND', '#0f172a', '#93c5fd', 0.52, 0.19);
    topGndLbl.position.set(-boardW / 2 + 0.55, 0.35, -1.85);
    scene.add(topGndLbl);
    const botGndLbl = cache.getLabelSprite('⏚ GND', '#0f172a', '#93c5fd', 0.54, 0.2);
    botGndLbl.position.set(-boardW / 2 + 0.55, 0.35, 2.15);
    scene.add(botGndLbl);

    // Instanced 830 Holes
    const totalHoles = BREADBOARD_COLS * 10 + RAIL_COLS.length * 4;
    const holesMesh = new THREE.InstancedMesh(
      cache.getGeo('hole-geo', () => new THREE.BoxGeometry(0.095, 0.032, 0.095)),
      cache.getMat('hole-mat', { color: isDark ? 0x080b10 : 0x33302b, roughness: 0.9 }),
      totalHoles
    );
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let c = 1; c <= BREADBOARD_COLS; c++) {
      for (let r = 0; r < 10; r++) {
        const p = holeToWorld3D(`c${c}r${r}`);
        dummy.position.set(p.x, 0.252, p.z);
        dummy.updateMatrix();
        holesMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    for (const rail of ['top+', 'top-', 'bot+', 'bot-'] as const) {
      for (const col of RAIL_COLS) {
        const p = holeToWorld3D(`rail:${rail}:${col}`);
        dummy.position.set(p.x, 0.252, p.z);
        dummy.updateMatrix();
        holesMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    holesMesh.instanceMatrix.needsUpdate = true;
    scene.add(holesMesh);

    const compGroup = new THREE.Group();
    const wireGroup = new THREE.Group();
    const overlayGroup = new THREE.Group();
    scene.add(compGroup);
    scene.add(wireGroup);
    scene.add(overlayGroup);

    sceneObjectsRef.current = {
      renderer,
      scene,
      camera,
      compGroup,
      wireGroup,
      overlayGroup,
      cache,
      ringMeshes: [],
    };

    const handleResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (compDragRef.current) {
          ev.preventDefault();
          cancelComponentDrag();
          compDragRef.current = null;
          setDragging3DStatus('idle');
        }
        if (wireHandleDragRef.current) {
          ev.preventDefault();
          cancelWireRouteDrag();
          wireHandleDragRef.current = null;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    // Smooth RAF animation loop + rolling FPS monitor for adaptive quality
    let rafId = 0;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsAccumulator = 0;
    let lowFpsStreak = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = now - lastTime;
      lastTime = now;
      if (dt > 0 && dt < 500) {
        frameCount++;
        fpsAccumulator += dt;
        if (fpsAccumulator >= 1000) {
          const avgFps = Math.round((frameCount * 1000) / fpsAccumulator);
          setFpsValue(avgFps);
          frameCount = 0;
          fpsAccumulator = 0;
          if (avgFps < 22 && (quality3D === 'ultra' || quality3D === 'high')) {
            lowFpsStreak++;
            if (lowFpsStreak >= 2) {
              lowFpsStreak = 0;
              const nextQ: Quality3D = quality3D === 'ultra' ? 'high' : 'balanced';
              setQuality3D(nextQ);
              pushToast('info', `Adaptive 3D stepped quality to ${nextQ.toUpperCase()} for smoother performance.`);
            }
          } else {
            lowFpsStreak = 0;
          }
        }
      }

      const cur = camCurrentRef.current;
      const tgt = camTargetRef.current;
      const lerp = 0.18;
      cur.theta += (tgt.theta - cur.theta) * lerp;
      cur.phi += (tgt.phi - cur.phi) * lerp;
      cur.radius += (tgt.radius - cur.radius) * lerp;
      cur.targetX += (tgt.targetX - cur.targetX) * lerp;
      cur.targetZ += (tgt.targetZ - cur.targetZ) * lerp;

      camera.position.set(
        cur.targetX + cur.radius * Math.sin(cur.theta) * Math.sin(cur.phi),
        cur.radius * Math.cos(cur.phi),
        cur.targetZ + cur.radius * Math.cos(cur.theta) * Math.sin(cur.phi)
      );
      camera.lookAt(cur.targetX, 0.25, cur.targetZ);

      const rings = sceneObjectsRef.current.ringMeshes;
      if (rings && rings.length > 0) {
        const s = 1 + 0.22 * Math.sin(now * 0.006);
        for (const r of rings) {
          r.scale.set(s, s, 1);
        }
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      cache.dispose();
      renderer.dispose();
      horizonMat.dispose();
      deskMatMtl.dispose();
      silkMat.dispose();
    };
  }, [isDark, quality3D, splitRails, cancelComponentDrag, cancelWireRouteDrag, setQuality3D, pushToast]);

  // 2. Incremental Component Group Rebuild (never rebuilds wires unnecessarily)
  useEffect(() => {
    const { compGroup, cache } = sceneObjectsRef.current;
    if (!compGroup || !cache) return;
    while (compGroup.children.length > 0) {
      compGroup.remove(compGroup.children[0]);
    }
    for (const comp of components) {
      const group = buildComponent3D({
        comp,
        allComponents: components,
        wires,
        simComp: simulation.components[comp.id],
        isSelected: selectedComponentId === comp.id,
        exploded: exploded3D,
        cache,
        holeToWorld3D,
      });

      if (heatmapMode === 'power') {
        const power = simulation.components[comp.id]?.power ?? 0;
        if (power > 0.02) {
          const haloMat = cache.getMat(`heat-pwr-${Math.min(5, Math.round(power * 20))}`, {
            color: power > 0.2 ? 0xef4444 : 0xf59e0b,
            emissive: power > 0.2 ? 0xef4444 : 0xf59e0b,
            emissiveIntensity: 0.75,
            transparent: true,
            opacity: 0.35,
          });
          const halo = new THREE.Mesh(
            cache.getGeo('heat-sphere', () => new THREE.SphereGeometry(0.32, 12, 10)),
            haloMat
          );
          const pos = holeToWorld3D(makeMainHoleId(comp.col, comp.row));
          halo.position.set(pos.x, 0.55, pos.z);
          group.add(halo);
        }
      }
      compGroup.add(group);
    }
  }, [components, wires, simulation.components, selectedComponentId, exploded3D, heatmapMode, quality3D]);

  // 3. Incremental Wire Group Rebuild (polished Catmull-Rom / quadratic leads + sleeves + controlPoints)
  useEffect(() => {
    const { wireGroup, cache } = sceneObjectsRef.current;
    if (!wireGroup || !cache) return;
    wireGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData?.disposableGeo) {
        obj.geometry.dispose();
      }
    });
    while (wireGroup.children.length > 0) {
      wireGroup.remove(wireGroup.children[0]);
    }

    const tubularSegs =
      quality3D === 'low' ? 10 : quality3D === 'balanced' ? 18 : quality3D === 'high' ? 24 : 32;
    const radialSegs = quality3D === 'low' ? 6 : quality3D === 'ultra' ? 12 : 8;

    for (const w of wires) {
      const p1 = holeToWorld3D(w.from);
      const p2 = holeToWorld3D(w.to);
      const dist = p1.distanceTo(p2);
      const ctrl = w.controlPoints?.[0];
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const downwardGnd = isDownwardGroundWire(w);
      if (ctrl) {
        mid.y = Math.max(0.4, 0.56 + Math.min(1.4, dist * 0.22) + (exploded3D ? 0.35 : 0) + ctrl.y);
        mid.x += ctrl.x;
        mid.z += ctrl.z ?? 0;
      } else if (downwardGnd) {
        // Visually route ground wires low and downward toward the lower ground rail
        mid.y = Math.max(0.4, 0.44 + Math.min(0.65, dist * 0.12) + (exploded3D ? 0.35 : 0));
        mid.z = Math.max(mid.z, 0.9) + 0.22;
      } else {
        mid.y = Math.max(0.42, 0.56 + Math.min(1.4, dist * 0.22) + (exploded3D ? 0.35 : 0));
      }

      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const nodeFrom = conn.getNodeForHole(w.from);
      const vFrom = simulation.nodeVoltages[nodeFrom] ?? 0;
      const iWire = simulation.wireCurrents[w.id] ?? 0;
      const heatColor = getHeatmapColorHex(heatmapMode, vFrom, iWire, 0, nodeFrom, w.color);
      const isSel = selectedWireId === w.id;
      const isClickWire = clickHighlights.wireIds.includes(w.id);
      const isGndPathWire = clickHighlights.groundWireIds.includes(w.id);

      const tubeGeo = new THREE.TubeGeometry(
        curve,
        tubularSegs,
        isSel || isClickWire ? 0.052 : 0.039,
        radialSegs,
        false
      );
      const tubeMat = cache.getMat(
        `wire-${heatColor}-${isSel ? 'sel' : isGndPathWire ? 'gndhi' : isClickWire ? 'hi' : 'n'}`,
        {
          color: heatColor,
          roughness: 0.38,
          metalness: 0.08,
          emissive: isSel
            ? 0x14b8a6
            : isGndPathWire
              ? 0x3b82f6
              : isClickWire
                ? 0x2dd4bf
                : heatmapMode !== 'off'
                  ? heatColor
                  : 0x000000,
          emissiveIntensity: isSel ? 0.48 : isGndPathWire || isClickWire ? 0.55 : heatmapMode !== 'off' ? 0.35 : 0,
        }
      );
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.userData = { wireId: w.id, disposableGeo: true };
      if (quality3D !== 'low') tube.castShadow = true;
      wireGroup.add(tube);

      // Generous invisible raycast cylinder/tube for easy wire picking
      const hitGeo = new THREE.TubeGeometry(curve, 8, 0.13, 6, false);
      const hitMat = cache.getMat('wire-hit-invisible', { color: 0xffffff, transparent: true, opacity: 0.001 });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { wireId: w.id, disposableGeo: true };
      wireGroup.add(hitMesh);

      // Crisp endpoint ferrules / heat-shrink sleeves anchored in breadboard holes
      const sleeveGeo = cache.getGeo('wire-sleeve', () => new THREE.CylinderGeometry(0.05, 0.042, 0.15, 8));
      const sleeveMat = cache.getMat('wire-sleeve-mat', { color: 0x0f172a, roughness: 0.55, metalness: 0.4 });
      for (const ep of [p1, p2]) {
        const sMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
        sMesh.position.set(ep.x, 0.31, ep.z);
        sMesh.userData = { wireId: w.id };
        wireGroup.add(sMesh);
      }
    }
  }, [
    wires,
    selectedWireId,
    heatmapMode,
    quality3D,
    exploded3D,
    conn,
    clickHighlights.wireIds,
    clickHighlights.groundWireIds,
    simulation.nodeVoltages,
    simulation.wireCurrents,
  ]);

  // 4. Incremental Overlay Group (Probes, Replicate Rings, Drop Ghost, Wire Edit Handles, Hole Hover)
  useEffect(() => {
    const { overlayGroup, cache } = sceneObjectsRef.current;
    if (!overlayGroup || !cache) return;
    overlayGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData?.disposableGeo) {
        obj.geometry.dispose();
      }
    });
    while (overlayGroup.children.length > 0) {
      overlayGroup.remove(overlayGroup.children[0]);
    }

    // DMM & CRO 3D Probes
    const add3DProbe = (hole: HoleId | null, color: number) => {
      if (!hole) return;
      const p = holeToWorld3D(hole);
      const tip = new THREE.Mesh(
        cache.getGeo('probe-cone', () => new THREE.ConeGeometry(0.075, 0.58, 10)),
        cache.getMat(`probe-${color}`, { color, emissive: color, emissiveIntensity: 0.25 })
      );
      tip.rotation.x = Math.PI;
      tip.position.set(p.x, 0.58 + (exploded3D ? 0.3 : 0), p.z);
      overlayGroup.add(tip);
    };
    add3DProbe(dmm.redProbe, 0xef4444);
    add3DProbe(dmm.blackProbe, 0x334155);
    if (scope.enabled) {
      add3DProbe(scope.ch1Probe, 0x14b8a6);
      add3DProbe(scope.ch2Probe, 0xf59e0b);
    }

    // Replicate / Copilot Target Hole Rings
    const ringMeshes: THREE.Mesh[] = [];
    const targetRings = Array.from(new Set([...replicateTargetHoles, ...copilotHighlightHoles]));
    if (targetRings.length > 0) {
      const ringGeo = cache.getGeo('rep-ring', () => new THREE.RingGeometry(0.08, 0.145, 20));
      const ringMat = cache.getMat('rep-ring-mat', {
        color: 0x14b8a6,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.9,
      });
      for (const h of targetRings) {
        const p = holeToWorld3D(h);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p.x, 0.276, p.z);
        overlayGroup.add(ring);
        ringMeshes.push(ring);
      }
    }
    sceneObjectsRef.current.ringMeshes = ringMeshes;

    // Highlight ONLY clicked/selected pin + connected net/rail segment (never flash highlights on hover)
    if (clickHighlights.pinHole) {
      const pPin = holeToWorld3D(clickHighlights.pinHole);
      const pinRing = new THREE.Mesh(
        cache.getGeo('pin-hi-ring', () => new THREE.RingGeometry(0.08, 0.14, 18)),
        cache.getMat(`pin-hi-mat-${clickHighlights.isGroundRail ? 'gnd' : clickHighlights.isPositiveRail ? 'pos' : 'sig'}`, {
          color: clickHighlights.isGroundRail ? 0x60a5fa : clickHighlights.isPositiveRail ? 0xf87171 : 0xf59e0b,
          emissive: clickHighlights.isGroundRail ? 0x3b82f6 : clickHighlights.isPositiveRail ? 0xef4444 : 0xf59e0b,
          emissiveIntensity: 0.9,
        })
      );
      pinRing.rotation.x = -Math.PI / 2;
      pinRing.position.set(pPin.x, 0.278, pPin.z);
      overlayGroup.add(pinRing);
    }

    if (clickHighlights.netHoles.length > 0) {
      const ringCol = clickHighlights.isPositiveRail
        ? 0xef4444
        : clickHighlights.isGroundRail
          ? 0x3b82f6
          : 0x2dd4bf;
      const hiGeo = cache.getGeo('hi-ring', () => new THREE.RingGeometry(0.06, 0.1, 14));
      const hiMat = cache.getMat(`hi-ring-mat-${ringCol}`, {
        color: ringCol,
        emissive: ringCol,
        emissiveIntensity: 0.68,
      });
      for (const h of clickHighlights.netHoles) {
        const p = holeToWorld3D(h);
        const r = new THREE.Mesh(hiGeo, hiMat);
        r.rotation.x = -Math.PI / 2;
        r.position.set(p.x, 0.273, p.z);
        overlayGroup.add(r);
      }
    }

    // Subtle single-hole target cursor only while actively drawing wires or placing probes
    if ((activeTool !== 'select' || Boolean(pendingWireStart)) && hoveredHole3D) {
      const p = holeToWorld3D(hoveredHole3D);
      const targetGeo = cache.getGeo('hi-ring', () => new THREE.RingGeometry(0.06, 0.1, 14));
      const targetMat = cache.getMat('hi-ring-mat-cursor', {
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
      });
      const r = new THREE.Mesh(targetGeo, targetMat);
      r.rotation.x = -Math.PI / 2;
      r.position.set(p.x, 0.274, p.z);
      overlayGroup.add(r);
    }

    // Drop Footprint Preview Ghost (Green valid / Red conflict)
    if (dropPreview) {
      const def = COMPONENT_LIBRARY[dropPreview.type];
      if (def) {
        const fp = getComponentFootprint(
          { col: dropPreview.col, row: dropPreview.row, rotation: 0, type: dropPreview.type },
          def,
          0
        );
        const tl = holeToWorld3D(makeMainHoleId(fp.coreBox.minCol, fp.coreBox.minRow));
        const br = holeToWorld3D(makeMainHoleId(fp.coreBox.maxCol, fp.coreBox.maxRow));
        const w = Math.max(0.35, Math.abs(br.x - tl.x) + 0.35);
        const d = Math.max(0.35, Math.abs(br.z - tl.z) + 0.35);
        const colHex = dropPreview.valid ? 0x22c55e : 0xef4444;
        const ghostGeo = new THREE.BoxGeometry(w, 0.28, d);
        const ghostMat = cache.getMat(`drop-ghost-${colHex}`, {
          color: colHex,
          emissive: colHex,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.42,
        });
        const ghost = new THREE.Mesh(ghostGeo, ghostMat);
        ghost.userData.disposableGeo = true;
        ghost.position.set((tl.x + br.x) / 2, 0.42, (tl.z + br.z) / 2);
        overlayGroup.add(ghost);
      }
    }

    // Live 3D Wire Rubber-Band Preview
    if (pendingWireStart) {
      const p1 = holeToWorld3D(pendingWireStart);
      const startMarker = new THREE.Mesh(
        cache.getGeo('wire-start-sph', () => new THREE.SphereGeometry(0.085, 12, 10)),
        cache.getMat('wire-start-mat', { color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.8 })
      );
      startMarker.position.set(p1.x, 0.32, p1.z);
      overlayGroup.add(startMarker);

      if (hoveredPoint3D) {
        const target = hoveredHole3D ? holeToWorld3D(hoveredHole3D) : hoveredPoint3D;
        const mid = new THREE.Vector3().addVectors(p1, target).multiplyScalar(0.5);
        mid.y = 0.65 + Math.min(1.0, p1.distanceTo(target) * 0.2);
        const curve = new THREE.QuadraticBezierCurve3(p1, mid, target);
        const rGeo = new THREE.TubeGeometry(curve, 14, 0.03, 6, false);
        const rMat = cache.getMat(`rubber-${wireColor}`, {
          color: wireColor,
          transparent: true,
          opacity: 0.72,
        });
        const rMesh = new THREE.Mesh(rGeo, rMat);
        rMesh.userData.disposableGeo = true;
        overlayGroup.add(rMesh);
      }
    }

    // Draggable 3D Handles for Selected Wire (From Endpoint, To Endpoint, Midpoint Route)
    if (selectedWireId) {
      const selW = wires.find((w) => w.id === selectedWireId);
      if (selW) {
        const p1 = holeToWorld3D(selW.from);
        const p2 = holeToWorld3D(selW.to);
        const dist = p1.distanceTo(p2);
        const ctrl = selW.controlPoints?.[0];
        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        mid.y = Math.max(0.42, 0.56 + Math.min(1.4, dist * 0.22) + (exploded3D ? 0.35 : 0) + (ctrl?.y ?? 0));
        if (ctrl) {
          mid.x += ctrl.x;
          mid.z += ctrl.z ?? 0;
        }

        const epGeo = cache.getGeo('wire-ep-handle', () => new THREE.SphereGeometry(0.095, 14, 12));
        const epMat = cache.getMat('wire-ep-mat', {
          color: 0xf97316,
          emissive: 0xf97316,
          emissiveIntensity: 0.5,
        });
        const hFrom = new THREE.Mesh(epGeo, epMat);
        hFrom.position.set(p1.x, 0.38, p1.z);
        hFrom.userData = { wireHandle: { wireId: selW.id, end: 'from' } };
        overlayGroup.add(hFrom);

        const hTo = new THREE.Mesh(epGeo, epMat);
        hTo.position.set(p2.x, 0.38, p2.z);
        hTo.userData = { wireHandle: { wireId: selW.id, end: 'to' } };
        overlayGroup.add(hTo);

        const midGeo = cache.getGeo('wire-mid-handle', () => new THREE.SphereGeometry(0.11, 14, 12));
        const midMat = cache.getMat('wire-mid-mat', {
          color: 0x14b8a6,
          emissive: 0x14b8a6,
          emissiveIntensity: 0.65,
        });
        const hMid = new THREE.Mesh(midGeo, midMat);
        hMid.position.copy(mid);
        hMid.userData = { wireHandle: { wireId: selW.id, end: 'mid' } };
        overlayGroup.add(hMid);
      }
    }
  }, [
    dmm,
    scope,
    exploded3D,
    replicateTargetHoles,
    copilotHighlightHoles,
    hoveredHole3D,
    hoveredPoint3D,
    conn,
    dropPreview,
    pendingWireStart,
    activeTool,
    wireColor,
    selectedWireId,
    wires,
    clickHighlights,
  ]);

  const computeBoardRay = (clientX: number, clientY: number) => {
    const { renderer, camera } = sceneObjectsRef.current;
    if (!renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycasterRef.current.setFromCamera(ndc, camera);
    const planeHit = new THREE.Vector3();
    const hasPlaneHit = raycasterRef.current.ray.intersectPlane(boardPlaneRef.current, planeHit);
    return { raycaster: raycasterRef.current, planeHit: hasPlaneHit ? planeHit : null };
  };

  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-bench-bg p-6 text-center">
        <AlertTriangle className="h-9 w-9 text-bench-amber" />
        <h3 className="text-sm font-semibold text-bench-ink">3D WebGL Workbench Fallback</h3>
        <p className="max-w-md text-xs text-bench-muted">
          {webglError} Your circuit state and simulation are intact—switch to the synchronized 2D or Schematic view to continue.
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setViewMode('2d')}
            className="rounded-sharp bg-bench-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-bench-accent-hover"
          >
            Open 2D Breadboard View
          </button>
          <button
            onClick={() => setViewMode('schematic')}
            className="rounded-sharp border border-bench-border bg-bench-surface px-3 py-1.5 text-xs font-medium text-bench-ink"
          >
            Open Schematic View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-bench-bg select-none touch-none"
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => {
        e.preventDefault();
        const rawType = e.dataTransfer.types.includes('application/x-voltbench-comp')
          ? e.dataTransfer.getData('application/x-voltbench-comp')
          : '';
        const ray = computeBoardRay(e.clientX, e.clientY);
        if (!ray?.planeHit) return;
        const nearest = worldXZToNearestMainHole(ray.planeHit.x, ray.planeHit.z);
        const candType = (
          rawType && rawType in COMPONENT_LIBRARY
            ? rawType
            : draggedCatalogType ?? 'resistor'
        ) as ComponentType;
        const def = COMPONENT_LIBRARY[candType];
        const clamped = clampComponentAnchor(nearest.col, nearest.row, 0, def);
        const conflict = findComponentOverlap(
          { id: '__preview', type: candType, col: clamped.col, row: clamped.row, rotation: 0 },
          components,
          COMPONENT_LIBRARY,
          occupancyIndex
        );
        setDropPreview({ type: candType, col: clamped.col, row: clamped.row, valid: conflict === null });
      }}
      onDragLeave={() => setDropPreview(null)}
      onDrop={(e) => {
        e.preventDefault();
        setDropPreview(null);
        const dtType = e.dataTransfer.getData('application/x-voltbench-comp') as ComponentType;
        const compType = dtType && dtType in COMPONENT_LIBRARY ? dtType : draggedCatalogType;
        setDraggedCatalogType(null);
        if (!compType || !(compType in COMPONENT_LIBRARY)) return;
        const ray = computeBoardRay(e.clientX, e.clientY);
        const pos = ray?.planeHit
          ? worldXZToNearestMainHole(ray.planeHit.x, ray.planeHit.z)
          : { col: 18, row: COMPONENT_LIBRARY[compType].isDip ? 4 : 2 };
        const placed = addComponent(compType, pos.col, pos.row, true);
        if (placed) {
          const shifted = placed.col !== pos.col || placed.row !== pos.row;
          pushToast(
            'info',
            `${shifted ? 'Nearest free slot picked — placed' : 'Placed'} ${COMPONENT_LIBRARY[compType].shortName} at ${ROW_LETTERS[placed.row].toUpperCase()}${placed.col}`
          );
        }
      }}
      onTouchStart={(e) => {
        if (e.touches.length === 2) {
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          touchPinchRef.current = {
            dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY),
            cx: (t0.clientX + t1.clientX) / 2,
            cy: (t0.clientY + t1.clientY) / 2,
          };
        }
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 2 && touchPinchRef.current) {
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          const cx = (t0.clientX + t1.clientX) / 2;
          const cy = (t0.clientY + t1.clientY) / 2;
          const dDist = dist - touchPinchRef.current.dist;
          const dCx = cx - touchPinchRef.current.cx;
          const dCy = cy - touchPinchRef.current.cy;
          touchPinchRef.current = { dist, cx, cy };
          setCam((c) => ({
            ...c,
            radius: Math.max(4.5, Math.min(24, c.radius - dDist * 0.03)),
            targetX: Math.max(-8, Math.min(8, c.targetX - dCx * 0.015)),
            targetZ: Math.max(-4, Math.min(4, c.targetZ - dCy * 0.015)),
          }));
        }
      }}
      onTouchEnd={() => {
        touchPinchRef.current = null;
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        setTooltip((prev) => ({ ...prev, target: null }));
        const { compGroup, wireGroup, overlayGroup } = sceneObjectsRef.current;
        const rayInfo = computeBoardRay(e.clientX, e.clientY);

        if (e.button === 0 && !e.shiftKey && rayInfo && overlayGroup && compGroup && wireGroup) {
          // 1. Check draggable wire handles first when a wire is selected
          const handleHits = rayInfo.raycaster.intersectObjects(overlayGroup.children, true);
          for (const h of handleHits) {
            const wh = h.object.userData?.wireHandle as
              | { wireId: string; end: 'from' | 'to' | 'mid' }
              | undefined;
            if (wh) {
              const targetWire = wires.find((w) => w.id === wh.wireId);
              if (targetWire) {
                if (wh.end === 'mid') {
                  beginWireRouteDrag(wh.wireId);
                  wireHandleDragRef.current = {
                    wireId: wh.wireId,
                    end: 'mid',
                    startPlanePt: rayInfo.planeHit?.clone(),
                    baseControl: targetWire.controlPoints?.[0]
                      ? {
                          x: targetWire.controlPoints[0].x,
                          y: targetWire.controlPoints[0].y,
                          z: targetWire.controlPoints[0].z ?? 0,
                        }
                      : { x: 0, y: 0, z: 0 },
                  };
                } else {
                  wireHandleDragRef.current = { wireId: wh.wireId, end: wh.end };
                }
                return;
              }
            }
          }

          // 2. If Wire or Probe placement tool active, click targets hole immediately
          if (activeTool !== 'select' && rayInfo.planeHit) {
            const hole = worldXZToNearestAnyHole(rayInfo.planeHit.x, rayInfo.planeHit.z);
            handleHoleClick(hole);
            return;
          }

          // 3. Check Component selection & dragging
          const compHits = rayInfo.raycaster.intersectObjects(compGroup.children, true);
          let hitCompId: string | null = null;
          for (const h of compHits) {
            let obj: THREE.Object3D | null = h.object;
            while (obj) {
              if (obj.userData?.componentId) {
                hitCompId = obj.userData.componentId as string;
                break;
              }
              obj = obj.parent;
            }
            if (hitCompId) break;
          }
          if (hitCompId && rayInfo.planeHit) {
            const comp = useLabStore.getState().components.find((c) => c.id === hitCompId);
            if (comp) {
              const anchorW = holeToWorld3D(makeMainHoleId(comp.col, comp.row));
              selectComponent(comp.id);
              const def = COMPONENT_LIBRARY[comp.type];
              if (def) {
                const pinHoles = getComponentPinHoles(comp, def);
                let bestPinId = def.pins[0]?.id;
                let bestPinHole = bestPinId ? pinHoles[bestPinId] : undefined;
                let bestDist = Infinity;
                for (const pin of def.pins) {
                  const pHole = pinHoles[pin.id];
                  if (!pHole) continue;
                  const pWorld = holeToWorld3D(pHole);
                  const d = Math.hypot(rayInfo.planeHit.x - pWorld.x, rayInfo.planeHit.z - pWorld.z);
                  if (d < bestDist) {
                    bestDist = d;
                    bestPinId = pin.id;
                    bestPinHole = pHole;
                  }
                }
                if (bestPinId && bestPinHole) {
                  const termData = buildTerminalInspection({
                    holeId: bestPinHole,
                    compPin: { comp, pinId: bestPinId },
                    components,
                    wires,
                    sim: simulation,
                    psu,
                    fg,
                    conn,
                    splitRails,
                  });
                  setClickHighlights({
                    pinHole: bestPinHole,
                    netHoles: termData.highlightHoles,
                    wireIds: termData.connectedWireIds,
                    groundWireIds: termData.groundPathWireIds,
                    isPositiveRail: termData.polarity === 'positive',
                    isGroundRail: termData.polarity === 'ground',
                  });
                }
              }
              beginComponentDrag(comp.id);
              compDragRef.current = {
                compId: comp.id,
                grabOffX: rayInfo.planeHit.x - anchorW.x,
                grabOffZ: rayInfo.planeHit.z - anchorW.z,
                blocked: false,
                moved: false,
              };
              setDragging3DStatus('ok');
              return;
            }
          }

          // 4. Check Wire selection
          const wireHits = rayInfo.raycaster.intersectObjects(wireGroup.children, true);
          for (const h of wireHits) {
            if (h.object.userData?.wireId) {
              const wid = h.object.userData.wireId as string;
              const wObj = wires.find((w) => w.id === wid);
              selectWire(wid);
              setClickHighlights(
                wObj
                  ? {
                      pinHole: wObj.from,
                      netHoles: [wObj.from, wObj.to],
                      wireIds: [wObj.id],
                      groundWireIds: isDownwardGroundWire(wObj) ? [wObj.id] : [],
                    }
                  : { pinHole: null, netHoles: [], wireIds: [], groundWireIds: [] }
              );
              return;
            }
          }
        }

        const mode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
        camDragRef.current = { active: true, mode, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const rayInfo = computeBoardRay(e.clientX, e.clientY);

        if (wireHandleDragRef.current && rayInfo?.planeHit) {
          const hd = wireHandleDragRef.current;
          if (hd.end === 'mid' && hd.startPlanePt && hd.baseControl) {
            const dx = hd.baseControl.x + (rayInfo.planeHit.x - hd.startPlanePt.x);
            const dz = hd.baseControl.z + (rayInfo.planeHit.z - hd.startPlanePt.z);
            const dy = hd.baseControl.y + Math.max(-0.25, Math.min(1.6, -dz * 0.15));
            updateWireRoute(hd.wireId, [{ x: Number(dx.toFixed(3)), y: Number(dy.toFixed(3)), z: Number(dz.toFixed(3)) }], true);
          } else {
            const hole = worldXZToNearestAnyHole(rayInfo.planeHit.x, rayInfo.planeHit.z);
            hd.previewHole = hole;
            setHoveredHole3D(hole);
          }
          return;
        }

        if (compDragRef.current && rayInfo?.planeHit) {
          compDragRef.current.moved = true;
          const target = worldXZToNearestMainHole(
            rayInfo.planeHit.x - compDragRef.current.grabOffX,
            rayInfo.planeHit.z - compDragRef.current.grabOffZ
          );
          const ok = moveComponent(compDragRef.current.compId, target.col, target.row, true);
          compDragRef.current.blocked = !ok;
          setDragging3DStatus(ok ? 'ok' : 'blocked');
          return;
        }

        if (camDragRef.current.active) {
          const dx = e.clientX - camDragRef.current.x;
          const dy = e.clientY - camDragRef.current.y;
          camDragRef.current.x = e.clientX;
          camDragRef.current.y = e.clientY;
          if (camDragRef.current.mode === 'pan') {
            setCam((c) => ({
              ...c,
              targetX: Math.max(-8, Math.min(8, c.targetX - dx * 0.015)),
              targetZ: Math.max(-4, Math.min(4, c.targetZ - dy * 0.015)),
            }));
          } else {
            setCam((c) => ({
              ...c,
              theta: c.theta - dx * 0.008,
              phi: Math.max(0.08, Math.min(1.45, c.phi - dy * 0.008)),
            }));
          }
          return;
        }

        // Smart terminal / pin / wire / rail hover raycasting (active even while drawing/dragging wires)
        if (rayInfo?.planeHit) {
          const hitPt = rayInfo.planeHit;
          const nearHole = worldXZToNearestAnyHole(hitPt.x, hitPt.z);
          setHoveredPoint3D(hitPt);
          setHoveredHole3D(nearHole);

          if (wireHandleDragRef.current) {
            const hd = wireHandleDragRef.current;
            if (hd.end === 'mid') {
              scheduleTooltip('', { target: null, x: e.clientX, y: e.clientY });
              return;
            }
          }

          if (!hideFaultDetails && sceneObjectsRef.current.compGroup && sceneObjectsRef.current.wireGroup) {
            const cHits = rayInfo.raycaster.intersectObjects(sceneObjectsRef.current.compGroup.children, true);
            let hCompId: string | null = null;
            for (const h of cHits) {
              let o: THREE.Object3D | null = h.object;
              while (o) {
                if (o.userData?.componentId) {
                  hCompId = o.userData.componentId as string;
                  break;
                }
                o = o.parent;
              }
              if (hCompId) break;
            }
            if (hCompId) {
              const comp = components.find((c) => c.id === hCompId);
              const def = comp ? COMPONENT_LIBRARY[comp.type] : undefined;
              if (comp && def) {
                const pinHoles = getComponentPinHoles(comp, def);
                let bestPinId = def.pins[0]?.id;
                let bestPinHole = bestPinId ? pinHoles[bestPinId] : nearHole;
                let bestDist = Infinity;
                for (const pin of def.pins) {
                  const pHole = pinHoles[pin.id];
                  if (!pHole) continue;
                  const pWorld = holeToWorld3D(pHole);
                  const d = Math.hypot(hitPt.x - pWorld.x, hitPt.z - pWorld.z);
                  if (d < bestDist) {
                    bestDist = d;
                    bestPinId = pin.id;
                    bestPinHole = pHole;
                  }
                }
                if (bestPinId && bestPinHole) {
                  const termData = buildTerminalInspection({
                    holeId: bestPinHole,
                    compPin: { comp, pinId: bestPinId },
                    components,
                    wires,
                    sim: simulation,
                    psu,
                    fg,
                    conn,
                    splitRails,
                  });
                  scheduleTooltip(`pin:${comp.id}:${bestPinId}`, {
                    target: { kind: 'terminal', data: termData },
                    x: e.clientX,
                    y: e.clientY,
                  });
                  return;
                }
              }
            }

            const wHits = rayInfo.raycaster.intersectObjects(sceneObjectsRef.current.wireGroup.children, true);
            const hWireId = wHits.find((h) => h.object.userData?.wireId)?.object.userData.wireId as string | undefined;
            if (hWireId) {
              const wObj = wires.find((w) => w.id === hWireId);
              if (wObj) {
                const data = buildWireExplanation(wObj, components, wires, simulation, conn);
                scheduleTooltip(`wire:${wObj.id}`, {
                  target: { kind: 'wire', data },
                  x: e.clientX,
                  y: e.clientY,
                });
                return;
              }
            }

            // Show lightweight informational tooltip on hover without flashing board highlights
            if (Math.abs(hitPt.x) <= 8.8 && Math.abs(hitPt.z) <= 2.65) {
              const holeInfo = buildTerminalInspection({
                holeId: nearHole,
                components,
                wires,
                sim: simulation,
                psu,
                fg,
                conn,
                splitRails,
              });
              scheduleTooltip(`hole:${nearHole}`, {
                target: { kind: 'terminal', data: holeInfo },
                x: e.clientX,
                y: e.clientY,
              });
              return;
            }
          }
          scheduleTooltip('', { target: null, x: e.clientX, y: e.clientY });
        }
      }}
      onPointerUp={(e) => {
        if (wireHandleDragRef.current) {
          const hd = wireHandleDragRef.current;
          if (hd.end === 'mid') {
            commitWireRouteDrag();
          } else if (hd.previewHole) {
            moveWireEndpoint(hd.wireId, hd.end, hd.previewHole);
          }
          wireHandleDragRef.current = null;
        }
        if (compDragRef.current) {
          if (compDragRef.current.blocked) {
            pushToast('warning', '3D drop rejected on overlap — kept last valid hole.');
          }
          commitComponentDrag();
          compDragRef.current = null;
          setDragging3DStatus('idle');
        }
        // Quick click (< 5px drag): highlight & inspect clicked hole/rail on board, or clear highlights when clicking off-board
        if (
          pointerDownPosRef.current &&
          Math.hypot(e.clientX - pointerDownPosRef.current.x, e.clientY - pointerDownPosRef.current.y) < 5
        ) {
          const rayInfo = computeBoardRay(e.clientX, e.clientY);
          if (
            camDragRef.current.active &&
            rayInfo?.planeHit &&
            Math.abs(rayInfo.planeHit.x) <= 8.8 &&
            Math.abs(rayInfo.planeHit.z) <= 2.65 &&
            !hideFaultDetails
          ) {
            const hole = worldXZToNearestAnyHole(rayInfo.planeHit.x, rayInfo.planeHit.z);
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
            selectComponent(null);
            selectWire(null);
            setClickHighlights({
              pinHole: hole,
              netHoles: tData.highlightHoles,
              wireIds: tData.connectedWireIds,
              groundWireIds: tData.groundPathWireIds,
              isPositiveRail: tData.railInfo ? tData.polarity === 'positive' : false,
              isGroundRail: tData.railInfo ? tData.polarity === 'ground' || tData.polarity === 'negative' : false,
            });
            if (e.pointerType === 'touch') {
              setPinnedTooltip({ target: { kind: 'terminal', data: tData }, x: e.clientX, y: e.clientY });
            } else {
              setPinnedTooltip(null);
            }
          } else if (camDragRef.current.active) {
            selectComponent(null);
            selectWire(null);
            setClickHighlights({ pinHole: null, netHoles: [], wireIds: [], groundWireIds: [] });
            setPinnedTooltip(null);
          }
        }
        camDragRef.current.active = false;
        pointerDownPosRef.current = null;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
      }}
      onPointerCancel={() => {
        if (wireHandleDragRef.current) {
          cancelWireRouteDrag();
          wireHandleDragRef.current = null;
        }
        if (compDragRef.current) {
          cancelComponentDrag();
          compDragRef.current = null;
          setDragging3DStatus('idle');
        }
        camDragRef.current.active = false;
      }}
      onPointerLeave={() => {
        if (hoverTimerRef.current) {
          window.clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        pendingHoverKeyRef.current = '';
        setHoveredHole3D(null);
        setHoveredPoint3D(null);
        setTooltip((prev) => ({ ...prev, target: null }));
      }}
      onWheel={(e) => {
        setCam((c) => ({
          ...c,
          radius: Math.max(4.5, Math.min(24, c.radius + e.deltaY * 0.01)),
        }));
      }}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left Floating 3D Workbench Toolbar (Tools, Wire Colours, Actions, Heatmap) */}
      <div
        className="absolute left-3 top-3 flex max-w-[60vw] flex-wrap items-center gap-1.5 rounded-panel border border-bench-border bg-bench-surface/88 p-1.5 text-[11px] shadow-sm backdrop-blur-md"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            className={`flex items-center gap-1 rounded-sharp px-2 py-0.5 font-medium ${
              activeTool === 'select' ? 'bg-bench-accent text-white' : 'text-bench-muted hover:text-bench-ink'
            }`}
            title="Select & Drag in 3D (V)"
          >
            <MousePointer2 className="h-3 w-3" />
            <span className="hidden sm:inline">Select</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('wire')}
            className={`flex items-center gap-1 rounded-sharp px-2 py-0.5 font-medium ${
              activeTool === 'wire' ? 'bg-bench-accent text-white' : 'text-bench-muted hover:text-bench-ink'
            }`}
            title="Draw Jumper Wire in 3D (W)"
          >
            <Waypoints className="h-3 w-3" />
            <span className="hidden sm:inline">Wire</span>
          </button>
        </div>

        {/* Wire colour swatches */}
        <div className="hidden items-center gap-1 border-l border-bench-border pl-1.5 md:flex">
          {WIRE_COLORS.map((wc) => (
            <button
              key={wc.hex}
              type="button"
              onClick={() => {
                setWireColor(wc.hex);
                setActiveTool('wire');
              }}
              title={wc.name}
              aria-label={`3D Wire ${wc.name}`}
              className={`h-3.5 w-3.5 rounded-full border ${
                wireColor === wc.hex
                  ? 'scale-110 ring-2 ring-bench-accent ring-offset-1 ring-offset-bench-surface'
                  : 'border-bench-border-strong'
              }`}
              style={{ backgroundColor: wc.hex }}
            />
          ))}
        </div>

        {selectedComponentId && (
          <div className="flex items-center gap-1 border-l border-bench-border pl-1.5">
            <button
              type="button"
              onClick={() => rotateComponent(selectedComponentId)}
              className="rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5 text-bench-ink hover:border-bench-accent"
              title="Rotate 90° (R)"
            >
              <RotateCw className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => duplicateComponent(selectedComponentId)}
              className="rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5 text-bench-ink hover:border-bench-accent"
              title="Duplicate Selected"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={focusSelectedComponent}
              className="rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5 text-bench-accent hover:border-bench-accent"
              title="Focus Camera on Selected Component"
            >
              <Focus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => removeComponent(selectedComponentId)}
              className="rounded-sharp border border-bench-danger/40 bg-bench-panel px-1.5 py-0.5 text-bench-danger hover:bg-bench-danger/10"
              title="Delete Selected (Del)"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}

        {selectedWireId && (
          <button
            type="button"
            onClick={() => removeWire(selectedWireId)}
            className="flex items-center gap-1 rounded-sharp border border-bench-danger/40 px-2 py-0.5 text-bench-danger hover:bg-bench-danger/10"
          >
            <Trash2 className="h-3 w-3" />
            Remove Wire
          </button>
        )}

        {selectedRouteableGnd && (
          <button
            type="button"
            onClick={() =>
              routeHoleToLowerGroundRail(
                selectedRouteableGnd.holeId,
                `${selectedRouteableGnd.compLabel} GND`
              )
            }
            className="flex items-center gap-1 rounded-sharp bg-slate-900 px-2 py-0.5 font-medium text-white hover:bg-slate-800"
            title={`Route ${selectedRouteableGnd.compLabel} ${selectedRouteableGnd.pinLabel} down to Lower GND Rail`}
          >
            <ArrowDownToLine className="h-3 w-3" />
            <span className="hidden sm:inline">Ground Pin</span>
          </button>
        )}

        <button
          type="button"
          onClick={tidyLayout}
          disabled={components.length === 0}
          className="hidden items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-2 py-0.5 text-bench-ink hover:border-bench-accent disabled:opacity-40 lg:flex"
          title="Tidy Layout"
        >
          <Grid className="h-3 w-3 text-bench-accent" />
          Tidy
        </button>

        {/* Live Electrical Heatmap Selector */}
        <div className="flex items-center gap-1 border-l border-bench-border pl-1.5">
          <Layers className="h-3 w-3 text-bench-accent" />
          <select
            aria-label="Live Electrical Heatmap Mode"
            value={heatmapMode}
            onChange={(e) => setHeatmapMode(e.target.value as HeatmapMode)}
            className="rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5 font-mono text-[10px] text-bench-ink"
          >
            <option value="off">Heatmap: Off</option>
            <option value="voltage">Voltage Map</option>
            <option value="current">Current Map</option>
            <option value="power">Power Map</option>
            <option value="connectivity">Connectivity Map</option>
          </select>
        </div>
      </div>

      {/* Top-right 3D Camera Presets, Exploded View & 4-Tier Quality Selector */}
      <div
        className="absolute right-3 top-3 flex flex-wrap items-center gap-1.5 rounded-panel border border-bench-border bg-bench-surface/88 p-1.5 text-[11px] shadow-sm backdrop-blur-md"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
          {(['top', 'front', 'side', 'fit', 'reset'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCam({ ...CAMERA_PRESETS[preset] })}
              className="rounded-sharp px-1.5 py-0.5 font-mono text-[10px] capitalize text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
              title={`Switch camera to ${preset} view`}
            >
              {preset === 'fit' ? <Maximize2 className="h-3 w-3" /> : preset}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={toggleSplitRails}
          className={`rounded-sharp border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
            splitRails
              ? 'border-blue-500/60 bg-blue-600/15 text-blue-700 dark:text-blue-300'
              : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
          }`}
          title="Toggle Split Power Rails (electrically separates Cols 3–31 and Cols 33–61)"
        >
          {splitRails ? 'Rails: Split' : 'Rails: Full'}
        </button>

        <button
          type="button"
          onClick={() => setExploded3D(!exploded3D)}
          className={`rounded-sharp border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
            exploded3D
              ? 'border-bench-accent bg-bench-accent text-white'
              : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
          }`}
          title="Lift components vertically off the breadboard to inspect pin alignment"
        >
          {exploded3D ? 'Exploded: ON' : 'Exploded'}
        </button>

        <div className="flex items-center gap-0.5 rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5">
          {QUALITY_TIERS.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setQuality3D(q.id)}
              className={`rounded-sharp px-1.5 py-0.5 font-mono text-[10px] ${
                quality3D === q.id
                  ? 'bg-bench-accent text-white'
                  : 'text-bench-muted hover:text-bench-ink'
              }`}
              title={`3D Quality: ${q.label}`}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pending Wire / Active Probe Top Center Pill */}
      {(activeTool !== 'select' || pendingWireStart) && (
        <div
          className="absolute left-1/2 top-14 -translate-x-1/2 flex items-center gap-2 rounded-panel border border-bench-accent/50 bg-bench-surface/90 px-3 py-1 text-[11px] text-bench-ink shadow-sm backdrop-blur-md"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span>
            {activeTool === 'wire' || pendingWireStart
              ? pendingWireStart
                ? `Click destination 3D hole to wire from ${formatHoleLabel(pendingWireStart)}`
                : '3D Wire Tool: Click start hole then destination hole'
              : `Click any 3D hole to place ${activeTool.replace('_', ' ').toUpperCase()}`}
          </span>
          <button
            type="button"
            onClick={() => {
              cancelWire();
              setActiveTool('select');
            }}
            className="font-semibold text-bench-accent hover:underline"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Bottom-left Live 3D Telemetry & Controls Hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2.5 rounded-panel border border-bench-border bg-bench-surface/88 px-3 py-1.5 font-mono text-[11px] text-bench-muted shadow-sm backdrop-blur-md">
        <span>
          Hole:{' '}
          <strong className="text-bench-ink">{hoveredHole3D ? formatHoleLabel(hoveredHole3D) : '—'}</strong>
        </span>
        {hoveredHole3D && (
          <>
            <span>|</span>
            <span>
              N{conn.getNodeForHole(hoveredHole3D)}:{' '}
              <strong className="text-bench-accent">
                {formatVoltage(simulation.nodeVoltages[conn.getNodeForHole(hoveredHole3D)] ?? 0)}
              </strong>
            </span>
          </>
        )}
        <span className="hidden sm:inline">|</span>
        <span className="hidden sm:inline">
          {quality3D.toUpperCase()} ({fpsValue} fps)
        </span>
        <span className="hidden lg:inline">|</span>
        <span className="hidden lg:inline">
          {selectedWireId
            ? `Drag orange ends to rewire • Drag teal midpoint to bend route • I=${formatCurrent(simulation.wireCurrents[selectedWireId] ?? 0)}`
            : 'Drag Part: Move • Drag Board: Orbit • Shift/Right: Pan • Wheel/Pinch: Zoom'}
        </span>
        {dragging3DStatus === 'blocked' && (
          <span className="rounded-sharp bg-bench-danger/20 px-1.5 py-0.5 font-semibold text-bench-danger">
            OVERLAP REJECTED
          </span>
        )}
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

export default Breadboard3D;
