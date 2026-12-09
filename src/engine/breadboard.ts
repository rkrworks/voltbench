import { HoleId, PlacedComponent, Wire, ComponentDefinition } from './types';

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

/**
 * Returns the intrinsic electrical strip key of a breadboard hole.
 * - Top/bottom power rails connect horizontally along their entire strip.
 * - Main terminal strips connect vertically in groups of 5:
 *   - Top half: rows 0..4 (a..e) in column `col` -> `strip:top:${col}`
 *   - Bottom half: rows 5..9 (f..j) in column `col` -> `strip:bot:${col}`
 * - Central gap electrically isolates rows 0..4 from rows 5..9.
 */
export function getIntrinsicStripKey(holeId: HoleId): string {
  const main = parseMainHoleId(holeId);
  if (main) {
    const half = main.row < 5 ? 'top' : 'bot';
    return `strip:${half}:${main.col}`;
  }
  const rail = parseRailHoleId(holeId);
  if (rail) {
    return `strip:rail:${rail.rail}`;
  }
  return `strip:bench:${holeId}`;
}

/**
 * Computes all breadboard holes intrinsically connected to `holeId`
 * (without wires) for instant hover highlighting.
 */
export function getIntrinsicConnectedHoles(holeId: HoleId): HoleId[] {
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
    return RAIL_COLS.map((c) => makeRailHoleId(rail.rail, c));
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
  extraShortedPairs: [HoleId, HoleId][] = []
): NetlistConnectivity {
  const uf = new UnionFind();
  const knownHoles = new Set<HoleId>();

  // Register all wires
  for (const w of wires) {
    knownHoles.add(w.from);
    knownHoles.add(w.to);
    const s1 = getIntrinsicStripKey(w.from);
    const s2 = getIntrinsicStripKey(w.to);
    uf.union(s1, s2);
  }

  // Register extra shorted pairs (e.g., ammeter shunt in series)
  for (const [h1, h2] of extraShortedPairs) {
    knownHoles.add(h1);
    knownHoles.add(h2);
    uf.union(getIntrinsicStripKey(h1), getIntrinsicStripKey(h2));
  }

  const groundRoots = new Set<string>();
  groundRoots.add('strip:bench:bench:gnd');
  groundRoots.add('strip:bench:bench:psuA-');
  groundRoots.add('strip:bench:bench:psuB-');
  groundRoots.add('strip:bench:bench:fg-');
  groundRoots.add('strip:bench:bench:acCT');
  groundRoots.add('strip:bench:bench:myrio_gnd');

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
      uf.find(getIntrinsicStripKey(h));
    }

    if (comp.type === 'ground') {
      if (comp.props.faultMode !== 'open') {
        const s = getIntrinsicStripKey(pinHoles['gnd']);
        uf.union(s, gndList[0]);
        groundRoots.add(s);
      }
    } else if (comp.type === 'switch_spst' || comp.type === 'push_button') {
      if (comp.props.faultMode !== 'open' && (comp.props.closed || comp.props.faultMode === 'short')) {
        uf.union(getIntrinsicStripKey(pinHoles['p1']), getIntrinsicStripKey(pinHoles['p2']));
      }
    } else if (comp.type === 'switch_spdt') {
      if (comp.props.faultMode !== 'open') {
        const target = comp.props.spdtThrow === 'B' ? pinHoles['b'] : pinHoles['a'];
        uf.union(getIntrinsicStripKey(pinHoles['com']), getIntrinsicStripKey(target));
      }
    }
  }

  // Assign canonical integer node IDs (0 = GND)
  const gndRoot = uf.find(gndList[0]);
  const rootToNode = new Map<string, number>();
  rootToNode.set(gndRoot, 0);
  let nextNode = 1;

  const getNodeForHole = (holeId: HoleId): number => {
    const strip = getIntrinsicStripKey(holeId);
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
    const targetRoot = uf.find(getIntrinsicStripKey(holeId));
    const connected = new Set<HoleId>(getIntrinsicConnectedHoles(holeId));
    for (const h of allHoles) {
      if (uf.find(getIntrinsicStripKey(h)) === targetRoot) {
        connected.add(h);
        for (const ih of getIntrinsicConnectedHoles(h)) {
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
