import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EXPERIMENTS } from '../../data/experiments';
import {
  BREADBOARD_COLS,
  makeMainHoleId,
  parseMainHoleId,
  parseRailHoleId,
  RAIL_COLS,
} from '../../engine/breadboard';
import { buildConnectionGuide } from '../../engine/connectionGuide';
import { HoleId, Quality3D } from '../../engine/types';
import { useLabStore } from '../../store/labStore';
import { buildComponent3D, ModelAssetCache } from './componentModels3D';

const PITCH = 0.254; // 2.54 mm scaled to Three.js world units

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

interface CameraState {
  theta: number;
  phi: number;
  radius: number;
  targetX: number;
  targetZ: number;
}

const DEFAULT_CAM: CameraState = { theta: 0.22, phi: 0.82, radius: 13.5, targetX: 0, targetZ: 0 };

const CAMERA_PRESETS: Record<'reset' | 'top' | 'front' | 'side', CameraState> = {
  reset: DEFAULT_CAM,
  top: { theta: 0.001, phi: 0.08, radius: 14.5, targetX: 0, targetZ: 0 },
  front: { theta: 0.001, phi: 1.28, radius: 12.5, targetX: 0, targetZ: 0 },
  side: { theta: Math.PI / 2, phi: 1.05, radius: 14.0, targetX: 0, targetZ: 0 },
};

/**
 * Interactive 3D Breadboard View powered by Three.js.
 * Supports 32-component procedural/cached 3D models, Low/Standard/High quality tiers,
 * damped orbit/pan/zoom + camera presets, Exploded View, GND markings, Replicate target rings,
 * and overlap-checked 3D component dragging synchronized with 2D/Schematic views.
 */
const Breadboard3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
    components,
    wires,
    simulation,
    selectedComponentId,
    dmm,
    scope,
    selectComponent,
    beginComponentDrag,
    moveComponent,
    commitComponentDrag,
    cancelComponentDrag,
    pushToast,
    theme,
    quality3D,
    setQuality3D,
    exploded3D,
    setExploded3D,
    workMode,
    activeExperimentId,
    activeAltPreset,
    replicateStepIndex,
  } = useLabStore();

  const [cam, setCam] = useState<CameraState>(DEFAULT_CAM);
  const camTargetRef = useRef<CameraState>(DEFAULT_CAM);
  const camCurrentRef = useRef<CameraState>({ ...DEFAULT_CAM });
  const dragRef = useRef<{ active: boolean; mode: 'orbit' | 'pan'; x: number; y: number }>({
    active: false,
    mode: 'orbit',
    x: 0,
    y: 0,
  });
  const compDragRef = useRef<{
    compId: string;
    grabOffX: number;
    grabOffZ: number;
    blocked: boolean;
  } | null>(null);
  const [dragging3DStatus, setDragging3DStatus] = useState<'idle' | 'ok' | 'blocked'>('idle');
  const raycasterRef = useRef(new THREE.Raycaster());
  const boardPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.26));

  const sceneObjectsRef = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    dynamicGroup?: THREE.Group;
    cache?: ModelAssetCache;
    ringMeshes?: THREE.Mesh[];
  }>({});

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const replicateTargetHoles = useMemo<HoleId[]>(() => {
    if (workMode !== 'replicate') return [];
    const exp = EXPERIMENTS.find((e) => e.id === activeExperimentId);
    if (!exp) return [];
    const guide = buildConnectionGuide(exp, activeAltPreset);
    return guide[replicateStepIndex]?.targetHoles ?? [];
  }, [workMode, activeExperimentId, activeAltPreset, replicateStepIndex]);

  useEffect(() => {
    camTargetRef.current = cam;
  }, [cam]);

  // Initialize Three.js scene whenever theme or quality tier changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const cache = new ModelAssetCache(quality3D);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x0c0f14 : 0xf1f1ed);

    const camera = new THREE.PerspectiveCamera(
      40,
      el.clientWidth / Math.max(1, el.clientHeight),
      0.1,
      100
    );
    const renderer = new THREE.WebGLRenderer({
      antialias: quality3D !== 'low',
      powerPreference: quality3D === 'high' ? 'high-performance' : 'low-power',
    });
    const maxDpr = quality3D === 'low' ? 1 : quality3D === 'standard' ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = quality3D !== 'low';
    if (quality3D !== 'low') {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(
      isDark ? 0xe2e8f0 : 0xffffff,
      isDark ? 0x1e293b : 0xd6d3d1,
      quality3D === 'low' ? 0.9 : 0.72
    );
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, quality3D === 'high' ? 1.05 : 0.85);
    dirLight.position.set(8, 16, 10);
    if (quality3D !== 'low') {
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.set(quality3D === 'high' ? 2048 : 1024, quality3D === 'high' ? 2048 : 1024);
      dirLight.shadow.camera.left = -10;
      dirLight.shadow.camera.right = 10;
      dirLight.shadow.camera.top = 5;
      dirLight.shadow.camera.bottom = -5;
      dirLight.shadow.bias = -0.0005;
    }
    scene.add(dirLight);

    if (quality3D === 'high') {
      const rim = new THREE.DirectionalLight(0x99f6e4, 0.35);
      rim.position.set(-10, 7, -9);
      scene.add(rim);
    }

    const boardW = (BREADBOARD_COLS + 4) * PITCH;
    const boardD = 5.4;
    const boardMesh = new THREE.Mesh(
      cache.getGeo('board-chassis', () => new THREE.BoxGeometry(boardW, 0.5, boardD)),
      cache.getMat('board-chassis-mat', {
        color: isDark ? 0x1b2230 : 0xf3f0e7,
        roughness: quality3D === 'high' ? 0.28 : 0.65,
        metalness: quality3D === 'high' ? 0.12 : 0.04,
        useNormalMap: quality3D === 'high',
      })
    );
    boardMesh.receiveShadow = quality3D !== 'low';
    scene.add(boardMesh);

    const trench = new THREE.Mesh(
      cache.getGeo('trench', () => new THREE.BoxGeometry(boardW - 0.6, 0.06, 0.36)),
      cache.getMat('trench-mat', { color: isDark ? 0x0e1219 : 0xded9cb, roughness: 0.8 })
    );
    trench.position.y = 0.24;
    trench.receiveShadow = quality3D !== 'low';
    scene.add(trench);

    // Power rail stripes: +V Red, GND Black
    const addStripe = (z: number, color: number) => {
      const m = new THREE.Mesh(
        cache.getGeo(`stripe-${z}`, () => new THREE.BoxGeometry(boardW - 1.0, 0.02, 0.06)),
        cache.getMat(`stripe-mat-${color}`, { color, roughness: 0.5 })
      );
      m.position.set(0, 0.255, z);
      scene.add(m);
    };
    addStripe(-2.35, 0xef4444);
    addStripe(-1.68, 0x090d16);
    addStripe(1.68, 0xef4444);
    addStripe(2.35, 0x090d16);

    const topGndLbl = cache.getLabelSprite('GND', '#090d16', '#f8fafc', 0.45, 0.18);
    topGndLbl.position.set(-boardW / 2 + 0.5, 0.35, -1.85);
    scene.add(topGndLbl);
    const botGndLbl = cache.getLabelSprite('GND', '#090d16', '#f8fafc', 0.45, 0.18);
    botGndLbl.position.set(-boardW / 2 + 0.5, 0.35, 2.15);
    scene.add(botGndLbl);

    // Instanced breadboard holes (630 main + 200 rail = 830 holes)
    const totalHoles = BREADBOARD_COLS * 10 + RAIL_COLS.length * 4;
    const holesMesh = new THREE.InstancedMesh(
      cache.getGeo('hole-geo', () => new THREE.BoxGeometry(0.09, 0.03, 0.09)),
      cache.getMat('hole-mat', { color: isDark ? 0x090c11 : 0x3a3832, roughness: 0.9 }),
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

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    sceneObjectsRef.current = { renderer, scene, camera, dynamicGroup, cache, ringMeshes: [] };

    const handleResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && compDragRef.current) {
        ev.preventDefault();
        cancelComponentDrag();
        compDragRef.current = null;
        setDragging3DStatus('idle');
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    const animate = (timeMs: number) => {
      rafId = requestAnimationFrame(animate);
      const cur = camCurrentRef.current;
      const tgt = camTargetRef.current;
      const lerp = 0.16;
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
        const s = 1 + 0.22 * Math.sin(timeMs * 0.006);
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
      cache.dispose();
      renderer.dispose();
    };
  }, [isDark, quality3D, cancelComponentDrag]);

  // Rebuild dynamic 3D components, wires, probes & Replicate target hole rings on circuit/state change
  useEffect(() => {
    const { dynamicGroup, cache } = sceneObjectsRef.current;
    if (!dynamicGroup || !cache) return;

    dynamicGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData?.disposableGeo) {
        obj.geometry.dispose();
      }
    });
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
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
      dynamicGroup.add(group);
    }

    const tubularSegs = quality3D === 'low' ? 10 : quality3D === 'standard' ? 18 : 26;
    const radialSegs = quality3D === 'low' ? 6 : 8;
    for (const w of wires) {
      const p1 = holeToWorld3D(w.from);
      const p2 = holeToWorld3D(w.to);
      const dist = p1.distanceTo(p2);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y = 0.55 + Math.min(1.4, dist * 0.22) + (exploded3D ? 0.35 : 0);
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.038, radialSegs, false);
      const tubeMat = cache.getMat(`wire-${w.color}`, {
        color: w.color,
        roughness: 0.42,
        metalness: 0.05,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.userData.disposableGeo = true;
      if (quality3D !== 'low') {
        tube.castShadow = true;
      }
      dynamicGroup.add(tube);
    }

    // 3D Probe pins synchronized with DMM & Oscilloscope
    const add3DProbe = (hole: HoleId | null, color: number) => {
      if (!hole) return;
      const p = holeToWorld3D(hole);
      const tip = new THREE.Mesh(
        cache.getGeo('probe-cone', () => new THREE.ConeGeometry(0.07, 0.55, 10)),
        cache.getMat(`probe-${color}`, { color, emissive: color, emissiveIntensity: 0.25 })
      );
      tip.rotation.x = Math.PI;
      tip.position.set(p.x, 0.56 + (exploded3D ? 0.3 : 0), p.z);
      dynamicGroup.add(tip);
    };
    add3DProbe(dmm.redProbe, 0xef4444);
    add3DProbe(dmm.blackProbe, 0x334155);
    if (scope.enabled) {
      add3DProbe(scope.ch1Probe, 0x14b8a6);
      add3DProbe(scope.ch2Probe, 0xf59e0b);
    }

    const ringMeshes: THREE.Mesh[] = [];
    if (replicateTargetHoles.length > 0) {
      const ringGeo = cache.getGeo('rep-ring', () => new THREE.RingGeometry(0.08, 0.14, 20));
      const ringMat = cache.getMat('rep-ring-mat', {
        color: 0x14b8a6,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.9,
      });
      for (const h of replicateTargetHoles) {
        const p = holeToWorld3D(h);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p.x, 0.275, p.z);
        dynamicGroup.add(ring);
        ringMeshes.push(ring);
      }
    }
    sceneObjectsRef.current.ringMeshes = ringMeshes;
  }, [components, wires, simulation, selectedComponentId, dmm, scope, exploded3D, quality3D, replicateTargetHoles]);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-bench-bg select-none touch-none"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const { renderer, camera, dynamicGroup } = sceneObjectsRef.current;
        if (e.button === 0 && !e.shiftKey && renderer && camera && dynamicGroup) {
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          raycasterRef.current.setFromCamera(ndc, camera);
          const hits = raycasterRef.current.intersectObjects(dynamicGroup.children, true);
          let hitCompId: string | null = null;
          for (const h of hits) {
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
          if (hitCompId) {
            const comp = useLabStore.getState().components.find((c) => c.id === hitCompId);
            const planeHit = new THREE.Vector3();
            if (comp && raycasterRef.current.ray.intersectPlane(boardPlaneRef.current, planeHit)) {
              const anchorW = holeToWorld3D(makeMainHoleId(comp.col, comp.row));
              selectComponent(comp.id);
              beginComponentDrag(comp.id);
              compDragRef.current = {
                compId: comp.id,
                grabOffX: planeHit.x - anchorW.x,
                grabOffZ: planeHit.z - anchorW.z,
                blocked: false,
              };
              setDragging3DStatus('ok');
              return;
            }
          }
        }
        const mode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
        dragRef.current = { active: true, mode, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (compDragRef.current) {
          const { renderer, camera } = sceneObjectsRef.current;
          if (!renderer || !camera) return;
          const rect = renderer.domElement.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          raycasterRef.current.setFromCamera(ndc, camera);
          const planeHit = new THREE.Vector3();
          if (raycasterRef.current.ray.intersectPlane(boardPlaneRef.current, planeHit)) {
            const target = worldXZToNearestMainHole(
              planeHit.x - compDragRef.current.grabOffX,
              planeHit.z - compDragRef.current.grabOffZ
            );
            const ok = moveComponent(compDragRef.current.compId, target.col, target.row, true);
            compDragRef.current.blocked = !ok;
            setDragging3DStatus(ok ? 'ok' : 'blocked');
          }
          return;
        }
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current.x = e.clientX;
        dragRef.current.y = e.clientY;
        if (dragRef.current.mode === 'pan') {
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
      }}
      onPointerUp={(e) => {
        if (compDragRef.current) {
          if (compDragRef.current.blocked) {
            pushToast('warning', '3D drop rejected on overlap — kept last valid hole.');
          }
          commitComponentDrag();
          compDragRef.current = null;
          setDragging3DStatus('idle');
        }
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
      }}
      onPointerCancel={() => {
        if (compDragRef.current) {
          cancelComponentDrag();
          compDragRef.current = null;
          setDragging3DStatus('idle');
        }
        dragRef.current.active = false;
      }}
      onWheel={(e) => {
        setCam((c) => ({
          ...c,
          radius: Math.max(4.5, Math.min(24, c.radius + e.deltaY * 0.01)),
        }));
      }}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-right 3D Camera Presets, Exploded View & Quality Selector */}
      <div
        className="absolute right-3 top-3 flex flex-wrap items-center gap-1.5 rounded-sharp border border-bench-border bg-bench-surface/95 p-1.5 text-[11px] shadow-md"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center rounded-sharp border border-bench-border bg-bench-panel p-0.5">
          {(['top', 'front', 'side', 'reset'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCam({ ...CAMERA_PRESETS[preset] })}
              className="rounded-sharp px-2 py-0.5 font-mono text-[10px] capitalize text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
              title={`Switch camera to ${preset} view`}
            >
              {preset}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setExploded3D(!exploded3D)}
          className={`rounded-sharp border px-2 py-1 font-mono text-[10px] font-semibold transition-colors ${
            exploded3D
              ? 'border-bench-accent bg-bench-accent text-white'
              : 'border-bench-border bg-bench-panel text-bench-muted hover:text-bench-ink'
          }`}
          title="Lift components vertically off the breadboard to inspect pin alignment"
        >
          {exploded3D ? 'Exploded: ON' : 'Exploded View'}
        </button>

        <div className="flex items-center gap-1 rounded-sharp border border-bench-border bg-bench-panel px-1.5 py-0.5">
          <span className="font-mono text-[10px] text-bench-muted">3D:</span>
          {(['low', 'standard', 'high'] as Quality3D[]).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQuality3D(q)}
              className={`rounded-sharp px-1.5 py-0.5 font-mono text-[10px] capitalize ${
                quality3D === q
                  ? 'bg-bench-accent text-white'
                  : 'text-bench-muted hover:text-bench-ink'
              }`}
              title={`3D Quality: ${q}`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom-left Controls Hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-sharp border border-bench-border bg-bench-surface/90 px-3 py-1.5 font-mono text-[11px] text-bench-muted">
        <span>
          3D ({quality3D.toUpperCase()}) • Drag Part: Move • Drag Board: Orbit • Shift/Right: Pan • Wheel: Zoom
        </span>
        {dragging3DStatus === 'blocked' && (
          <span className="rounded-sharp bg-bench-danger/20 px-1.5 py-0.5 font-semibold text-bench-danger">
            OVERLAP REJECTED
          </span>
        )}
      </div>
    </div>
  );
};

export default Breadboard3D;
