import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { COMPONENT_LIBRARY } from '../../data/components';
import { BREADBOARD_COLS, getComponentPinHoles, parseMainHoleId, parseRailHoleId } from '../../engine/breadboard';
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

/**
 * Interactive 3D Breadboard View powered by Three.js.
 * Shares the exact same Zustand circuit data and live simulation state as the 2D view.
 */
const Breadboard3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { components, wires, simulation, selectedComponentId, selectComponent, theme } = useLabStore();
  const [orbit, setOrbit] = useState({ theta: 0.25, phi: 0.85, radius: 13.5 });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const sceneObjectsRef = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    dynamicGroup?: THREE.Group;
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
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(8, 16, 10);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0x99f6e4, 0.25);
    fillLight.position.set(-10, 8, -8);
    scene.add(fillLight);

    // Breadboard Chassis
    const boardW = (BREADBOARD_COLS + 4) * PITCH;
    const boardD = 5.4;
    const boardGeo = new THREE.BoxGeometry(boardW, 0.5, boardD);
    const boardMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1b2230 : 0xf3f0e7,
      roughness: 0.65,
      metalness: 0.05,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.position.y = 0;
    scene.add(boardMesh);

    // Central IC isolation trench
    const trench = new THREE.Mesh(
      new THREE.BoxGeometry(boardW - 0.6, 0.06, 0.36),
      new THREE.MeshStandardMaterial({ color: isDark ? 0x0e1219 : 0xded9cb, roughness: 0.8 })
    );
    trench.position.y = 0.24;
    scene.add(trench);

    // Power rail stripes (+ red, - blue)
    const addStripe = (z: number, color: number) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(boardW - 1.0, 0.02, 0.06),
        new THREE.MeshBasicMaterial({ color })
      );
      m.position.set(0, 0.255, z);
      scene.add(m);
    };
    addStripe(-2.35, 0xef4444);
    addStripe(-1.68, 0x3b82f6);
    addStripe(1.68, 0xef4444);
    addStripe(2.35, 0x3b82f6);

    // Instanced breadboard holes (63 x 10 = 630 main holes) for 60fps performance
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
    scene.add(holesMesh);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    sceneObjectsRef.current = { renderer, scene, camera, dynamicGroup };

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

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.dispose();
    };
  }, [isDark, selectComponent]);

  // Rebuild 3D components & wires whenever circuit or simulation changes
  useEffect(() => {
    const { dynamicGroup, renderer, scene, camera } = sceneObjectsRef.current;
    if (!dynamicGroup || !renderer || !scene || !camera) return;

    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }

    const leadMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 });

    // Build 3D components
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
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), leadMat);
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
            emissiveIntensity: 0.35,
          })
        );
        body.position.set(center.x, 0.48, center.z);
        group.add(body);
      } else if (comp.type === 'resistor' || comp.type === 'variable_resistor') {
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
            color: comp.type === 'variable_resistor' ? 0x2563eb : 0xd6b98c,
            roughness: 0.5,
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
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.25 })
        );
        cyl.position.set(center.x, 0.72, center.z);
        group.add(cyl);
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
      } else if (comp.type === 'diode_si' || comp.type === 'diode_zener') {
        const p0 = pts[0];
        const p1 = pts[1] ?? pts[0];
        const dir = new THREE.Vector3().subVectors(p1, p0);
        const angle = Math.atan2(dir.x, dir.z);
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.58, 12),
          new THREE.MeshStandardMaterial({
            color: comp.type === 'diode_zener' ? 0xb45309 : 0x18181b,
            roughness: 0.4,
          })
        );
        body.position.set(center.x, 0.58, center.z);
        body.rotation.set(Math.PI / 2, 0, -angle);
        group.add(body);
      } else {
        // BJT, JFET, Capacitor Ceramic, Source, Sensor, etc.
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.48, 0.34),
          new THREE.MeshStandardMaterial({
            color: comp.type === 'capacitor_ceramic' ? 0xd97706 : 0x27272a,
            roughness: 0.45,
            emissive: isSel ? 0x14b8a6 : 0x000000,
            emissiveIntensity: 0.4,
          })
        );
        box.position.set(center.x, 0.62, center.z);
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

    renderer.render(scene, camera);
  }, [components, wires, simulation, selectedComponentId]);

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
      className="relative h-full w-full overflow-hidden bg-bench-bg select-none"
      onPointerDown={(e) => {
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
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
      onPointerUp={() => {
        dragRef.current.active = false;
      }}
      onPointerLeave={() => {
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
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-sharp border border-bench-border bg-bench-surface/90 px-3 py-1.5 font-mono text-[11px] text-bench-muted">
        3D Synchronized View • Drag to Orbit • Wheel to Zoom • Click Component to Inspect
      </div>
    </div>
  );
};

export default Breadboard3D;
