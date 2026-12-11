import { DmmState, HoleId, OscilloscopeState, PlacedComponent, Wire, ComponentDefinition } from './types';

export const BREADBOARD_COLS = 63;
export const ROW_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] as const;

/** Rail columns: 50 holes arranged in 10 groups of 5 on an 840-point board */
export const RAIL_COLS: number[] = (() => {
  const cols: number[] = [];
  for (let group = 0; group < 10; group++) {
    const start = 3 + group * 6;
    for (let i = 0; i < 5; i++) {
      cols.push(start + i);
    }
  }
  return cols;
})();

export function makeMainHoleId(col: number, row: number): HoleId {
  return `c${col}r${row}`;
}

export function makeRailHoleId(rail: 'top+' | 'top-' | 'bot+' | 'bot-', col: number): HoleId {
  return `rail:${rail}:${col}`;
}

export function parseMainHoleId(holeId: HoleId): { col: number; row: number } | null {
  const m = /^c(\d+)r(\d+)$/.exec(holeId);
  if (!m) return null;
  return { col: parseInt(m[1], 10), row: parseInt(m[2], 10) };
}

export function parseRailHoleId(
  holeId: HoleId
): { rail: 'top+' | 'top-' | 'bot+' | 'bot-'; col: number } | null {
  const m = /^rail:(top\+|top-|bot\+|bot-):(\d+)$/.exec(holeId);
  if (!m) return null;
  return { rail: m[1] as 'top+' | 'top-' | 'bot+' | 'bot-', col: parseInt(m[2], 10) };
}

export function formatHoleLabel(holeId: HoleId): string {
  const main = parseMainHoleId(holeId);
  if (main) {
    const letter = ROW_LETTERS[main.row] ?? '?';
    return `${letter.toUpperCase()}${main.col}`;
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    const map: Record<string, string> = {
      'top+': 'Top + Rail',
      'top-': 'Top − Rail',
      'bot+': 'Bot + Rail',
      'bot-': 'Bot − Rail',
    };
    return `${map[rail.rail]} #${rail.col}`;
  }
  if (holeId.startsWith('bench:')) {
    return holeId.replace('bench:', '').toUpperCase();
  }
  return holeId;
}

export function getRailHalf(col: number): 'L' | 'R' {
  return col <= 31 ? 'L' : 'R';
}

/**
 * Returns the intrinsic electrical strip key of a breadboard hole.
 * - Top/bottom power rails connect horizontally along their entire strip (or per L/R half when splitRails=true).
 * - Main terminal strips connect vertically in groups of 5:
 *   - Top half: rows 0..4 (a..e) in column `col` -> `strip:top:${col}`
 *   - Bottom half: rows 5..9 (f..j) in column `col` -> `strip:bot:${col}`
 * - Central gap electrically isolates rows 0..4 from rows 5..9.
 */
export function getSplitAwareStripKey(holeId: HoleId, splitRails = false): string {
  const main = parseMainHoleId(holeId);
  if (main) {
    const half = main.row < 5 ? 'top' : 'bot';
    return `strip:${half}:${main.col}`;
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    return splitRails ? `strip:rail:${rail.rail}:${getRailHalf(rail.col)}` : `strip:rail:${rail.rail}`;
  }
  return `strip:bench:${holeId}`;
}

export function getIntrinsicStripKey(holeId: HoleId): string {
  return getSplitAwareStripKey(holeId, false);
}

/**
 * Returns all holes in the same electrically contiguous power-rail segment.
 */
export function getRailSegmentHoles(holeId: HoleId, splitRails = false): HoleId[] {
  const rail = parseRailHoleId(holeId);
  if (!rail) return [];
  const half = getRailHalf(rail.col);
  return RAIL_COLS
    .filter((c) => !splitRails || getRailHalf(c) === half)
    .map((c) => makeRailHoleId(rail.rail, c));
}

/**
 * Computes all breadboard holes intrinsically connected to `holeId`
 * (without wires) for instant hover highlighting.
 */
export function getIntrinsicConnectedHoles(holeId: HoleId, splitRails = false): HoleId[] {
  const main = parseMainHoleId(holeId);
  if (main) {
    const startRow = main.row < 5 ? 0 : 5;
    const holes: HoleId[] = [];
    for (let r = startRow; r < startRow + 5; r++) {
      holes.push(makeMainHoleId(main.col, r));
    }
    return holes;
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    return getRailSegmentHoles(holeId, splitRails);
  }
  return [holeId];
}

/**
 * Computes rotated relative pin offsets (dx, dy) for a component.
 */
export function getRotatedPinOffsets(
  rotation: 0 | 90 | 180 | 270,
  def: ComponentDefinition
): { id: string; dx: number; dy: number }[] {
  return def.pins.map((pin) => {
    let dx = pin.dx;
    let dy = pin.dy;
    if (!def.isDip) {
      if (rotation === 90) {
        const tmp = dx;
        dx = -dy;
        dy = tmp;
      } else if (rotation === 180) {
        dx = -dx;
        dy = -dy;
      } else if (rotation === 270) {
        const tmp = dx;
        dx = dy;
        dy = -tmp;
      }
    }
    return { id: pin.id, dx, dy };
  });
}

/**
 * Rectangular breadboard hole box (columns 1..63, rows 0..9).
 */
export interface RectBox {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

export interface ComponentFootprint {
  coreBox: RectBox;
  occupiedBox: RectBox;
  coreHoles: HoleId[];
  occupiedHoles: HoleId[];
  width: number;
  height: number;
}

export const DEFAULT_CLEARANCE_MARGIN = 1;

/**
 * Computes the pin bounding box (`coreBox`) and clearance-padded rectangular footprint
 * (`occupiedBox` with 1-hole margin) for a placed or candidate component.
 */
export function getComponentFootprint(
  comp: Pick<PlacedComponent, 'col' | 'row' | 'rotation' | 'type'>,
  def: ComponentDefinition,
  margin: number = DEFAULT_CLEARANCE_MARGIN
): ComponentFootprint {
  const offsets = getRotatedPinOffsets(comp.rotation, def);
  const clamped = clampComponentAnchor(comp.col, comp.row, comp.rotation, def);
  const cols = offsets.map((o) => clamped.col + o.dx);
  const rows = offsets.map((o) => clamped.row + o.dy);
  const minCol = Math.min(...cols);
  const maxCol = Math.max(...cols);
  const minRow = Math.min(...rows);
  const maxRow = Math.max(...rows);

  const coreBox: RectBox = { minCol, maxCol, minRow, maxRow };
  const occupiedBox: RectBox = {
    minCol: Math.max(1, minCol - margin),
    maxCol: Math.min(BREADBOARD_COLS, maxCol + margin),
    minRow: Math.max(0, minRow - margin),
    maxRow: Math.min(9, maxRow + margin),
  };

  const coreHoles: HoleId[] = [];
  for (let c = coreBox.minCol; c <= coreBox.maxCol; c++) {
    for (let r = coreBox.minRow; r <= coreBox.maxRow; r++) {
      coreHoles.push(makeMainHoleId(c, r));
    }
  }

  const occupiedHoles: HoleId[] = [];
  for (let c = occupiedBox.minCol; c <= occupiedBox.maxCol; c++) {
    for (let r = occupiedBox.minRow; r <= occupiedBox.maxRow; r++) {
      occupiedHoles.push(makeMainHoleId(c, r));
    }
  }

  return {
    coreBox,
    occupiedBox,
    coreHoles,
    occupiedHoles,
    width: maxCol - minCol,
    height: maxRow - minRow,
  };
}

export function boxesOverlap(a: RectBox, b: RectBox): boolean {
  return a.minCol <= b.maxCol && a.maxCol >= b.minCol && a.minRow <= b.maxRow && a.maxRow >= b.minRow;
}

/**
 * Checks whether a candidate component placement fits cleanly on-board and does not overlap
 * any existing component's clearance footprint.
 */
export function findComponentOverlap(
  candidate: Pick<PlacedComponent, 'id' | 'type' | 'col' | 'row' | 'rotation'>,
  components: PlacedComponent[],
  componentDefs: Record<string, ComponentDefinition>,
  occupancyIndex?: Record<HoleId, string>,
  margin: number = DEFAULT_CLEARANCE_MARGIN
): string | null {
  const def = componentDefs[candidate.type];
  if (!def) return null;
  const candFp = getComponentFootprint(candidate, def, margin);

  // Fast O(holes) lookup via maintained occupancyIndex
  if (occupancyIndex) {
    for (const h of candFp.coreHoles) {
      const owner = occupancyIndex[h];
      if (owner && owner !== candidate.id) {
        return owner;
      }
    }
  }

  // Exact symmetric check between coreBox and other component's occupiedBox
  for (const other of components) {
    if (other.id === candidate.id) continue;
    const otherDef = componentDefs[other.type];
    if (!otherDef) continue;
    const otherFp = getComponentFootprint(other, otherDef, margin);
    if (boxesOverlap(candFp.coreBox, otherFp.occupiedBox) || boxesOverlap(candFp.occupiedBox, otherFp.coreBox)) {
      return other.id;
    }
  }

  return null;
}

/**
 * Builds the `holeId -> componentId` occupancy map across all placed components,
 * covering each component's rectangular footprint + 1-hole clearance margin
 * (giving core pin boxes priority on boundary holes).
 */
export function buildOccupancyIndex(
  components: PlacedComponent[],
  componentDefs: Record<string, ComponentDefinition>,
  margin: number = DEFAULT_CLEARANCE_MARGIN
): Record<HoleId, string> {
  const index: Record<HoleId, string> = {};
  const footprints = components
    .map((comp) => {
      const def = componentDefs[comp.type];
      return def ? { id: comp.id, fp: getComponentFootprint(comp, def, margin) } : null;
    })
    .filter((item): item is { id: string; fp: ComponentFootprint } => item !== null);

  for (const { id, fp } of footprints) {
    for (const h of fp.occupiedHoles) {
      if (!index[h]) index[h] = id;
    }
  }
  for (const { id, fp } of footprints) {
    for (const h of fp.coreHoles) {
      index[h] = id;
    }
  }
  return index;
}

/**
 * Checks whether a component anchor (col, row, rotation) keeps all pins strictly inside
 * the 63x10 main grid without clamping away off-board overflow.
 */
export function isWithinBoardBounds(
  col: number,
  row: number,
  rotation: 0 | 90 | 180 | 270,
  def: ComponentDefinition
): boolean {
  if (def.isDip && row !== 4) return false;
  const offsets = getRotatedPinOffsets(rotation, def);
  return offsets.every((o) => {
    const c = col + o.dx;
    const r = row + o.dy;
    return c >= 1 && c <= BREADBOARD_COLS && r >= 0 && r <= 9;
  });
}

/**
 * Clamps a component anchor (col, row) so every pin remains within the 63x10 breadboard
 * using one canonical bound `1 - minDx .. BREADBOARD_COLS - width_adjust` (`1..COLS - width`).
 */
export function clampComponentAnchor(
  col: number,
  row: number,
  rotation: 0 | 90 | 180 | 270,
  def: ComponentDefinition
): { col: number; row: number } {
  const offsets = getRotatedPinOffsets(rotation, def);
  const minDx = Math.min(0, ...offsets.map((o) => o.dx));
  const maxDx = Math.max(0, ...offsets.map((o) => o.dx));
  const minDy = Math.min(0, ...offsets.map((o) => o.dy));
  const maxDy = Math.max(0, ...offsets.map((o) => o.dy));
  const clampedCol = Math.max(1 - minDx, Math.min(BREADBOARD_COLS - maxDx, col));
  if (def.isDip) {
    return { col: clampedCol, row: 4 };
  }
  return {
    col: clampedCol,
    row: Math.max(0 - minDy, Math.min(9 - maxDy, row)),
  };
}

/**
 * Finds the nearest valid non-overlapping board coordinate for a component near `(prefCol, prefRow)`.
 */
export function findNearestFreePlacement(
  candidate: Pick<PlacedComponent, 'id' | 'type' | 'rotation'>,
  prefCol: number,
  prefRow: number,
  components: PlacedComponent[],
  componentDefs: Record<string, ComponentDefinition>,
  occupancyIndex?: Record<HoleId, string>
): { col: number; row: number } | null {
  const def = componentDefs[candidate.type];
  if (!def) return null;
  const start = clampComponentAnchor(prefCol, prefRow, candidate.rotation, def);
  const candidates: { col: number; row: number; dist: number }[] = [];

  const rowMin = def.isDip ? 4 : 0;
  const rowMax = def.isDip ? 4 : 9;

  for (let c = 1; c <= BREADBOARD_COLS; c++) {
    for (let r = rowMin; r <= rowMax; r++) {
      const clamped = clampComponentAnchor(c, r, candidate.rotation, def);
      if (clamped.col !== c || clamped.row !== r) continue;
      const d = Math.hypot(c - start.col, (r - start.row) * 2.2);
      candidates.push({ col: c, row: r, dist: d });
    }
  }

  candidates.sort((a, b) => a.dist - b.dist);
  for (const pt of candidates) {
    const conflict = findComponentOverlap(
      { ...candidate, col: pt.col, row: pt.row },
      components,
      componentDefs,
      occupancyIndex
    );
    if (!conflict) {
      return { col: pt.col, row: pt.row };
    }
  }
  return null;
}

/**
 * Arranges all placed components into clean, non-overlapping breadboard rows (preserving
 * DIP straddling rows and top/bottom halves) while remapping wires & probes to keep
 * all electrical connections intact.
 */
export function computeTidyLayout(
  components: PlacedComponent[],
  wires: Wire[],
  dmm: DmmState,
  scope: OscilloscopeState,
  componentDefs: Record<string, ComponentDefinition>
): {
  components: PlacedComponent[];
  wires: Wire[];
  dmm: DmmState;
  scope: OscilloscopeState;
} {
  if (components.length === 0) {
    return { components: [], wires: [...wires], dmm: { ...dmm }, scope: { ...scope } };
  }

  // Record original strip-to-pin associations BEFORE moving anything
  const oldPinByStrip = new Map<string, { compId: string; pinId: string }[]>();
  const oldPinHoleMap = new Map<string, HoleId>();
  const oldStripToPinPairs = new Map<string, { compId: string; pinId: string }[]>();

  for (const comp of components) {
    const def = componentDefs[comp.type];
    if (!def) continue;
    const pinHoles = getComponentPinHoles(comp, def);
    for (const [pinId, hole] of Object.entries(pinHoles)) {
      oldPinHoleMap.set(`${comp.id}:${pinId}`, hole);
      const strip = getIntrinsicStripKey(hole);
      const list = oldPinByStrip.get(strip) ?? [];
      list.push({ compId: comp.id, pinId });
      oldPinByStrip.set(strip, list);
      oldStripToPinPairs.set(strip, list);
    }
  }

  // Sort components cleanly: DIPs first (central trench row 4), then top half (row<5), then bottom half (row>=5)
  const dips = components.filter((c) => componentDefs[c.type]?.isDip).sort((a, b) => a.col - b.col);
  const tops = components
    .filter((c) => !componentDefs[c.type]?.isDip && c.row < 5)
    .sort((a, b) => a.col - b.col || a.row - b.row);
  const bots = components
    .filter((c) => !componentDefs[c.type]?.isDip && c.row >= 5)
    .sort((a, b) => a.col - b.col || a.row - b.row);

  const placed: PlacedComponent[] = [];
  let occupancy = buildOccupancyIndex(placed, componentDefs);

  const placeInPreferredRows = (comp: PlacedComponent, preferredRows: number[]) => {
    const def = componentDefs[comp.type];
    if (!def) return;
    // Normalize rotation to 0 if needed? Preserve user's rotation cleanly
    for (const r of preferredRows) {
      for (let c = 3; c <= BREADBOARD_COLS; c++) {
        const clamped = clampComponentAnchor(c, r, comp.rotation, def);
        if (clamped.col !== c || clamped.row !== r) continue;
        const cand = { ...comp, col: clamped.col, row: clamped.row };
        if (!findComponentOverlap(cand, placed, componentDefs, occupancy)) {
          placed.push(cand);
          occupancy = buildOccupancyIndex(placed, componentDefs);
          return;
        }
      }
    }
    const fallback = findNearestFreePlacement(comp, 3, preferredRows[0] ?? 2, placed, componentDefs, occupancy);
    const nextComp = fallback ? { ...comp, col: fallback.col, row: fallback.row } : { ...comp };
    placed.push(nextComp);
    occupancy = buildOccupancyIndex(placed, componentDefs);
  };

  for (const c of dips) placeInPreferredRows(c, [4]);
  for (const c of tops) placeInPreferredRows(c, [2, 0, 7, 9]);
  for (const c of bots) placeInPreferredRows(c, [7, 9, 2, 0]);

  // Preserve exact original component array order for UI stability
  const placedMap = new Map(placed.map((c) => [c.id, c]));
  const finalComponents = components.map((c) => placedMap.get(c.id) ?? c);

  // Build new pin hole map + free hole allocator on each component's new column strip
  const newPinHoleMap = new Map<string, HoleId>();
  const usedStripRows = new Map<string, Set<number>>();

  for (const comp of finalComponents) {
    const def = componentDefs[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    for (const [pinId, hole] of Object.entries(pins)) {
      newPinHoleMap.set(`${comp.id}:${pinId}`, hole);
      const parsed = parseMainHoleId(hole);
      if (parsed) {
        const sKey = getIntrinsicStripKey(hole);
        const set = usedStripRows.get(sKey) ?? new Set<number>();
        set.add(parsed.row);
        usedStripRows.set(sKey, set);
      }
    }
  }

  const pickHoleInPinStrip = (compId: string, pinId: string): HoleId | null => {
    const pinHole = newPinHoleMap.get(`${compId}:${pinId}`);
    if (!pinHole) return null;
    const parsed = parseMainHoleId(pinHole);
    if (!parsed) return pinHole;
    const sKey = getIntrinsicStripKey(pinHole);
    const used = usedStripRows.get(sKey) ?? new Set<number>();
    const rowStart = parsed.row < 5 ? 0 : 5;
    for (let r = rowStart; r < rowStart + 5; r++) {
      if (!used.has(r)) {
        used.add(r);
        usedStripRows.set(sKey, used);
        return makeMainHoleId(parsed.col, r);
      }
    }
    return pinHole;
  };

  const remapHole = (oldHole: HoleId): HoleId => {
    const oldStrip = getIntrinsicStripKey(oldHole);
    const pinOwners = oldPinByStrip.get(oldStrip);
    if (!pinOwners || pinOwners.length === 0) return oldHole;
    const owner = pinOwners[0];
    return pickHoleInPinStrip(owner.compId, owner.pinId) ?? oldHole;
  };

  // Remap existing wires
  const remappedWires: Wire[] = wires.map((w) => ({
    ...w,
    from: remapHole(w.from),
    to: remapHole(w.to),
  }));

  // If multiple component pins previously shared a single breadboard strip directly (without a wire),
  // add a jumper wire if moving placed them onto different strips
  for (const [, pairs] of oldStripToPinPairs.entries()) {
    if (pairs.length < 2) continue;
    const base = pairs[0];
    for (let i = 1; i < pairs.length; i++) {
      const other = pairs[i];
      const hA = newPinHoleMap.get(`${base.compId}:${base.pinId}`);
      const hB = newPinHoleMap.get(`${other.compId}:${other.pinId}`);
      if (hA && hB && getIntrinsicStripKey(hA) !== getIntrinsicStripKey(hB)) {
        const from = pickHoleInPinStrip(base.compId, base.pinId) ?? hA;
        const to = pickHoleInPinStrip(other.compId, other.pinId) ?? hB;
        remappedWires.push({
          id: `w-tidy-${base.compId}-${other.compId}-${i}`,
          from,
          to,
          color: '#22c55e',
        });
      }
    }
  }

  const nextDmm: DmmState = {
    ...dmm,
    redProbe: dmm.redProbe ? remapHole(dmm.redProbe) : null,
    blackProbe: dmm.blackProbe ? remapHole(dmm.blackProbe) : null,
  };
  const nextScope: OscilloscopeState = {
    ...scope,
    ch1Probe: scope.ch1Probe ? remapHole(scope.ch1Probe) : null,
    ch2Probe: scope.ch2Probe ? remapHole(scope.ch2Probe) : null,
  };

  return {
    components: finalComponents,
    wires: remappedWires,
    dmm: nextDmm,
    scope: nextScope,
  };
}

/**
 * Computes rotated pin hole coordinates for a placed component.
 */
export function getComponentPinHoles(
  comp: PlacedComponent,
  def: ComponentDefinition
): Record<string, HoleId> {
  const result: Record<string, HoleId> = {};
  const offsets = getRotatedPinOffsets(comp.rotation, def);
  const clamped = clampComponentAnchor(comp.col, comp.row, comp.rotation, def);
  for (const off of offsets) {
    result[off.id] = makeMainHoleId(clamped.col + off.dx, clamped.row + off.dy);
  }
  return result;
}

/**
 * Disjoint-Set Union (Union-Find) for electrical node equivalence classes.
 */
export class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(ra, rb);
    }
  }

  connected(a: string, b: string): boolean {
    return this.find(a) === this.find(b);
  }

  getAllKeys(): string[] {
    return Array.from(this.parent.keys());
  }
}

export interface NetlistConnectivity {
  /** Maps any HoleId (or strip key) to its canonical integer node ID (0 = GND) */
  getNodeForHole: (holeId: HoleId) => number;
  holeToNode: Record<HoleId, number>;
  nodeCount: number;
  groundStripKeys: Set<string>;
  uf: UnionFind;
  /** Returns all holes electrically connected to a given hole (via strips + wires) */
  getConnectedHoles: (holeId: HoleId, allKnownHoles: HoleId[]) => HoleId[];
}

/**
 * Builds electrical connectivity across the breadboard strips, jumper wires,
 * closed switches, push buttons, and ground references.
 */
export function buildBreadboardConnectivity(
  components: PlacedComponent[],
  wires: Wire[],
  componentDefs: Record<string, ComponentDefinition>,
  extraShortedPairs: [HoleId, HoleId][] = [],
  splitRails = false
): NetlistConnectivity {
  const uf = new UnionFind();
  const knownHoles = new Set<HoleId>();

  // Register all wires
  for (const w of wires) {
    knownHoles.add(w.from);
    knownHoles.add(w.to);
    const s1 = getSplitAwareStripKey(w.from, splitRails);
    const s2 = getSplitAwareStripKey(w.to, splitRails);
    uf.union(s1, s2);
  }

  // Register extra shorted pairs (e.g., ammeter shunt in series)
  for (const [h1, h2] of extraShortedPairs) {
    knownHoles.add(h1);
    knownHoles.add(h2);
    uf.union(getSplitAwareStripKey(h1, splitRails), getSplitAwareStripKey(h2, splitRails));
  }

  const groundRoots = new Set<string>();
  groundRoots.add('strip:bench:bench:gnd');
  groundRoots.add('strip:bench:bench:psuA-');
  groundRoots.add('strip:bench:bench:psuB-');
  groundRoots.add('strip:bench:bench:fg-');
  groundRoots.add('strip:bench:bench:acCT');
  groundRoots.add('strip:bench:bench:myrio_gnd');
  if (splitRails) {
    // Primary lower-left GND bus stays node 0; other split negative segments stay isolated until bridged
    groundRoots.add('strip:rail:bot-:L');
  } else {
    groundRoots.add('strip:rail:top-');
    groundRoots.add('strip:rail:bot-');
  }

  // Union all standard instrument reference grounds together
  const gndList = Array.from(groundRoots);
  for (let i = 1; i < gndList.length; i++) {
    uf.union(gndList[0], gndList[i]);
  }

  // Register component pins and short closed switches / ground terminals
  for (const comp of components) {
    const def = componentDefs[comp.type];
    if (!def) continue;
    const pinHoles = getComponentPinHoles(comp, def);
    for (const h of Object.values(pinHoles)) {
      knownHoles.add(h);
      uf.find(getSplitAwareStripKey(h, splitRails));
    }

    if (comp.type === 'ground') {
      if (comp.props.faultMode !== 'open') {
        const s = getSplitAwareStripKey(pinHoles['gnd'], splitRails);
        uf.union(s, gndList[0]);
        groundRoots.add(s);
      }
    } else if (comp.type === 'switch_spst' || comp.type === 'push_button') {
      if (comp.props.faultMode !== 'open' && (comp.props.closed || comp.props.faultMode === 'short')) {
        uf.union(
          getSplitAwareStripKey(pinHoles['p1'], splitRails),
          getSplitAwareStripKey(pinHoles['p2'], splitRails)
        );
      }
    } else if (comp.type === 'switch_spdt') {
      if (comp.props.faultMode !== 'open') {
        const target = comp.props.spdtThrow === 'B' ? pinHoles['b'] : pinHoles['a'];
        uf.union(
          getSplitAwareStripKey(pinHoles['com'], splitRails),
          getSplitAwareStripKey(target, splitRails)
        );
      }
    }
  }

  // Assign canonical integer node IDs (0 = GND)
  const gndRoot = uf.find(gndList[0]);
  const rootToNode = new Map<string, number>();
  rootToNode.set(gndRoot, 0);
  let nextNode = 1;

  const getNodeForHole = (holeId: HoleId): number => {
    const strip = getSplitAwareStripKey(holeId, splitRails);
    const root = uf.find(strip);
    if (!rootToNode.has(root)) {
      rootToNode.set(root, nextNode++);
    }
    return rootToNode.get(root)!;
  };

  const holeToNode: Record<HoleId, number> = {};
  for (const h of knownHoles) {
    holeToNode[h] = getNodeForHole(h);
  }

  const getConnectedHoles = (holeId: HoleId, allHoles: HoleId[]): HoleId[] => {
    const targetRoot = uf.find(getSplitAwareStripKey(holeId, splitRails));
    const connected = new Set<HoleId>(getIntrinsicConnectedHoles(holeId, splitRails));
    for (const h of allHoles) {
      if (uf.find(getSplitAwareStripKey(h, splitRails)) === targetRoot) {
        connected.add(h);
        for (const ih of getIntrinsicConnectedHoles(h, splitRails)) {
          connected.add(ih);
        }
      }
    }
    return Array.from(connected);
  };

  return {
    getNodeForHole,
    holeToNode,
    get nodeCount() {
      return nextNode - 1;
    },
    groundStripKeys: groundRoots,
    uf,
    getConnectedHoles,
  };
}

/**
 * Remaps wire endpoints and probes that terminate exclusively on the moved/rotated
 * component's vertical breadboard pin strips so connected wires follow moved parts cleanly.
 */
export function remapWiresAndProbesForMovedComponent(
  oldComp: PlacedComponent,
  newComp: PlacedComponent,
  allComponents: PlacedComponent[],
  componentDefs: Record<string, ComponentDefinition>,
  wires: Wire[],
  dmm: DmmState,
  scope: OscilloscopeState
): { wires: Wire[]; dmm: DmmState; scope: OscilloscopeState } {
  const def = componentDefs[oldComp.type];
  if (!def) return { wires, dmm, scope };

  const otherComponentStrips = new Set<string>();
  for (const c of allComponents) {
    if (c.id === oldComp.id) continue;
    const cDef = componentDefs[c.type];
    if (!cDef) continue;
    const pins = getComponentPinHoles(c, cDef);
    for (const h of Object.values(pins)) {
      otherComponentStrips.add(getIntrinsicStripKey(h));
    }
  }

  const oldPins = getComponentPinHoles(oldComp, def);
  const newPins = getComponentPinHoles(newComp, def);
  const stripToNewHole = new Map<string, HoleId>();
  const newPinHolesSet = new Set(Object.values(newPins));

  for (const pin of def.pins) {
    const oH = oldPins[pin.id];
    const nH = newPins[pin.id];
    if (!oH || !nH) continue;
    const oStrip = getIntrinsicStripKey(oH);
    const nStrip = getIntrinsicStripKey(nH);
    if (oStrip !== nStrip && !otherComponentStrips.has(oStrip)) {
      stripToNewHole.set(oStrip, nH);
    }
  }

  if (stripToNewHole.size === 0) return { wires, dmm, scope };

  const usedHoles = new Set<HoleId>(newPinHolesSet);
  const remapHole = (holeId: HoleId): HoleId => {
    const strip = getIntrinsicStripKey(holeId);
    const targetPinHole = stripToNewHole.get(strip);
    if (!targetPinHole) return holeId;
    const parsedOld = parseMainHoleId(holeId);
    const parsedTarget = parseMainHoleId(targetPinHole);
    if (!parsedTarget) return holeId;
    const rowStart = parsedTarget.row < 5 ? 0 : 5;
    // Try same relative row inside the 5-hole strip first, then any free row in the strip
    const candidates: number[] = [];
    if (parsedOld) {
      candidates.push(rowStart + (parsedOld.row % 5));
    }
    for (let r = rowStart; r < rowStart + 5; r++) {
      if (!candidates.includes(r)) candidates.push(r);
    }
    for (const r of candidates) {
      const h = makeMainHoleId(parsedTarget.col, r);
      if (!usedHoles.has(h)) {
        usedHoles.add(h);
        return h;
      }
    }
    return makeMainHoleId(parsedTarget.col, parsedTarget.row);
  };

  const nextWires = wires.map((w) => {
    const nextFrom = remapHole(w.from);
    const nextTo = remapHole(w.to);
    if (nextFrom === w.from && nextTo === w.to) return w;
    return { ...w, from: nextFrom, to: nextTo };
  });

  const nextDmm: DmmState = {
    ...dmm,
    redProbe: dmm.redProbe ? remapHole(dmm.redProbe) : null,
    blackProbe: dmm.blackProbe ? remapHole(dmm.blackProbe) : null,
  };
  const nextScope: OscilloscopeState = {
    ...scope,
    ch1Probe: scope.ch1Probe ? remapHole(scope.ch1Probe) : null,
    ch2Probe: scope.ch2Probe ? remapHole(scope.ch2Probe) : null,
  };

  return { wires: nextWires, dmm: nextDmm, scope: nextScope };
}
