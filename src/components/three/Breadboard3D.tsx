import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { COMPONENT_LIBRARY } from '../../data/components';
import {
  BREADBOARD_COLS,
  getComponentPinHoles,
  makeMainHoleId,
  parseMainHoleId,
  parseRailHoleId,
} from '../../engine/breadboard';
import { getResistorColorBands } from '../../engine/colorCode';
import { HoleId } from '../../engine/types';
import { useLabStore } from '../../store/labStore';

const PITCH = 0.254; // 2.54 mm scaled to Three.js world units

function holeToWorld3D(holeId: HoleId): THREE.Vector3 {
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
    // -0.35 - (4 - row) * PITCH = wz -> row = 4 + (wz + 0.35) / PITCH
    row = Math.max(0, Math.min(4, Math.round(4 + (wz + 0.35) / PITCH)));
  } else {
    // 0.35 + (row - 5) * PITCH = wz -> row = 5 + (wz - 0.35) / PITCH
    row = Math.max(5, Math.min(9, Math.round(5 + (wz - 0.35) / PITCH)));
  }
  return { col, row };
}

function disposeGroupResources(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

/**
 * Interactive 3D Breadboard View powered by Three.js.
 * Shares the exact same Zustand circuit data and live simulation state as the 2D view.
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
  } = useLabStore();
  const [orbit, setOrbit] = useState({ theta: 0.25, phi: 0.85, radius: 13.5 });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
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
    boardMat?: THREE.MeshStandardMaterial;
    trenchMat?: THREE.MeshStandardMaterial;
    holeMat?: THREE.MeshBasicMaterial;
    staticGroup?: THREE.Group;
  }>({});

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x0c0f14 : 0xf1f1ed);

    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.74));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(8, 16, 10);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0x99f6e4, 0.25);
    fillLight.position.set(-10, 8, -8);
    scene.add(fillLight);

    const staticGroup = new THREE.Group();
    scene.add(staticGroup);

    // Breadboard Chassis
    const boardW = (BREADBOARD_COLS + 4) * PITCH;
    const boardD = 5.4;
    const boardMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1b2230 : 0xf3f0e7,
      roughness: 0.65,
      metalness: 0.05,
    });
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(boardW, 0.5, boardD), boardMat);
    staticGroup.add(boardMesh);

    // Central IC isolation trench
    const trenchMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0e1219 : 0xded9cb,
      roughness: 0.8,
    });
    const trench = new THREE.Mesh(new THREE.BoxGeometry(boardW - 0.6, 0.06, 0.36), trenchMat);
    trench.position.y = 0.24;
    staticGroup.add(trench);

    // Power rail stripes (+ red, - blue)
    const addStripe = (z: number, color: number) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(boardW - 1.0, 0.02, 0.06),
        new THREE.MeshBasicMaterial({ color })
      );
      m.position.set(0, 0.255, z);
      staticGroup.add(m);
    };
    addStripe(-2.35, 0xef4444);
    addStripe(-1.68, 0x3b82f6);
    addStripe(1.68, 0xef4444);
    addStripe(2.35, 0x3b82f6);

    // Instanced breadboard holes (63 x 10 = 630 main holes)
    const holeGeo = new THREE.BoxGeometry(0.09, 0.03, 0.09);
    const holeMat = new THREE.MeshBasicMaterial({ color: isDark ? 0x090c11 : 0x3a3832 });
    const holesMesh = new THREE.InstancedMesh(holeGeo, holeMat, BREADBOARD_COLS * 10);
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
    holesMesh.instanceMatrix.needsUpdate = true;
    staticGroup.add(holesMesh);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    sceneObjectsRef.current = {
      renderer,
      scene,
      camera,
      dynamicGroup,
      boardMat,
      trenchMat,
      holeMat,
      staticGroup,
    };

    const handleResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', handleResize);

    // Click raycast to select components in 3D
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const onClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(dynamicGroup.children, true);
      for (const h of hits) {
        let obj: THREE.Object3D | null = h.object;
        while (obj) {
          if (obj.userData?.componentId) {
            selectComponent(obj.userData.componentId);
            return;
          }
          obj = obj.parent;
        }
      }
    };
    renderer.domElement.addEventListener('click', onClick);

    // Escape cancels 3D component drag
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && compDragRef.current) {
        ev.preventDefault();
        cancelComponentDrag();
        compDragRef.current = null;
        setDragging3DStatus('idle');
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      renderer.domElement.removeEventListener('click', onClick);
      disposeGroupResources(dynamicGroup);
      disposeGroupResources(staticGroup);
      renderer.dispose();
    };
    // Intentionally initialize WebGL once on mount; theme updates are handled in place below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectComponent, cancelComponentDrag]);

  // Update theme colors in place without destroying WebGL context
  useEffect(() => {
    const { scene, renderer, camera, boardMat, trenchMat, holeMat } = sceneObjectsRef.current;
    if (!scene || !renderer || !camera) return;
    scene.background = new THREE.Color(isDark ? 0x0c0f14 : 0xf1f1ed);
    if (boardMat) boardMat.color.setHex(isDark ? 0x1b2230 : 0xf3f0e7);
    if (trenchMat) trenchMat.color.setHex(isDark ? 0x0e1219 : 0xded9cb);
    if (holeMat) holeMat.color.setHex(isDark ? 0x090c11 : 0x3a3832);
    renderer.render(scene, camera);
  }, [isDark]);

  // Rebuild 3D components, wires & probes whenever circuit or simulation changes
  useEffect(() => {
    const { dynamicGroup, renderer, scene, camera } = sceneObjectsRef.current;
    if (!dynamicGroup || !renderer || !scene || !camera) return;

    disposeGroupResources(dynamicGroup);
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }

    const createLeadMat = () =>
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 });

    for (const comp of components) {
      const def = COMPONENT_LIBRARY[comp.type];
      if (!def) continue;
      const pins = getComponentPinHoles(comp, def);
      const pts = Object.values(pins).map(holeToWorld3D);
      const center = new THREE.Vector3();
      pts.forEach((p) => center.add(p));
      center.divideScalar(Math.max(1, pts.length));

      const group = new THREE.Group();
      group.userData = { componentId: comp.id };
      const isSel = selectedComponentId === comp.id;

      // Vertical metallic leads into holes
      for (const p of pts) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), createLeadMat());
        leg.position.set(p.x, 0.42, p.z);
        group.add(leg);
      }

      if (def.isDip) {
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(1.05, 0.34, 0.92),
          new THREE.MeshStandardMaterial({
            color: comp.type === 'myrio' ? 0x0f766e : 0x18181b,
            roughness: 0.45,
            emissive: isSel ? 0x0d9488 : 0x000000,
            emissiveIntensity: 0.4,
          })
        );
        body.position.set(center.x, 0.48, center.z);
        group.add(body);
      } else if (comp.type === 'resistor' || comp.type === 'variable_resistor' || comp.type === 'inductor') {
        const p0 = pts[0];
        const p1 = pts[1] ?? pts[0];
        const dir = new THREE.Vector3().subVectors(p1, p0);
        const angle = Math.atan2(dir.x, dir.z);
        const bodyGroup = new THREE.Group();
        bodyGroup.position.set(center.x, 0.58, center.z);
        bodyGroup.rotation.y = angle;
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.65, 14),
          new THREE.MeshStandardMaterial({
            color:
              comp.type === 'inductor'
                ? 0x0f766e
                : comp.type === 'variable_resistor'
                  ? 0x2563eb
                  : 0xd6b98c,
            roughness: 0.5,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.35,
          })
        );
        cyl.rotation.x = Math.PI / 2;
        bodyGroup.add(cyl);

        if (comp.type === 'resistor') {
          const bands = getResistorColorBands(comp.props.resistance ?? 1000);
          [-0.2, -0.08, 0.04, 0.2].forEach((zOff, i) => {
            const b = new THREE.Mesh(
              new THREE.CylinderGeometry(0.115, 0.115, 0.06, 14),
              new THREE.MeshStandardMaterial({ color: bands[i] })
            );
            b.rotation.x = Math.PI / 2;
            b.position.z = zOff;
            bodyGroup.add(b);
          });
        }
        group.add(bodyGroup);
      } else if (comp.type === 'capacitor_electrolytic') {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 0.85, 20),
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.35,
            metalness: 0.25,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.3,
          })
        );
        cyl.position.set(center.x, 0.72, center.z);
        group.add(cyl);
      } else if (comp.type === 'capacitor_ceramic') {
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.09, 16),
          new THREE.MeshStandardMaterial({
            color: 0xd97706,
            roughness: 0.45,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.3,
          })
        );
        disc.rotation.x = Math.PI / 2;
        disc.position.set(center.x, 0.66, center.z);
        group.add(disc);
      } else if (comp.type === 'led') {
        const bright = simulation.components[comp.id]?.ledBrightness ?? 0;
        const cMap: Record<string, number> = {
          red: 0xef4444,
          green: 0x22c55e,
          yellow: 0xeab308,
          blue: 0x3b82f6,
          white: 0xf8fafc,
        };
        const col = cMap[comp.props.ledColor ?? 'red'] ?? 0xef4444;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.19, 16, 16),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.15 + bright * 1.4,
            roughness: 0.2,
          })
        );
        dome.position.set(center.x, 0.72, center.z);
        group.add(dome);
      } else if (comp.type === 'diode_si' || comp.type === 'diode_zener' || comp.type === 'photodiode') {
        const p0 = pts[0];
        const p1 = pts[1] ?? pts[0];
        const dir = new THREE.Vector3().subVectors(p1, p0);
        const angle = Math.atan2(dir.x, dir.z);
        const dGroup = new THREE.Group();
        dGroup.position.set(center.x, 0.58, center.z);
        dGroup.rotation.y = angle;
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.58, 12),
          new THREE.MeshStandardMaterial({
            color: comp.type === 'diode_zener' ? 0xb45309 : 0x18181b,
            roughness: 0.4,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.35,
          })
        );
        body.rotation.x = Math.PI / 2;
        dGroup.add(body);
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(0.116, 0.116, 0.09, 12),
          new THREE.MeshStandardMaterial({ color: comp.type === 'diode_zener' ? 0x18181b : 0xe2e8f0 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.z = 0.19;
        dGroup.add(ring);
        group.add(dGroup);
      } else if (
        comp.type === 'bjt_npn' ||
        comp.type === 'bjt_pnp' ||
        comp.type === 'jfet_n' ||
        comp.type === 'mosfet_n' ||
        comp.type === 'lm35'
      ) {
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.44, 12, 1, false, 0, Math.PI),
          new THREE.MeshStandardMaterial({
            color: 0x18181b,
            roughness: 0.45,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.4,
          })
        );
        body.position.set(center.x, 0.65, center.z);
        group.add(body);
      } else if (comp.type === 'ground') {
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.25, 10),
          new THREE.MeshStandardMaterial({ color: 0x14b8a6 })
        );
        pin.position.set(center.x, 0.5, center.z);
        group.add(pin);
      } else {
        const col =
          comp.type === 'ac_transformer'
            ? 0x0f766e
            : comp.type === 'func_gen_tap'
              ? 0xb45309
              : comp.type === 'hc05'
                ? 0x1e40af
                : comp.type === 'ldr'
                  ? 0x9a3412
                  : 0x27272a;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.42, 0.36),
          new THREE.MeshStandardMaterial({
            color: col,
            roughness: 0.45,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.4,
          })
        );
        box.position.set(center.x, 0.6, center.z);
        group.add(box);
      }

      dynamicGroup.add(group);
    }

    // Build arched 3D jumper wires
    for (const w of wires) {
      const p1 = holeToWorld3D(w.from);
      const p2 = holeToWorld3D(w.to);
      const dist = p1.distanceTo(p2);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y = 0.55 + Math.min(1.4, dist * 0.22);
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 18, 0.038, 8, false),
        new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.45 })
      );
      dynamicGroup.add(tube);
    }

    // 3D Probe pins
    const add3DProbe = (hole: HoleId | null, color: number) => {
      if (!hole) return;
      const p = holeToWorld3D(hole);
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.55, 10),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 })
      );
      tip.rotation.x = Math.PI;
      tip.position.set(p.x, 0.56, p.z);
      dynamicGroup.add(tip);
    };
    add3DProbe(dmm.redProbe, 0xef4444);
    add3DProbe(dmm.blackProbe, 0x334155);
    if (scope.enabled) {
      add3DProbe(scope.ch1Probe, 0x14b8a6);
      add3DProbe(scope.ch2Probe, 0xf59e0b);
    }

    renderer.render(scene, camera);
  }, [components, wires, simulation, selectedComponentId, dmm, scope]);

  // Update camera on orbit change
  useEffect(() => {
    const { renderer, scene, camera } = sceneObjectsRef.current;
    if (!renderer || !scene || !camera) return;
    camera.position.set(
      orbit.radius * Math.sin(orbit.theta) * Math.sin(orbit.phi),
      orbit.radius * Math.cos(orbit.phi),
      orbit.radius * Math.cos(orbit.theta) * Math.sin(orbit.phi)
    );
    camera.lookAt(0, 0.2, 0);
    renderer.render(scene, camera);
  }, [orbit, components, wires]);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-bench-bg select-none touch-none"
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
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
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
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        setOrbit((o) => ({
          ...o,
          theta: o.theta - dx * 0.008,
          phi: Math.max(0.2, Math.min(1.45, o.phi - dy * 0.008)),
        }));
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
        setOrbit((o) => ({
          ...o,
          radius: Math.max(5.5, Math.min(24, o.radius + e.deltaY * 0.01)),
        }));
      }}
    >
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-sharp border border-bench-border bg-bench-surface/90 px-3 py-1.5 font-mono text-[11px] text-bench-muted">
        <span>3D Synchronized View • Drag Component: Move • Drag Empty/Shift: Orbit • Wheel: Zoom</span>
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
