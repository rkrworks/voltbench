import { COMPONENT_LIBRARY } from '../data/components';
import {
  buildBreadboardConnectivity,
  formatHoleLabel,
  getComponentPinHoles,
  getIntrinsicStripKey,
  getSplitAwareStripKey,
  makeRailHoleId,
  NetlistConnectivity,
  parseMainHoleId,
  parseRailHoleId,
  RAIL_COLS,
} from './breadboard';
import {
  GndValidationResult,
  HoleId,
  PlacedComponent,
  SimulationDiagnostic,
  Wire,
  WireColor,
  WireRoutePoint,
} from './types';

export const GND_WIRE_COLOR: WireColor = '#1e293b';
export const NON_GND_FALLBACK_COLOR: WireColor = '#eab308';

export const GND_BLOCK_MESSAGE =
  'This is a GND terminal. Connect it only to 0 V. Move this wire to a signal or supply hole.';

const BENCH_GND_HOLES = new Set<string>([
  'bench:gnd',
  'bench:psuA-',
  'bench:psuB-',
  'bench:fg-',
  'bench:acCT',
  'bench:myrio_gnd',
]);

/**
 * Returns true if a specific component pin is a dedicated 0 V GND terminal.
 * Note: For a floating `dc_supply_tap` whose `pos` pin is explicitly grounded (e.g. Exp 9
 * negative VGG bias for N-JFET BFW10), its `neg` pin carries -VGG rather than 0 V GND.
 */
export function isDedicatedGndPin(
  comp: PlacedComponent,
  pinId: string,
  components: PlacedComponent[],
  wires: Wire[]
): boolean {
  if (comp.type === 'ground' && pinId === 'gnd') return true;
  if (comp.type === 'ac_transformer' && pinId === 'ct') return true;
  if (comp.type === 'func_gen_tap' && pinId === 'gnd') return true;
  if (comp.type === 'lm35' && pinId === 'gnd') return true;
  if (comp.type === 'hc05' && pinId === 'gnd') return true;
  if (comp.type === 'myrio' && (pinId === 'gnd' || pinId === 'ai0n')) return true;
  if (comp.type === 'ic_555' && pinId === 'p1') return true;
  if (comp.type === 'opamp_358' && pinId === 'p4') return true;

  if (comp.type === 'dc_supply_tap' && pinId === 'neg') {
    // Check whether this supply's positive terminal is tied to GND (inverted negative supply)
    if (comp.props.channel === 'neg15') return true;
    const def = COMPONENT_LIBRARY[comp.type];
    const pins = getComponentPinHoles(comp, def);
    const posStrip = getIntrinsicStripKey(pins['pos']);
    const hasGndOnPos = components.some(
      (c) =>
        c.type === 'ground' &&
        getIntrinsicStripKey(getComponentPinHoles(c, COMPONENT_LIBRARY[c.type])['gnd']) === posStrip
    );
    if (hasGndOnPos) return false;
    // Also check if pos is wired directly to a ground component
    const gndStrips = new Set(
      components
        .filter((c) => c.type === 'ground')
        .map((c) => getIntrinsicStripKey(getComponentPinHoles(c, COMPONENT_LIBRARY[c.type])['gnd']))
    );
    for (const w of wires) {
      const s1 = getIntrinsicStripKey(w.from);
      const s2 = getIntrinsicStripKey(w.to);
      if ((s1 === posStrip && gndStrips.has(s2)) || (s2 === posStrip && gndStrips.has(s1))) {
        return false;
      }
    }
    return true;
  }

  return false;
}

/**
 * Returns true if `holeId` is a dedicated GND terminal (bench GND, negative power rail,
 * ground symbol strip, or dedicated 0 V return pin strip).
 */
export function isGroundTerminalHole(
  holeId: HoleId,
  components: PlacedComponent[],
  wires: Wire[]
): boolean {
  if (BENCH_GND_HOLES.has(holeId)) return true;
  const rail = parseRailHoleId(holeId);
  if (rail && (rail.rail === 'top-' || rail.rail === 'bot-')) return true;

  const targetStrip = getIntrinsicStripKey(holeId);
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    for (const [pinId, pHole] of Object.entries(pins)) {
      if (getIntrinsicStripKey(pHole) === targetStrip) {
        if (isDedicatedGndPin(comp, pinId, components, wires)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Returns all HoleIds that currently host a dedicated GND pin on placed components
 * (for rendering black "GND" markers in 2D and 3D).
 */
export function getGroundPinHoles(
  components: PlacedComponent[],
  wires: Wire[]
): { hole: HoleId; compId: string; pinId: string; label: string }[] {
  const out: { hole: HoleId; compId: string; pinId: string; label: string }[] = [];
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    for (const [pinId, hole] of Object.entries(pins)) {
      if (isDedicatedGndPin(comp, pinId, components, wires)) {
        out.push({ hole, compId: comp.id, pinId, label: `${comp.label} GND` });
      }
    }
  }
  return out;
}

/**
 * Checks whether a single strip directly hosts an active live supply, AC/FG signal source,
 * or IC/sensor output pin (i.e., a non-ground supply or active signal source).
 */
function stripHasActiveSignalOrSupply(
  stripKey: string,
  components: PlacedComponent[]
): { active: boolean; reason?: string } {
  if (stripKey === 'strip:rail:top+' || stripKey === 'strip:rail:bot+') {
    return { active: true, reason: 'positive power rail (+V)' };
  }
  if (
    stripKey.startsWith('strip:bench:bench:psuA+') ||
    stripKey.startsWith('strip:bench:bench:psuB+') ||
    stripKey.startsWith('strip:bench:bench:psu+15') ||
    stripKey.startsWith('strip:bench:bench:psu-15') ||
    stripKey.startsWith('strip:bench:bench:fg+') ||
    stripKey.startsWith('strip:bench:bench:ac1') ||
    stripKey.startsWith('strip:bench:bench:ac2')
  ) {
    return { active: true, reason: 'bench supply or signal output' };
  }

  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    for (const [pinId, hole] of Object.entries(pins)) {
      if (getIntrinsicStripKey(hole) !== stripKey) continue;
      if (
        (comp.type === 'dc_supply_tap' && pinId === 'pos') ||
        (comp.type === 'battery' && pinId === 'pos') ||
        (comp.type === 'ac_transformer' && (pinId === 'ac1' || pinId === 'ac2')) ||
        (comp.type === 'func_gen_tap' && pinId === 'sig') ||
        (comp.type === 'opamp_741' && (pinId === 'p6' || pinId === 'p7' || pinId === 'p4')) ||
        (comp.type === 'opamp_358' && (pinId === 'p1' || pinId === 'p7' || pinId === 'p8')) ||
        (comp.type === 'ic_555' && (pinId === 'p3' || pinId === 'p8')) ||
        (comp.type === 'lm35' && (pinId === 'vcc' || pinId === 'vout')) ||
        (comp.type === 'myrio' && (pinId === 'v5' || pinId === 'dio0' || pinId === 'tx')) ||
        (comp.type === 'hc05' && (pinId === 'vcc' || pinId === 'txd'))
      ) {
        return { active: true, reason: `${comp.label} ${pinId.toUpperCase()}` };
      }
    }
  }
  return { active: false };
}

/**
 * Checks if `holeId`'s existing electrical net (via strips & wires) carries a non-ground
 * live supply, active output, or non-ground signal net.
 */
export function isNonGroundSignalNet(
  holeId: HoleId,
  components: PlacedComponent[],
  wires: Wire[],
  conn?: NetlistConnectivity
): boolean {
  const c = conn ?? buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);
  const node = c.getNodeForHole(holeId);
  if (node === 0) return false;

  const targetRoot = c.uf.find(getIntrinsicStripKey(holeId));
  // Check the hole's own strip first
  if (stripHasActiveSignalOrSupply(getIntrinsicStripKey(holeId), components).active) {
    return true;
  }
  // Check all strips currently unioned with this hole
  for (const key of c.uf.getAllKeys()) {
    if (c.uf.find(key) === targetRoot) {
      if (stripHasActiveSignalOrSupply(key, components).active) {
        return true;
      }
    }
  }

  // Also check if this non-zero node already has non-black signal wires connected to it
  for (const w of wires) {
    if (w.color !== GND_WIRE_COLOR) {
      if (c.getNodeForHole(w.from) === node || c.getNodeForHole(w.to) === node) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Validates a proposed wire between `from` and `to`:
 * 1. Blocks connecting any non-ground signal/supply net to a dedicated GND terminal.
 * 2. Enforces wire colour rules:
 *    - GND wires are ALWAYS black (#1e293b).
 *    - Non-ground wires CANNOT be black (auto-switched to Yellow #eab308 with a notice).
 */
export function validateWireConnection(
  from: HoleId,
  to: HoleId,
  requestedColor: WireColor,
  components: PlacedComponent[],
  wires: Wire[]
): GndValidationResult {
  const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY);
  const fromIsGndTerm = isGroundTerminalHole(from, components, wires);
  const toIsGndTerm = isGroundTerminalHole(to, components, wires);
  const fromIsOnGndNet = conn.getNodeForHole(from) === 0 || fromIsGndTerm;
  const toIsOnGndNet = conn.getNodeForHole(to) === 0 || toIsGndTerm;

  const fromIsSignal = !fromIsOnGndNet && isNonGroundSignalNet(from, components, wires, conn);
  const toIsSignal = !toIsOnGndNet && isNonGroundSignalNet(to, components, wires, conn);

  // Rule 2: Ground terminals accept ONLY ground-net (0 V) or passive return connections — never a live signal/+V/output net.
  if ((fromIsGndTerm && toIsSignal) || (toIsGndTerm && fromIsSignal)) {
    return {
      allowed: false,
      enforcedColor: requestedColor,
      errorMessage: GND_BLOCK_MESSAGE,
      isGroundWire: false,
    };
  }

  const isGroundWire = fromIsOnGndNet || toIsOnGndNet;

  // Rule 5: GND wires are always black; non-ground wires cannot be black.
  if (isGroundWire) {
    return {
      allowed: true,
      enforcedColor: GND_WIRE_COLOR,
      colorNotice:
        requestedColor !== GND_WIRE_COLOR
          ? 'GND wires are always black — colour set to Black.'
          : undefined,
      isGroundWire: true,
    };
  }

  if (requestedColor === GND_WIRE_COLOR) {
    return {
      allowed: true,
      enforcedColor: NON_GND_FALLBACK_COLOR,
      colorNotice: 'Non-ground wires cannot be black — colour set to Yellow.',
      isGroundWire: false,
    };
  }

  return {
    allowed: true,
    enforcedColor: requestedColor,
    isGroundWire: false,
  };
}

/**
 * Generates Part 2 ground-reference diagnostics:
 * - Warns if required ground-reference pins (LM35 GND, 555 Pin 1, LM358 Pin 4, HC-05 GND,
 *   myRIO GND, FG GND, Xfmr CT) are not connected to GND (node 0).
 * - Warns if IC 741 Pin 4 (V− negative rail) is floating / unconnected.
 * - Warns if any GND pin is shorted to a live supply (+V).
 */
export function getGroundDiagnostics(
  components: PlacedComponent[],
  wires: Wire[],
  conn: NetlistConnectivity
): SimulationDiagnostic[] {
  const diags: SimulationDiagnostic[] = [];

  // Map every live supply strip's root so we can detect GND shorted to live supply
  const liveSupplyRoots = new Set<string>();
  liveSupplyRoots.add(conn.uf.find('strip:rail:top+'));
  liveSupplyRoots.add(conn.uf.find('strip:rail:bot+'));
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);
    if (comp.type === 'dc_supply_tap' || comp.type === 'battery') {
      // Skip if this is intentionally reversed negative supply (like Exp 9 VGG)
      const isInverted = !isDedicatedGndPin(comp, 'neg', components, wires);
      if (!isInverted && pins['pos']) {
        liveSupplyRoots.add(conn.uf.find(getIntrinsicStripKey(pins['pos'])));
      }
    } else if (comp.type === 'myrio' && pins['v5']) {
      liveSupplyRoots.add(conn.uf.find(getIntrinsicStripKey(pins['v5'])));
    }
  }

  const requiredGndChecks: {
    type: PlacedComponent['type'];
    pinId: string;
    pinName: string;
  }[] = [
    { type: 'lm35', pinId: 'gnd', pinName: 'Pin 3 (GND)' },
    { type: 'ic_555', pinId: 'p1', pinName: 'Pin 1 (GND)' },
    { type: 'opamp_358', pinId: 'p4', pinName: 'Pin 4 (GND/V−)' },
    { type: 'hc05', pinId: 'gnd', pinName: 'GND pin' },
    { type: 'myrio', pinId: 'gnd', pinName: 'GND pin' },
    { type: 'func_gen_tap', pinId: 'gnd', pinName: 'GND (−) return' },
    { type: 'ac_transformer', pinId: 'ct', pinName: '0 V Center Tap' },
  ];

  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    const pins = getComponentPinHoles(comp, def);

    for (const check of requiredGndChecks) {
      if (comp.type === check.type && pins[check.pinId]) {
        const hole = pins[check.pinId];
        const node = conn.getNodeForHole(hole);
        const stripRoot = conn.uf.find(getIntrinsicStripKey(hole));

        if (liveSupplyRoots.has(stripRoot)) {
          diags.push({
            id: `gnd-live-short-${comp.id}-${check.pinId}`,
            severity: 'error',
            title: `GND Pin Wired to Live Supply (${comp.label})`,
            message: `${comp.label} ${check.pinName} is connected to a live supply rail. Connect GND pins only to 0 V.`,
            componentId: comp.id,
            holeIds: [hole],
          });
        } else if (node !== 0) {
          diags.push({
            id: `gnd-missing-${comp.id}-${check.pinId}`,
            severity: 'warning',
            title: `Missing Ground Reference on ${comp.label}`,
            message: `${comp.label} ${check.pinName} must be connected to GND (0 V) with a black wire.`,
            componentId: comp.id,
            holeIds: [hole],
          });
        }
      }
    }

    // Check IC 741 Pin 4 (negative rail / ground reference)
    if (comp.type === 'opamp_741' && pins['p4']) {
      const p4Hole = pins['p4'];
      const p4Strip = getIntrinsicStripKey(p4Hole);
      const hasConnection =
        conn.getNodeForHole(p4Hole) === 0 ||
        wires.some(
          (w) => getIntrinsicStripKey(w.from) === p4Strip || getIntrinsicStripKey(w.to) === p4Strip
        );
      if (!hasConnection) {
        diags.push({
          id: `gnd-741-p4-${comp.id}`,
          severity: 'warning',
          title: `IC 741 (${comp.label}) Pin 4 Unconnected`,
          message: `${comp.label} Pin 4 (V−) requires a negative supply (−15 V) or GND reference to operate.`,
          componentId: comp.id,
          holeIds: [p4Hole],
        });
      }
    }
  }

  return diags;
}

/**
 * Finds the nearest unoccupied hole on the lower ground rail (`bot-`) to keep ground
 * return wires routed cleanly downward without diagonal crossings.
 */
export function findBestLowerGroundRailHole(
  nearCol: number,
  components: PlacedComponent[],
  wires: Wire[],
  extraOccupied?: Set<HoleId>
): HoleId {
  const occupied = new Set<HoleId>(extraOccupied);
  for (const w of wires) {
    occupied.add(w.from);
    occupied.add(w.to);
  }
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.type];
    if (!def) continue;
    for (const h of Object.values(getComponentPinHoles(comp, def))) {
      occupied.add(h);
    }
  }

  const sorted = [...RAIL_COLS].sort((a, b) => Math.abs(a - nearCol) - Math.abs(b - nearCol));
  for (const col of sorted) {
    const candidate = makeRailHoleId('bot-', col);
    if (!occupied.has(candidate)) {
      return candidate;
    }
  }
  return makeRailHoleId('bot-', sorted[0] ?? 10);
}

/**
 * Returns true if a wire connects to the lower GND rail (`bot-`) or is a GND return wire
 * heading toward the bottom half of the breadboard.
 */
export function isDownwardGroundWire(wire: Wire): boolean {
  const rFrom = parseRailHoleId(wire.from);
  const rTo = parseRailHoleId(wire.to);
  if (rFrom?.rail === 'bot-' || rTo?.rail === 'bot-') return true;
  if (wire.color === GND_WIRE_COLOR && !rFrom && !rTo) {
    // Ground wire between main grid holes that steps downward or shares lower strip
    const mFrom = parseMainHoleId(wire.from);
    const mTo = parseMainHoleId(wire.to);
    if (mFrom && mTo && (mFrom.row >= 5 || mTo.row >= 5)) return true;
  }
  return false;
}

/**
 * Computes subtle visual downward control points for wires connecting down to the lower GND rail
 * without modifying electrical connectivity.
 */
export function computeDownwardGroundControlPoints(
  fromHole: HoleId,
  toHole: HoleId
): WireRoutePoint[] | undefined {
  const rFrom = parseRailHoleId(fromHole);
  const rTo = parseRailHoleId(toHole);
  if (rFrom?.rail === 'bot-' || rTo?.rail === 'bot-') {
    return [{ x: 0, y: -0.18, z: 0.28 }];
  }
  return undefined;
}

export interface GroundPathTrace {
  connectedToGnd: boolean;
  reachesLowerGndRail: boolean;
  pathWireIds: string[];
  pathHoles: HoleId[];
  targetDescription: string;
}

/**
 * Traces whether a terminal hole reaches Node 0 GND, collecting exact wire IDs & holes
 * along the shortest ground path for 2D/3D hover highlighting.
 */
export function traceGroundConnectionPath(
  holeId: HoleId,
  components: PlacedComponent[],
  wires: Wire[],
  splitRails = false
): GroundPathTrace {
  const conn = buildBreadboardConnectivity(components, wires, COMPONENT_LIBRARY, [], splitRails);
  const node = conn.getNodeForHole(holeId);
  if (node !== 0) {
    return {
      connectedToGnd: false,
      reachesLowerGndRail: false,
      pathWireIds: [],
      pathHoles: [],
      targetDescription: 'Not connected to GND (0 V)',
    };
  }

  const startStrip = getSplitAwareStripKey(holeId, splitRails);
  const gndSymbolStrips = new Map<string, string>();
  for (const c of components) {
    if (c.type === 'ground' && c.props.faultMode !== 'open') {
      const def = COMPONENT_LIBRARY[c.type];
      const gHole = getComponentPinHoles(c, def)['gnd'];
      if (gHole) gndSymbolStrips.set(getSplitAwareStripKey(gHole, splitRails), `${c.label} (${formatHoleLabel(gHole)})`);
    }
  }

  const isTargetLowerRail = (strip: string) =>
    strip === 'strip:rail:bot-' || strip === 'strip:rail:bot-:L' || strip === 'strip:rail:bot-:R';
  const isTargetAnyGnd = (strip: string) =>
    isTargetLowerRail(strip) ||
    strip === 'strip:rail:top-' ||
    strip === 'strip:rail:top-:L' ||
    strip === 'strip:rail:top-:R' ||
    strip.startsWith('strip:bench:bench:gnd') ||
    strip.startsWith('strip:bench:bench:psu') ||
    gndSymbolStrips.has(strip);

  // Build adjacency of strip -> { nextStrip, wire }
  const adj = new Map<string, { nextStrip: string; wire: Wire; fromHole: HoleId; toHole: HoleId }[]>();
  const addEdge = (a: string, b: string, wire: Wire, fromHole: HoleId, toHole: HoleId) => {
    const arr = adj.get(a) ?? [];
    arr.push({ nextStrip: b, wire, fromHole, toHole });
    adj.set(a, arr);
  };
  for (const w of wires) {
    const s1 = getSplitAwareStripKey(w.from, splitRails);
    const s2 = getSplitAwareStripKey(w.to, splitRails);
    if (s1 === s2) continue;
    addEdge(s1, s2, w, w.from, w.to);
    addEdge(s2, s1, w, w.to, w.from);
  }

  // BFS from startStrip; prefer reaching Lower GND Rail first, otherwise any GND terminal
  const bfs = (targetCheck: (s: string) => boolean) => {
    const visited = new Set<string>([startStrip]);
    const parent = new Map<string, { prev: string; wire?: Wire; h1: HoleId; h2: HoleId }>();
    const queue: string[] = [startStrip];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (targetCheck(curr)) {
        const wireIds: string[] = [];
        const holes: HoleId[] = [holeId];
        let walk = curr;
        while (walk !== startStrip) {
          const step = parent.get(walk);
          if (!step) break;
          if (step.wire) wireIds.push(step.wire.id);
          holes.push(step.h2, step.h1);
          walk = step.prev;
        }
        return { foundStrip: curr, wireIds: wireIds.reverse(), holes };
      }
      for (const edge of adj.get(curr) ?? []) {
        if (!visited.has(edge.nextStrip)) {
          visited.add(edge.nextStrip);
          parent.set(edge.nextStrip, {
            prev: curr,
            wire: edge.wire,
            h1: edge.fromHole,
            h2: edge.toHole,
          });
          queue.push(edge.nextStrip);
        }
      }
    }
    return null;
  };

  const lowerHit = bfs(isTargetLowerRail);
  if (lowerHit) {
    return {
      connectedToGnd: true,
      reachesLowerGndRail: true,
      pathWireIds: lowerHit.wireIds,
      pathHoles: Array.from(new Set(lowerHit.holes)),
      targetDescription: 'Connected to Lower GND Rail (− / 0 V)',
    };
  }
  const anyHit = bfs(isTargetAnyGnd);
  if (anyHit) {
    const sym = gndSymbolStrips.get(anyHit.foundStrip);
    return {
      connectedToGnd: true,
      reachesLowerGndRail: false,
      pathWireIds: anyHit.wireIds,
      pathHoles: Array.from(new Set(anyHit.holes)),
      targetDescription: sym ? `Connected to ${sym}` : 'Connected to 0 V Reference Rail',
    };
  }

  return {
    connectedToGnd: true,
    reachesLowerGndRail: false,
    pathWireIds: [],
    pathHoles: [holeId],
    targetDescription: 'On Node 0 (Common 0 V Reference)',
  };
}
