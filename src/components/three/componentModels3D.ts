import * as THREE from 'three';
import { COMPONENT_LIBRARY } from '../../data/components';
import { getComponentPinHoles } from '../../engine/breadboard';
import { getCapacitor3DigitCode, getResistorColorBands } from '../../engine/colorCode';
import { isDedicatedGndPin } from '../../engine/gnd';
import { ComponentSimResult, HoleId, PlacedComponent, Quality3D, Wire } from '../../engine/types';

/**
 * Shared cached geometry, material, and canvas-texture manager for VoltBench 3D.
 * Guarantees zero GPU memory leaks via `.dispose()` on unmount or quality change.
 */
export class ModelAssetCache {
  private geometries = new Map<string, THREE.BufferGeometry>();
  private materials = new Map<string, THREE.Material>();
  private textures = new Map<string, THREE.Texture>();
  public readonly quality: Quality3D;
  public readonly segs: number;
  public readonly boardNormalMap: THREE.CanvasTexture | null;

  constructor(quality: Quality3D) {
    this.quality = quality;
    this.segs = quality === 'low' ? 8 : quality === 'balanced' ? 16 : quality === 'high' ? 24 : 32;
    this.boardNormalMap = quality === 'high' || quality === 'ultra' ? this.createMicroGrainNormalMap() : null;
  }

  private createMicroGrainNormalMap(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = 120 + ((i * 2654435761) & 15);
        img.data[i] = n;
        img.data[i + 1] = n;
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 6);
    this.textures.set('__boardNormal', tex);
    return tex;
  }

  getGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geometries.get(key);
    if (!g) {
      g = factory();
      this.geometries.set(key, g);
    }
    return g;
  }

  getMat(
    key: string,
    opts: {
      color: number | string;
      roughness?: number;
      metalness?: number;
      emissive?: number | string;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
      useNormalMap?: boolean;
    }
  ): THREE.Material {
    const fullKey = `${this.quality}:${key}`;
    let m = this.materials.get(fullKey);
    if (!m) {
      if (this.quality === 'low') {
        m = new THREE.MeshLambertMaterial({
          color: opts.color,
          emissive: opts.emissive ?? 0x000000,
          emissiveIntensity: opts.emissiveIntensity ?? 0,
          flatShading: true,
          transparent: opts.transparent ?? false,
          opacity: opts.opacity ?? 1,
        });
      } else {
        m = new THREE.MeshStandardMaterial({
          color: opts.color,
          roughness: opts.roughness ?? 0.45,
          metalness: opts.metalness ?? 0.1,
          emissive: opts.emissive ?? 0x000000,
          emissiveIntensity: opts.emissiveIntensity ?? 0,
          transparent: opts.transparent ?? false,
          opacity: opts.opacity ?? 1,
          normalMap: opts.useNormalMap && this.boardNormalMap ? this.boardNormalMap : null,
          normalScale: opts.useNormalMap ? new THREE.Vector2(0.18, 0.18) : undefined,
        });
      }
      this.materials.set(fullKey, m);
    }
    return m;
  }

  getLabelSprite(
    text: string,
    bgColor = '#0f172a',
    textColor = '#f8fafc',
    scaleX = 0.52,
    scaleY = 0.22
  ): THREE.Sprite {
    const key = `lbl:${text}:${bgColor}:${textColor}`;
    let mat = this.materials.get(key) as THREE.SpriteMaterial | undefined;
    if (!mat) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = bgColor;
        ctx.beginPath();
        ctx.roundRect(6, 10, 244, 76, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.font = 'bold 42px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text.slice(0, 12), 128, 50);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      this.textures.set(key, tex);
      mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
      this.materials.set(key, mat);
    }
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scaleX, scaleY, 1);
    return sprite;
  }

  getWorkbenchMatTexture(isDark: boolean): THREE.CanvasTexture {
    const key = `esd-mat:${isDark ? 'dark' : 'light'}`;
    const existing = this.textures.get(key);
    if (existing instanceof THREE.CanvasTexture) return existing;

    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = isDark ? '#141b26' : '#e7e7e0';
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural 1cm minor/major grid
      const step = 32;
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.035)' : 'rgba(17,24,39,0.045)';
      ctx.lineWidth = 1;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 12);
        ctx.lineTo(x, h - 12);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(12, y);
        ctx.lineTo(w - 12, y);
        ctx.stroke();
      }

      // Outer calibration inset hairline
      ctx.strokeStyle = isDark ? 'rgba(20,184,166,0.18)' : 'rgba(15,118,110,0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, w - 28, h - 28);

      // Clean corner tick marks
      ctx.fillStyle = isDark ? 'rgba(148,163,184,0.35)' : 'rgba(71,85,105,0.42)';
      ctx.font = '600 13px monospace';
      ctx.fillText('ESD SAFE WORKBENCH • 2.54mm GRID', 26, h - 24);
      ctx.textAlign = 'right';
      ctx.fillText('VOLTBENCH STUDIO', w - 26, h - 24);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = this.quality === 'ultra' ? 8 : 4;
    this.textures.set(key, tex);
    return tex;
  }

  getBreadboardSilkscreenTexture(
    isDark: boolean,
    boardW: number,
    boardD: number,
    pitch: number,
    cols: number
  ): THREE.CanvasTexture {
    const key = `silkscreen:${isDark ? 'dark' : 'light'}`;
    const existing = this.textures.get(key);
    if (existing instanceof THREE.CanvasTexture) return existing;

    const w = 2048;
    const h = 680;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      const toPxX = (wx: number) => (wx / boardW + 0.5) * w;
      const toPxY = (wz: number) => (wz / boardD + 0.5) * h;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isDark ? 'rgba(203,213,225,0.68)' : 'rgba(51,65,85,0.72)';
      ctx.font = '600 20px monospace';

      // Column numbers (1, 5, 10, ..., 60, 63) above row a & below row j
      for (let c = 1; c <= cols; c++) {
        if (c === 1 || c % 5 === 0 || c === cols) {
          const wx = (c - (cols + 1) / 2) * pitch;
          const px = toPxX(wx);
          ctx.fillText(String(c), px, toPxY(-1.53));
          ctx.fillText(String(c), px, toPxY(1.53));
        }
      }

      // Row letters (a..e, f..j) at left & right edges
      const rowLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
      const leftX = toPxX((-cols / 2 - 0.85) * pitch);
      const rightX = toPxX((cols / 2 + 0.85) * pitch);
      ctx.font = 'bold 21px monospace';
      for (let r = 0; r < 10; r++) {
        const wz = r < 5 ? -0.35 - (4 - r) * pitch : 0.35 + (r - 5) * pitch;
        const py = toPxY(wz);
        ctx.fillText(rowLetters[r], leftX, py);
        ctx.fillText(rowLetters[r], rightX, py);
      }

      // Power rail polarity glyphs (+ / -)
      ctx.font = 'bold 28px monospace';
      const railLabelX = toPxX((-cols / 2 - 0.9) * pitch);
      const railLabelXRight = toPxX((cols / 2 + 0.9) * pitch);
      ctx.fillStyle = '#dc2626';
      ctx.fillText('+', railLabelX, toPxY(-2.15));
      ctx.fillText('+', railLabelXRight, toPxY(-2.15));
      ctx.fillText('+', railLabelX, toPxY(1.85));
      ctx.fillText('+', railLabelXRight, toPxY(1.85));

      ctx.fillStyle = isDark ? '#94a3b8' : '#0f172a';
      ctx.fillText('−', railLabelX, toPxY(-1.85));
      ctx.fillText('−', railLabelXRight, toPxY(-1.85));
      ctx.fillText('−', railLabelX, toPxY(2.15));
      ctx.fillText('−', railLabelXRight, toPxY(2.15));
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = this.quality === 'ultra' ? 8 : 4;
    this.textures.set(key, tex);
    return tex;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

export function detectDefaultQuality3D(): Quality3D {
  if (typeof window === 'undefined') return 'balanced';
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const isSmallScreen = window.innerWidth < 768;
  if (isSmallScreen || cores <= 2 || mem <= 2) return 'low';
  if (cores >= 10 && mem >= 16 && window.devicePixelRatio >= 2) return 'high';
  return 'balanced';
}

function makeTo92Geo(cache: ModelAssetCache): THREE.BufferGeometry {
  return cache.getGeo(`to92-${cache.segs}`, () => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.19, 0, Math.PI, false);
    shape.lineTo(-0.19, -0.07);
    shape.lineTo(0.19, -0.07);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: cache.quality !== 'low',
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: cache.segs,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  });
}

function addShadows(mesh: THREE.Object3D, cast: boolean) {
  if (cast && mesh instanceof THREE.Mesh) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
}

export interface BuildComponent3DParams {
  comp: PlacedComponent;
  allComponents: PlacedComponent[];
  wires: Wire[];
  simComp?: ComponentSimResult;
  isSelected: boolean;
  exploded: boolean;
  cache: ModelAssetCache;
  holeToWorld3D: (holeId: HoleId) => THREE.Vector3;
}

/**
 * Builds a detailed, recognisable, pin-aligned 3D model for any of VoltBench's 32 components.
 */
export function buildComponent3D({
  comp,
  allComponents,
  wires,
  simComp,
  isSelected,
  exploded,
  cache,
  holeToWorld3D,
}: BuildComponent3DParams): THREE.Group {
  const def = COMPONENT_LIBRARY[comp.type];
  const group = new THREE.Group();
  group.userData = { componentId: comp.id };
  if (!def) return group;

  const pinHoles = getComponentPinHoles(comp, def);
  const pinEntries = def.pins.map((pin) => ({
    pin,
    hole: pinHoles[pin.id],
    pos: holeToWorld3D(pinHoles[pin.id]),
    isGnd: isDedicatedGndPin(comp, pin.id, allComponents, wires),
  }));

  const center = new THREE.Vector3();
  pinEntries.forEach((p) => center.add(p.pos));
  center.divideScalar(Math.max(1, pinEntries.length));

  const castShadow = cache.quality !== 'low';
  const liftY = exploded ? 0.95 : 0;

  const leadMat = cache.getMat('metal-lead', {
    color: 0xd1d5db,
    metalness: 0.85,
    roughness: 0.22,
  });
  const selEmissive = isSelected ? 0x14b8a6 : 0x000000;
  const selIntensity = isSelected ? 0.45 : 0;

  // Ambient occlusion contact shadow disc on board in Standard/High
  if (cache.quality !== 'low' && !exploded) {
    const aoMat = cache.getMat('ao-shadow', {
      color: 0x000000,
      transparent: true,
      opacity: 0.16,
      roughness: 1,
    });
    const ao = new THREE.Mesh(
      cache.getGeo('ao-disc', () => new THREE.CircleGeometry(0.32, 16)),
      aoMat
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(center.x, 0.258, center.z);
    group.add(ao);
  }

  // Vertical metallic leads aligned precisely to breadboard holes
  const legHeight = 0.42 + liftY;
  const legGeo = cache.getGeo(`leg-${cache.segs}-${exploded ? 'ex' : 'nm'}`, () =>
    new THREE.CylinderGeometry(0.022, 0.022, legHeight, Math.max(6, cache.segs / 2))
  );
  for (const pe of pinEntries) {
    const leg = new THREE.Mesh(legGeo, leadMat);
    leg.position.set(pe.pos.x, 0.25 + legHeight / 2, pe.pos.z);
    addShadows(leg, castShadow);
    group.add(leg);

    // Black "GND" collar & badge on dedicated ground pins
    if (pe.isGnd) {
      const collar = new THREE.Mesh(
        cache.getGeo('gnd-collar', () => new THREE.CylinderGeometry(0.058, 0.058, 0.06, 12)),
        cache.getMat('gnd-black', { color: 0x090d16, roughness: 0.6 })
      );
      collar.position.set(pe.pos.x, 0.28, pe.pos.z);
      group.add(collar);

      const gndBadge = cache.getLabelSprite('GND', '#090d16', '#f8fafc', 0.34, 0.15);
      gndBadge.position.set(pe.pos.x, 0.48 + liftY * 0.2, pe.pos.z + 0.16);
      group.add(gndBadge);
    }
  }

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = liftY;
  group.add(bodyGroup);

  const p0 = pinEntries[0]?.pos ?? center;
  const pLast = pinEntries[pinEntries.length - 1]?.pos ?? center;
  const spanVec = new THREE.Vector3().subVectors(pLast, p0);
  const spanLen = Math.max(0.25, spanVec.length());
  const axialAngle = Math.atan2(spanVec.x, spanVec.z);

  switch (comp.type) {
    case 'resistor': {
      const holder = new THREE.Group();
      holder.position.set(center.x, 0.62, center.z);
      holder.rotation.y = axialAngle;

      // Horizontal lead wire across resistor span
      const wire = new THREE.Mesh(
        cache.getGeo(`r-wire-${Math.round(spanLen * 10)}`, () =>
          new THREE.CylinderGeometry(0.022, 0.022, spanLen, 8)
        ),
        leadMat
      );
      wire.rotation.x = Math.PI / 2;
      holder.add(wire);

      const bodyMat = cache.getMat(`res-body-${isSelected}`, {
        color: 0xd6b98c,
        roughness: 0.48,
        emissive: selEmissive,
        emissiveIntensity: selIntensity,
      });
      const body = new THREE.Mesh(
        cache.getGeo(`res-cyl-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.105, 0.105, 0.56, cache.segs)
        ),
        bodyMat
      );
      body.rotation.x = Math.PI / 2;
      addShadows(body, castShadow);
      holder.add(body);

      // End caps (characteristic hourglass resistor profile)
      for (const zEnd of [-0.26, 0.26]) {
        const cap = new THREE.Mesh(
          cache.getGeo(`res-cap-${cache.segs}`, () =>
            new THREE.SphereGeometry(0.125, cache.segs, Math.max(6, cache.segs / 2))
          ),
          bodyMat
        );
        cap.position.z = zEnd;
        addShadows(cap, castShadow);
        holder.add(cap);
      }

      // Real 4-band EIA colour rings
      const bands = getResistorColorBands(comp.props.resistance ?? 1000);
      [-0.17, -0.06, 0.05, 0.17].forEach((zOff, i) => {
        const band = new THREE.Mesh(
          cache.getGeo(`res-band-${cache.segs}`, () =>
            new THREE.CylinderGeometry(0.112, 0.112, 0.055, cache.segs)
          ),
          cache.getMat(`band-${bands[i]}`, { color: bands[i], roughness: 0.35 })
        );
        band.rotation.x = Math.PI / 2;
        band.position.z = zOff;
        holder.add(band);
      });
      bodyGroup.add(holder);
      break;
    }

    case 'variable_resistor': {
      const holder = new THREE.Group();
      holder.position.set(center.x, 0.62, center.z);
      holder.rotation.y = axialAngle;
      const box = new THREE.Mesh(
        cache.getGeo('vred-box', () => new THREE.BoxGeometry(0.32, 0.34, 0.72)),
        cache.getMat(`vred-mat-${isSelected}`, {
          color: 0x1d4ed8,
          roughness: 0.4,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      addShadows(box, castShadow);
      holder.add(box);
      const screw = new THREE.Mesh(
        cache.getGeo('vred-screw', () => new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12)),
        cache.getMat('brass', { color: 0xf59e0b, metalness: 0.8, roughness: 0.25 })
      );
      screw.position.y = 0.2;
      holder.add(screw);
      bodyGroup.add(holder);
      break;
    }

    case 'potentiometer': {
      const base = new THREE.Mesh(
        cache.getGeo('pot-base', () => new THREE.BoxGeometry(0.56, 0.34, 0.44)),
        cache.getMat(`pot-mat-${isSelected}`, {
          color: 0x0f766e,
          roughness: 0.4,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      base.position.set(center.x, 0.56, center.z);
      addShadows(base, castShadow);
      bodyGroup.add(base);

      const shaft = new THREE.Mesh(
        cache.getGeo(`pot-shaft-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.14, 0.16, 0.42, cache.segs)
        ),
        cache.getMat('pot-knob', { color: 0x1e293b, roughness: 0.35 })
      );
      shaft.position.set(center.x, 0.92, center.z);
      shaft.rotation.y = ((comp.props.wiper ?? 0.5) - 0.5) * Math.PI * 1.5;
      addShadows(shaft, castShadow);
      bodyGroup.add(shaft);
      break;
    }

    case 'capacitor_ceramic': {
      const disc = new THREE.Mesh(
        cache.getGeo(`cer-disc-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.22, 0.22, 0.09, cache.segs)
        ),
        cache.getMat(`cer-mat-${isSelected}`, {
          color: 0xd97706,
          roughness: 0.35,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(center.x, 0.72, center.z);
      addShadows(disc, castShadow);
      bodyGroup.add(disc);
      const code = getCapacitor3DigitCode(comp.props.capacitance ?? 1e-7);
      const lbl = cache.getLabelSprite(code, '#92400e', '#fef3c7', 0.36, 0.16);
      lbl.position.set(center.x, 1.02, center.z);
      bodyGroup.add(lbl);
      break;
    }

    case 'capacitor_electrolytic': {
      const can = new THREE.Mesh(
        cache.getGeo(`elec-can-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.24, 0.24, 0.82, cache.segs)
        ),
        cache.getMat(`elec-body-${isSelected}`, {
          color: 0x1e293b,
          roughness: 0.32,
          metalness: 0.25,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      can.position.set(center.x, 0.8, center.z);
      addShadows(can, castShadow);
      bodyGroup.add(can);

      // Metallic silver top vent cap
      const top = new THREE.Mesh(
        cache.getGeo(`elec-top-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.22, 0.22, 0.03, cache.segs)
        ),
        leadMat
      );
      top.position.set(center.x, 1.22, center.z);
      bodyGroup.add(top);

      // Polarity stripe on cathode (-) side
      const negPos = pinEntries.find((p) => p.pin.id === 'neg')?.pos ?? pLast;
      const dirToNeg = new THREE.Vector3().subVectors(negPos, center).normalize();
      const stripe = new THREE.Mesh(
        cache.getGeo('elec-stripe', () => new THREE.BoxGeometry(0.08, 0.78, 0.08)),
        cache.getMat('elec-stripe-mat', { color: 0xe2e8f0, roughness: 0.3 })
      );
      stripe.position.set(center.x + dirToNeg.x * 0.22, 0.8, center.z + dirToNeg.z * 0.22);
      bodyGroup.add(stripe);

      const negLbl = cache.getLabelSprite('−', '#e2e8f0', '#0f172a', 0.22, 0.18);
      negLbl.position.set(negPos.x, 1.32, negPos.z);
      bodyGroup.add(negLbl);
      break;
    }

    case 'inductor': {
      const holder = new THREE.Group();
      holder.position.set(center.x, 0.62, center.z);
      holder.rotation.y = axialAngle;
      const core = new THREE.Mesh(
        cache.getGeo(`ind-core-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.09, 0.09, 0.68, cache.segs)
        ),
        cache.getMat('ferrite', { color: 0x27272a, roughness: 0.6 })
      );
      core.rotation.x = Math.PI / 2;
      holder.add(core);
      const copperMat = cache.getMat(`copper-${isSelected}`, {
        color: 0xb45309,
        metalness: 0.82,
        roughness: 0.28,
        emissive: selEmissive,
        emissiveIntensity: selIntensity,
      });
      const turns = cache.quality === 'low' ? 4 : 6;
      for (let i = 0; i < turns; i++) {
        const torus = new THREE.Mesh(
          cache.getGeo(`ind-turn-${cache.segs}`, () =>
            new THREE.TorusGeometry(0.115, 0.032, 8, cache.segs)
          ),
          copperMat
        );
        torus.position.z = -0.24 + (i / Math.max(1, turns - 1)) * 0.48;
        addShadows(torus, castShadow);
        holder.add(torus);
      }
      bodyGroup.add(holder);
      break;
    }

    case 'diode_si':
    case 'diode_zener': {
      const holder = new THREE.Group();
      holder.position.set(center.x, 0.6, center.z);
      holder.rotation.y = axialAngle;

      const wire = new THREE.Mesh(
        cache.getGeo(`d-wire-${Math.round(spanLen * 10)}`, () =>
          new THREE.CylinderGeometry(0.022, 0.022, spanLen, 8)
        ),
        leadMat
      );
      wire.rotation.x = Math.PI / 2;
      holder.add(wire);

      const isZener = comp.type === 'diode_zener';
      const body = new THREE.Mesh(
        cache.getGeo(`diode-cyl-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.105, 0.105, 0.52, cache.segs)
        ),
        cache.getMat(`diode-${comp.type}-${isSelected}`, {
          color: isZener ? 0xd97706 : 0x18181b,
          roughness: isZener ? 0.25 : 0.4,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      body.rotation.x = Math.PI / 2;
      addShadows(body, castShadow);
      holder.add(body);

      // Cathode polarity band near pin 2 (positive z in local frame)
      const band = new THREE.Mesh(
        cache.getGeo(`diode-band-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.11, 0.11, 0.08, cache.segs)
        ),
        cache.getMat(`diode-band-mat-${isZener}`, {
          color: isZener ? 0x0f172a : 0xe2e8f0,
          metalness: isZener ? 0.1 : 0.7,
          roughness: 0.3,
        })
      );
      band.rotation.x = Math.PI / 2;
      band.position.z = 0.16;
      holder.add(band);
      bodyGroup.add(holder);
      break;
    }

    case 'led':
    case 'photodiode': {
      const bright = simComp?.ledBrightness ?? 0;
      const cMap: Record<string, number> = {
        red: 0xef4444,
        green: 0x22c55e,
        yellow: 0xeab308,
        blue: 0x3b82f6,
        white: 0xf8fafc,
      };
      const col =
        comp.type === 'photodiode'
          ? 0x334155
          : cMap[comp.props.ledColor ?? 'red'] ?? 0xef4444;

      const lensMat = cache.getMat(
        `led-${comp.type}-${col}-${Math.round(bright * 10)}-${isSelected}`,
        {
          color: col,
          emissive: isSelected ? 0x14b8a6 : col,
          emissiveIntensity: comp.type === 'photodiode' ? selIntensity : 0.18 + bright * 1.6,
          roughness: 0.15,
          transparent: true,
          opacity: 0.88,
        }
      );
      const flange = new THREE.Mesh(
        cache.getGeo(`led-flange-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.21, 0.21, 0.08, cache.segs)
        ),
        lensMat
      );
      flange.position.set(center.x, 0.62, center.z);
      bodyGroup.add(flange);

      const barrel = new THREE.Mesh(
        cache.getGeo(`led-barrel-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.18, 0.18, 0.32, cache.segs)
        ),
        lensMat
      );
      barrel.position.set(center.x, 0.82, center.z);
      addShadows(barrel, castShadow);
      bodyGroup.add(barrel);

      const dome = new THREE.Mesh(
        cache.getGeo(`led-dome-${cache.segs}`, () =>
          new THREE.SphereGeometry(0.18, cache.segs, Math.max(8, cache.segs / 2))
        ),
        lensMat
      );
      dome.position.set(center.x, 0.98, center.z);
      bodyGroup.add(dome);
      break;
    }

    case 'bjt_npn':
    case 'bjt_pnp':
    case 'jfet_n':
    case 'mosfet_n':
    case 'lm35': {
      const to92 = new THREE.Mesh(
        makeTo92Geo(cache),
        cache.getMat(`to92-mat-${comp.type}-${isSelected}`, {
          color: comp.type === 'jfet_n' ? 0x475569 : 0x18181b,
          roughness: comp.type === 'jfet_n' ? 0.28 : 0.42,
          metalness: comp.type === 'jfet_n' ? 0.65 : 0.08,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      to92.position.set(center.x, 0.58, center.z);
      addShadows(to92, castShadow);
      bodyGroup.add(to92);

      // Pinout label sprite (e.g. C B E, D S G, VCC OUT GND)
      const pinTag =
        comp.type === 'lm35'
          ? 'LM35 +/O/G'
          : comp.type === 'jfet_n'
            ? `${comp.props.partNumber ?? 'BFW10'} D-S-G`
            : comp.type === 'mosfet_n'
              ? '2N7000 D-G-S'
              : `${comp.props.partNumber ?? comp.label} C-B-E`;
      const lbl = cache.getLabelSprite(pinTag, '#0f172a', '#2dd4bf', 0.68, 0.2);
      lbl.position.set(center.x, 1.24, center.z);
      bodyGroup.add(lbl);
      break;
    }

    case 'opamp_741':
    case 'opamp_358':
    case 'ic_555':
    case 'myrio': {
      const isMyRio = comp.type === 'myrio';
      const body = new THREE.Mesh(
        cache.getGeo(isMyRio ? 'myrio-box' : 'dip8-box', () =>
          new THREE.BoxGeometry(isMyRio ? 1.25 : 1.06, isMyRio ? 0.42 : 0.3, isMyRio ? 1.02 : 0.88)
        ),
        cache.getMat(`ic-${comp.type}-${isSelected}`, {
          color: isMyRio ? 0x0f766e : 0x18181b,
          roughness: 0.42,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      body.position.set(center.x, isMyRio ? 0.6 : 0.54, center.z);
      addShadows(body, castShadow);
      bodyGroup.add(body);

      // Semicircular Pin 1 notch on left edge
      const notch = new THREE.Mesh(
        cache.getGeo('dip-notch', () => new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12)),
        cache.getMat('dip-notch-mat', { color: 0x334155, roughness: 0.7 })
      );
      notch.position.set(center.x - (isMyRio ? 0.56 : 0.48), isMyRio ? 0.82 : 0.7, center.z);
      bodyGroup.add(notch);

      // Pin 1 white dot (bottom-left corner)
      const dot = new THREE.Mesh(
        cache.getGeo('dip-dot', () => new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10)),
        cache.getMat('white-mark', { color: 0xf8fafc, roughness: 0.4 })
      );
      dot.position.set(center.x - 0.36, isMyRio ? 0.82 : 0.7, center.z + 0.28);
      bodyGroup.add(dot);

      const chipText =
        comp.type === 'myrio'
          ? 'NI myRIO'
          : comp.type === 'ic_555'
            ? 'NE555'
            : comp.type === 'opamp_358'
              ? 'LM358'
              : 'LM741';
      const lbl = cache.getLabelSprite(chipText, '#090d16', '#f8fafc', 0.62, 0.22);
      lbl.position.set(center.x, isMyRio ? 1.04 : 0.92, center.z);
      bodyGroup.add(lbl);
      break;
    }

    case 'hc05': {
      const pcb = new THREE.Mesh(
        cache.getGeo('hc05-pcb', () => new THREE.BoxGeometry(0.95, 0.08, 0.62)),
        cache.getMat(`hc05-pcb-mat-${isSelected}`, {
          color: 0x1d4ed8,
          roughness: 0.45,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      pcb.position.set(center.x, 0.66, center.z);
      addShadows(pcb, castShadow);
      bodyGroup.add(pcb);

      const shield = new THREE.Mesh(
        cache.getGeo('hc05-shield', () => new THREE.BoxGeometry(0.46, 0.14, 0.42)),
        leadMat
      );
      shield.position.set(center.x - 0.14, 0.76, center.z);
      bodyGroup.add(shield);

      const ant = new THREE.Mesh(
        cache.getGeo('hc05-ant', () => new THREE.BoxGeometry(0.22, 0.04, 0.42)),
        cache.getMat('gold', { color: 0xf59e0b, metalness: 0.85, roughness: 0.2 })
      );
      ant.position.set(center.x + 0.3, 0.72, center.z);
      bodyGroup.add(ant);

      const lbl = cache.getLabelSprite('HC-05 BT', '#1e3a8a', '#f8fafc', 0.56, 0.2);
      lbl.position.set(center.x, 1.05, center.z);
      bodyGroup.add(lbl);
      break;
    }

    case 'ldr': {
      const disc = new THREE.Mesh(
        cache.getGeo(`ldr-disc-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.24, 0.24, 0.14, cache.segs)
        ),
        cache.getMat(`ldr-body-${isSelected}`, {
          color: 0xd6b98c,
          roughness: 0.4,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      disc.position.set(center.x, 0.68, center.z);
      addShadows(disc, castShadow);
      bodyGroup.add(disc);
      const track = new THREE.Mesh(
        cache.getGeo('ldr-track', () => new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16)),
        cache.getMat('ldr-cds', { color: 0xb91c1c, roughness: 0.3 })
      );
      track.position.set(center.x, 0.76, center.z);
      bodyGroup.add(track);
      break;
    }

    case 'thermistor_ntc': {
      const bead = new THREE.Mesh(
        cache.getGeo(`ntc-bead-${cache.segs}`, () =>
          new THREE.SphereGeometry(0.18, cache.segs, Math.max(8, cache.segs / 2))
        ),
        cache.getMat(`ntc-mat-${isSelected}`, {
          color: 0x0f172a,
          roughness: 0.18,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      bead.position.set(center.x, 0.72, center.z);
      addShadows(bead, castShadow);
      bodyGroup.add(bead);
      break;
    }

    case 'switch_spst':
    case 'switch_spdt': {
      const housing = new THREE.Mesh(
        cache.getGeo('sw-box', () => new THREE.BoxGeometry(0.56, 0.28, 0.34)),
        cache.getMat(`sw-mat-${isSelected}`, {
          color: 0x334155,
          roughness: 0.45,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      housing.position.set(center.x, 0.56, center.z);
      addShadows(housing, castShadow);
      bodyGroup.add(housing);

      const lever = new THREE.Mesh(
        cache.getGeo('sw-lever', () => new THREE.CylinderGeometry(0.035, 0.045, 0.36, 10)),
        leadMat
      );
      lever.position.set(center.x, 0.82, center.z);
      const tilt =
        comp.type === 'switch_spdt'
          ? comp.props.spdtThrow === 'B'
            ? -0.45
            : 0.45
          : comp.props.closed
            ? 0.42
            : -0.42;
      lever.rotation.z = tilt;
      bodyGroup.add(lever);
      break;
    }

    case 'push_button': {
      const base = new THREE.Mesh(
        cache.getGeo('pb-base', () => new THREE.BoxGeometry(0.46, 0.2, 0.46)),
        cache.getMat('pb-base-mat', { color: 0x334155, roughness: 0.5 })
      );
      base.position.set(center.x, 0.52, center.z);
      bodyGroup.add(base);
      const cap = new THREE.Mesh(
        cache.getGeo('pb-cap', () => new THREE.CylinderGeometry(0.14, 0.14, 0.16, 14)),
        cache.getMat(`pb-cap-mat-${comp.props.closed}`, {
          color: comp.props.closed ? 0x10b981 : 0xef4444,
          roughness: 0.35,
        })
      );
      cap.position.set(center.x, comp.props.closed ? 0.64 : 0.7, center.z);
      bodyGroup.add(cap);
      break;
    }

    case 'battery': {
      const cell = new THREE.Mesh(
        cache.getGeo(`bat-cell-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.26, 0.26, 0.72, cache.segs)
        ),
        cache.getMat(`bat-body-${isSelected}`, {
          color: 0x1e293b,
          roughness: 0.38,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      cell.position.set(center.x, 0.76, center.z);
      addShadows(cell, castShadow);
      bodyGroup.add(cell);

      const band = new THREE.Mesh(
        cache.getGeo(`bat-band-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.265, 0.265, 0.22, cache.segs)
        ),
        cache.getMat('bat-copper', { color: 0xd97706, metalness: 0.6, roughness: 0.3 })
      );
      band.position.set(center.x, 1.0, center.z);
      bodyGroup.add(band);

      const cap = new THREE.Mesh(
        cache.getGeo('bat-cap', () => new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12)),
        leadMat
      );
      cap.position.set(center.x, 1.15, center.z);
      bodyGroup.add(cap);
      break;
    }

    case 'dc_supply_tap':
    case 'func_gen_tap': {
      const isFg = comp.type === 'func_gen_tap';
      const block = new THREE.Mesh(
        cache.getGeo('tap-box', () => new THREE.BoxGeometry(0.68, 0.3, 0.38)),
        cache.getMat(`tap-${comp.type}-${isSelected}`, {
          color: isFg ? 0x0f766e : 0x334155,
          roughness: 0.4,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      block.position.set(center.x, 0.56, center.z);
      addShadows(block, castShadow);
      bodyGroup.add(block);

      // Positive / signal post & negative / GND post
      const post1 = new THREE.Mesh(
        cache.getGeo('tap-post', () => new THREE.CylinderGeometry(0.08, 0.08, 0.18, 12)),
        cache.getMat(isFg ? 'fg-post' : 'red-post', { color: isFg ? 0x14b8a6 : 0xef4444 })
      );
      post1.position.set(p0.x, 0.78, p0.z);
      bodyGroup.add(post1);

      const post2 = new THREE.Mesh(
        cache.getGeo('tap-post', () => new THREE.CylinderGeometry(0.08, 0.08, 0.18, 12)),
        cache.getMat('blk-post', { color: 0x090d16 })
      );
      post2.position.set(pLast.x, 0.78, pLast.z);
      bodyGroup.add(post2);

      const lbl = cache.getLabelSprite(
        isFg ? 'FUNC GEN' : `DC ${comp.props.channel ?? 'A'}`,
        '#090d16',
        isFg ? '#2dd4bf' : '#fca5a5',
        0.58,
        0.2
      );
      lbl.position.set(center.x, 1.05, center.z);
      bodyGroup.add(lbl);
      break;
    }

    case 'ac_transformer': {
      const core = new THREE.Mesh(
        cache.getGeo('xfmr-core', () => new THREE.BoxGeometry(1.08, 0.62, 0.56)),
        cache.getMat(`xfmr-steel-${isSelected}`, {
          color: 0x475569,
          metalness: 0.65,
          roughness: 0.38,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      core.position.set(center.x, 0.72, center.z);
      addShadows(core, castShadow);
      bodyGroup.add(core);

      const coil = new THREE.Mesh(
        cache.getGeo('xfmr-coil', () => new THREE.BoxGeometry(0.56, 0.66, 0.62)),
        cache.getMat('xfmr-copper', { color: 0xb45309, metalness: 0.75, roughness: 0.3 })
      );
      coil.position.set(center.x, 0.72, center.z);
      bodyGroup.add(coil);

      const lbl = cache.getLabelSprite('9-0-9V AC', '#090d16', '#fbbf24', 0.64, 0.2);
      lbl.position.set(center.x, 1.24, center.z);
      bodyGroup.add(lbl);
      break;
    }

    case 'buzzer': {
      const cyl = new THREE.Mesh(
        cache.getGeo(`buz-cyl-${cache.segs}`, () =>
          new THREE.CylinderGeometry(0.28, 0.28, 0.36, cache.segs)
        ),
        cache.getMat(`buz-mat-${isSelected}`, {
          color: 0x18181b,
          roughness: 0.4,
          emissive: simComp?.buzzerOn ? 0xf59e0b : selEmissive,
          emissiveIntensity: simComp?.buzzerOn ? 0.65 : selIntensity,
        })
      );
      cyl.position.set(center.x, 0.64, center.z);
      addShadows(cyl, castShadow);
      bodyGroup.add(cyl);
      const hole = new THREE.Mesh(
        cache.getGeo('buz-hole', () => new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12)),
        cache.getMat('hole-dark', { color: 0x020617 })
      );
      hole.position.set(center.x, 0.82, center.z);
      bodyGroup.add(hole);
      break;
    }

    case 'lamp': {
      const glow = Math.min(1, (simComp?.power ?? 0) * 12);
      const base = new THREE.Mesh(
        cache.getGeo('lamp-base', () => new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12)),
        cache.getMat('brass', { color: 0xd97706, metalness: 0.8, roughness: 0.25 })
      );
      base.position.set(center.x, 0.54, center.z);
      bodyGroup.add(base);

      const bulb = new THREE.Mesh(
        cache.getGeo(`lamp-bulb-${cache.segs}`, () =>
          new THREE.SphereGeometry(0.24, cache.segs, Math.max(8, cache.segs / 2))
        ),
        cache.getMat(`lamp-glass-${Math.round(glow * 10)}`, {
          color: 0xfef3c7,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.1 + glow * 1.5,
          roughness: 0.1,
          transparent: true,
          opacity: 0.85,
        })
      );
      bulb.position.set(center.x, 0.84, center.z);
      bodyGroup.add(bulb);
      break;
    }

    case 'ground': {
      const post = new THREE.Mesh(
        cache.getGeo('gnd-post', () => new THREE.BoxGeometry(0.32, 0.26, 0.26)),
        cache.getMat(`gnd-block-${isSelected}`, {
          color: 0x090d16,
          roughness: 0.5,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      post.position.set(center.x, 0.54, center.z);
      addShadows(post, castShadow);
      bodyGroup.add(post);

      // 3-bar ground earth symbol on top
      [0.24, 0.16, 0.08].forEach((w, i) => {
        const bar = new THREE.Mesh(
          cache.getGeo(`gnd-bar-${i}`, () => new THREE.BoxGeometry(w, 0.03, 0.04)),
          cache.getMat('white-mark', { color: 0xf8fafc, roughness: 0.3 })
        );
        bar.position.set(center.x, 0.69, center.z - 0.05 + i * 0.055);
        bodyGroup.add(bar);
      });
      break;
    }

    default: {
      const box = new THREE.Mesh(
        cache.getGeo('default-box', () => new THREE.BoxGeometry(0.4, 0.42, 0.34)),
        cache.getMat(`def-mat-${isSelected}`, {
          color: 0x27272a,
          roughness: 0.45,
          emissive: selEmissive,
          emissiveIntensity: selIntensity,
        })
      );
      box.position.set(center.x, 0.6, center.z);
      bodyGroup.add(box);
    }
  }

  return group;
}
