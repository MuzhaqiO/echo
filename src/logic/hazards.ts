// Field hazards from later rounds: speed pads, mud and portal pairs, placed by hand per shape.
import { HAZARDS_FROM, MUD_RADIUS, MUD_SPEED, PAD_MAX_SPEED, PAD_PUSH, PAD_RADIUS, PORTAL_RADIUS } from './config';
import { isWinding, type FieldShape } from './fields';
import { limitLength, type Vec } from './vec';

export type Hazard =
  /** A pad pushes by `push` (units a tick) whatever is on it. */
  | { readonly kind: 'pad'; readonly x: number; readonly y: number; readonly r: number; readonly push: Vec }
  | { readonly kind: 'mud'; readonly x: number; readonly y: number; readonly r: number }
  /** One end of a portal pair: stepping in comes out at `to`. `pair` tells the pairs apart. */
  | { readonly kind: 'portal'; readonly x: number; readonly y: number; readonly r: number; readonly to: Vec; readonly pair: number };

interface Layout {
  readonly pads: readonly Vec[];
  readonly mud: readonly Vec[];
  readonly portals: readonly (readonly [Vec, Vec])[];
}

const v = (x: number, y: number): Vec => ({ x, y });

/** The wide box shapes share one layout; the hexagon has it mirrored, so they differ. */
const WIDE: Layout = {
  pads: [v(-9_000, -4_500), v(9_000, 4_500)],
  mud: [v(9_000, -4_500), v(-9_000, 4_500)],
  portals: [[v(-13_500, 0), v(13_500, 0)]],
};

const LAYOUTS: Record<FieldShape, Layout> = {
  oval: WIDE,
  rect: WIDE,
  hexagon: mirror(WIDE),
  // Pulled in: the diamond narrows toward its corners.
  diamond: {
    pads: [v(-6_000, -3_000), v(6_000, 3_000)],
    mud: [v(6_000, -3_000), v(-6_000, 3_000)],
    portals: [[v(-12_000, 0), v(12_000, 0)]],
  },
  blob: WIDE,
  ripple: mirror(WIDE),
  // On the corridor's line: pads and mud on the bends' sides, portals near its ends.
  snake: {
    pads: [v(-9_000, -2_683), v(9_000, 2_683)],
    mud: [v(-3_500, -3_220), v(3_500, 3_220)],
    portals: [[v(-13_000, 1_312), v(13_000, -1_312)]],
  },
  // On the top and bottom lanes (the middle one, where you start, has only portals). The path is
  // long, so it has three portal pairs: end to end, and the middle lane to each of the others.
  serpentine: {
    pads: [v(-4_500, -6_400), v(4_500, 6_400)],
    mud: [v(5_500, -6_400), v(-5_500, 6_400)],
    portals: [
      [v(-10_500, -6_400), v(10_500, 6_400)],
      [v(-8_000, 0), v(1_000, -6_400)],
      [v(8_000, 0), v(-1_000, 6_400)],
    ],
  },
  // Along the arms.
  cross: {
    pads: [v(-10_000, 0), v(0, -6_500)],
    mud: [v(10_000, 0), v(0, 6_500)],
    portals: [[v(-14_500, 0), v(14_500, 0)]],
  },
};

/** The layout flipped top to bottom. */
function mirror(layout: Layout): Layout {
  const flip = (p: Vec): Vec => ({ x: p.x, y: -p.y + 0 });
  return {
    pads: layout.pads.map(flip),
    mud: layout.mud.map(flip),
    portals: layout.portals.map(([a, b]) => [flip(a), flip(b)] as const),
  };
}

const DIAGONAL = Math.round(PAD_PUSH * 0.7071);
/** The eight ways a pad can push, as integers. */
export const PAD_PUSHES: readonly Vec[] = [
  { x: PAD_PUSH, y: 0 },
  { x: DIAGONAL, y: DIAGONAL },
  { x: 0, y: PAD_PUSH },
  { x: -DIAGONAL, y: DIAGONAL },
  { x: -PAD_PUSH, y: 0 },
  { x: -DIAGONAL, y: -DIAGONAL },
  { x: 0, y: -PAD_PUSH },
  { x: DIAGONAL, y: -DIAGONAL },
];

/** The way a round's `index`-th pad pushes: a hash of both, so it looks random but is the same every try. */
export function padPush(round: number, index: number): Vec {
  let h = Math.imul(round ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return PAD_PUSHES[h % PAD_PUSHES.length] ?? { x: PAD_PUSH, y: 0 };
}

/**
 * The hazards of a round on its field: pads from HAZARDS_FROM[0], mud from [1], portals from [2].
 * Winding fields are long to walk, so they have their portals from the first round.
 */
export function hazardsFor(round: number, shape: FieldShape): Hazard[] {
  const layout = LAYOUTS[shape];
  const [padsFrom = Infinity, mudFrom = Infinity, portalsFrom = Infinity] = HAZARDS_FROM;
  const out: Hazard[] = [];
  if (round >= padsFrom) layout.pads.forEach((p, i) => out.push({ kind: 'pad', x: p.x, y: p.y, r: PAD_RADIUS, push: padPush(round, i) }));
  if (round >= mudFrom) for (const p of layout.mud) out.push({ kind: 'mud', x: p.x, y: p.y, r: MUD_RADIUS });
  if (round >= portalsFrom || isWinding(shape)) {
    layout.portals.forEach(([a, b], pair) => {
      out.push({ kind: 'portal', x: a.x, y: a.y, r: PORTAL_RADIUS, to: b, pair });
      out.push({ kind: 'portal', x: b.x, y: b.y, r: PORTAL_RADIUS, to: a, pair });
    });
  }
  return out;
}

/** The first hazard whose zone holds the point `p`. */
export function hazardAt(hazards: readonly Hazard[], p: Vec): Hazard | null {
  for (const h of hazards) {
    const dx = p.x - h.x;
    const dy = p.y - h.y;
    if (dx * dx + dy * dy <= h.r * h.r) return h;
  }
  return null;
}

/**
 * One tick of movement `move` started at `at`: a pad adds its push (so going against it is pushed
 * back, going with it is fast, up to PAD_MAX_SPEED); mud slows it. Integer math.
 */
export function hazardMove(hazards: readonly Hazard[], at: Vec, move: Vec): Vec {
  const h = hazards.length === 0 ? null : hazardAt(hazards, at);
  if (!h || h.kind === 'portal') return move;
  if (h.kind === 'pad') return limitLength({ x: move.x + h.push.x, y: move.y + h.push.y }, PAD_MAX_SPEED);
  const [num, den] = MUD_SPEED;
  return { x: Math.trunc((move.x * num) / den) + 0, y: Math.trunc((move.y * num) / den) + 0 };
}

/** The hunter's speed at `at`: slower in mud (pads push it instead, with hazardMove). */
export function hazardSpeed(hazards: readonly Hazard[], at: Vec, speed: number): number {
  const h = hazards.length === 0 ? null : hazardAt(hazards, at);
  if (h?.kind !== 'mud') return speed;
  const [num, den] = MUD_SPEED;
  return Math.trunc((speed * num) / den);
}

/** The push of the pad under `at`, if any. */
export function padPushAt(hazards: readonly Hazard[], at: Vec): Vec | null {
  const h = hazards.length === 0 ? null : hazardAt(hazards, at);
  return h?.kind === 'pad' ? h.push : null;
}

/**
 * A star kept clear of the portals, so it can always be reached: one too close is pushed straight
 * out from the portal's centre (through it, to the far side, when that would leave the field).
 */
export function clearOfPortals(hazards: readonly Hazard[], spark: Vec, keep: number, inField: (p: Vec) => boolean): Vec {
  let out = spark;
  for (const h of hazards) {
    if (h.kind !== 'portal') continue;
    const need = h.r + keep;
    const dx = out.x - h.x;
    const dy = out.y - h.y;
    const lengthSq = dx * dx + dy * dy;
    if (lengthSq >= need * need) continue;
    const length = Math.sqrt(lengthSq);
    const [ux, uy] = length === 0 ? [1, 0] : [dx / length, dy / length];
    const away = { x: Math.trunc(h.x + ux * need), y: Math.trunc(h.y + uy * need) };
    out = inField(away) ? away : { x: Math.trunc(h.x - ux * need), y: Math.trunc(h.y - uy * need) };
  }
  return out;
}
