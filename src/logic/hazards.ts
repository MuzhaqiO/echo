// Field hazards from later rounds: speed pads, mud, portal pairs, spinning bars, ice and wind, placed by hand per shape.
import {
  BAR_HALF_LENGTH,
  BAR_HALF_WIDTH,
  BAR_TURN_TICKS,
  HAZARDS_FROM,
  ICE_KEEP,
  ICE_RADIUS,
  MUD_RADIUS,
  MUD_SPEED,
  PAD_MAX_SPEED,
  PAD_PUSH,
  PAD_RADIUS,
  PORTAL_RADIUS,
  SPEED_CAP,
  WIND_PUSH,
  WIND_RADIUS,
} from './config';
import { TURN, TURN_SCALE, TURN_STEPS } from './fieldTables';
import { isWinding, type FieldShape } from './fields';
import { limitLength, type Vec } from './vec';

export type Hazard =
  /** A pad pushes by `push` (units a tick) whatever is on it. */
  | { readonly kind: 'pad'; readonly x: number; readonly y: number; readonly r: number; readonly push: Vec }
  | { readonly kind: 'mud'; readonly x: number; readonly y: number; readonly r: number }
  /** One end of a portal pair: stepping in comes out at `to`. `pair` tells the pairs apart. */
  | { readonly kind: 'portal'; readonly x: number; readonly y: number; readonly r: number; readonly to: Vec; readonly pair: number }
  /**
   * A bar `r` long each way from its pivot (x, y) and `w` thick each side, turning once every
   * `period` ticks of run time from step `phase`. It pushes the dot aside; it never kills.
   */
  | { readonly kind: 'bar'; readonly x: number; readonly y: number; readonly r: number; readonly w: number; readonly period: number; readonly phase: number }
  /** Ice: on it you keep most of your last move, so you slide a little. */
  | { readonly kind: 'ice'; readonly x: number; readonly y: number; readonly r: number }
  /** Wind: a soft steady push `push` a tick, never more than walking can beat. */
  | { readonly kind: 'wind'; readonly x: number; readonly y: number; readonly r: number; readonly push: Vec };

export type BarHazard = Extract<Hazard, { kind: 'bar' }>;

interface Layout {
  readonly pads: readonly Vec[];
  readonly mud: readonly Vec[];
  readonly portals: readonly (readonly [Vec, Vec])[];
  /** Spinning bars' pivots (none on the narrow fields). */
  readonly bars: readonly Vec[];
  /** Ice patches and wind zones (none on the narrow fields). */
  readonly ice: readonly Vec[];
  readonly wind: readonly Vec[];
}

const v = (x: number, y: number): Vec => ({ x, y });

/** The wide box shapes share one layout; the hexagon has it mirrored, so they differ. */
const WIDE: Layout = {
  pads: [v(-9_000, -4_500), v(9_000, 4_500)],
  mud: [v(9_000, -4_500), v(-9_000, 4_500)],
  portals: [[v(-13_500, 0), v(13_500, 0)]],
  bars: [v(0, -5_000)],
  ice: [v(0, 5_200)],
  wind: [v(-4_800, 0)],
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
    bars: [v(0, -4_200)],
    ice: [v(0, 4_300)],
    wind: [v(3_600, 0)],
  },
  blob: WIDE,
  ripple: mirror(WIDE),
  // On the corridor's line: pads and mud on the bends' sides, portals near its ends.
  snake: {
    pads: [v(-9_000, -2_683), v(9_000, 2_683)],
    mud: [v(-3_500, -3_220), v(3_500, 3_220)],
    portals: [[v(-13_000, 1_312), v(13_000, -1_312)]],
    bars: [],
    ice: [],
    wind: [],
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
    bars: [],
    ice: [],
    wind: [],
  },
  // Along the arms.
  cross: {
    pads: [v(-10_000, 0), v(0, -6_500)],
    mud: [v(10_000, 0), v(0, 6_500)],
    portals: [[v(-14_500, 0), v(14_500, 0)]],
    bars: [],
    ice: [],
    wind: [],
  },
};

/** The layout flipped top to bottom. */
function mirror(layout: Layout): Layout {
  const flip = (p: Vec): Vec => ({ x: p.x, y: -p.y + 0 });
  return {
    pads: layout.pads.map(flip),
    mud: layout.mud.map(flip),
    portals: layout.portals.map(([a, b]) => [flip(a), flip(b)] as const),
    bars: layout.bars.map(flip),
    ice: layout.ice.map(flip),
    wind: layout.wind.map(flip),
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
  const [padsFrom = Infinity, mudFrom = Infinity, portalsFrom = Infinity, barsFrom = Infinity, iceFrom = Infinity, windFrom = Infinity] = HAZARDS_FROM;
  const out: Hazard[] = [];
  if (round >= padsFrom) layout.pads.forEach((p, i) => out.push({ kind: 'pad', x: p.x, y: p.y, r: PAD_RADIUS, push: padPush(round, i) }));
  if (round >= mudFrom) for (const p of layout.mud) out.push({ kind: 'mud', x: p.x, y: p.y, r: MUD_RADIUS });
  if (round >= portalsFrom || isWinding(shape)) {
    layout.portals.forEach(([a, b], pair) => {
      out.push({ kind: 'portal', x: a.x, y: a.y, r: PORTAL_RADIUS, to: b, pair });
      out.push({ kind: 'portal', x: b.x, y: b.y, r: PORTAL_RADIUS, to: a, pair });
    });
  }
  if (round >= barsFrom) {
    layout.bars.forEach((p, i) =>
      out.push({ kind: 'bar', x: p.x, y: p.y, r: BAR_HALF_LENGTH, w: BAR_HALF_WIDTH, period: BAR_TURN_TICKS, phase: (round * 37 + i * 101) % TURN_STEPS }),
    );
  }
  if (round >= iceFrom) for (const p of layout.ice) out.push({ kind: 'ice', x: p.x, y: p.y, r: ICE_RADIUS });
  if (round >= windFrom) layout.wind.forEach((p, i) => out.push({ kind: 'wind', x: p.x, y: p.y, r: WIND_RADIUS, push: windPush(round, i) }));
  return out;
}

/** The way a round's `index`-th wind blows: like a pad's, from its own hash. */
export function windPush(round: number, index: number): Vec {
  const way = padPush(round + 1_000, index + 7);
  return { x: Math.trunc((way.x * WIND_PUSH) / PAD_PUSH) + 0, y: Math.trunc((way.y * WIND_PUSH) / PAD_PUSH) + 0 };
}

/** Whether `p` is on ice. */
export function onIce(hazards: readonly Hazard[], p: Vec): boolean {
  return hazards.length > 0 && hazardAt(hazards, p)?.kind === 'ice';
}

/** One tick on ice: ICE_KEEP of the last move `slide` carries on, the rest is the new move. */
export function iceMove(slide: Vec, move: Vec): Vec {
  const [keep, of] = ICE_KEEP;
  return {
    x: Math.trunc((slide.x * keep + move.x * (of - keep)) / of) + 0,
    y: Math.trunc((slide.y * keep + move.y * (of - keep)) / of) + 0,
  };
}

/** A bar's two ends at run time `time` (integer table, no trigonometry at run time). */
export function barEnds(h: BarHazard, time: number): readonly [Vec, Vec] {
  const step = (h.phase + Math.floor((Math.max(0, time) * TURN_STEPS) / h.period)) % TURN_STEPS;
  const turn = TURN[step] ?? { x: TURN_SCALE, y: 0 };
  const dx = Math.trunc((turn.x * h.r) / TURN_SCALE);
  const dy = Math.trunc((turn.y * h.r) / TURN_SCALE);
  return [
    { x: h.x - dx + 0, y: h.y - dy + 0 },
    { x: h.x + dx + 0, y: h.y + dy + 0 },
  ];
}

/**
 * The move that takes a body of `radius` at `at` clear of every bar at run time `time`: straight
 * out from the bar's nearest point (sideways when it sits on the bar's line). Null when clear.
 */
export function barPush(hazards: readonly Hazard[], at: Vec, time: number, radius: number): Vec | null {
  let x = 0;
  let y = 0;
  for (const h of hazards) {
    if (h.kind !== 'bar') continue;
    const need = h.w + radius;
    if ((at.x - h.x) ** 2 + (at.y - h.y) ** 2 > (h.r + need) ** 2) continue;
    const [a, b] = barEnds(h, time);
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSq = abx * abx + aby * aby;
    const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((at.x - a.x) * abx + (at.y - a.y) * aby) / lengthSq));
    const dx = at.x - (a.x + abx * t);
    const dy = at.y - (a.y + aby * t);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= need) continue;
    const length = Math.sqrt(lengthSq) || 1;
    const [ux, uy] = d > 0 ? [dx / d, dy / d] : [-aby / length, abx / length];
    x += Math.trunc(ux * (need - d + 1));
    y += Math.trunc(uy * (need - d + 1));
  }
  return x === 0 && y === 0 ? null : { x: x + 0, y: y + 0 };
}

/** Whether `p` is within `margin` of where a bar sweeps. */
export function nearBar(hazards: readonly Hazard[], p: Vec, margin: number): boolean {
  return hazards.some((h) => h.kind === 'bar' && (p.x - h.x) ** 2 + (p.y - h.y) ** 2 <= (h.r + h.w + margin) ** 2);
}

/** The first hazard whose zone holds the point `p` (bars, which move, have none). */
export function hazardAt(hazards: readonly Hazard[], p: Vec): Hazard | null {
  for (const h of hazards) {
    if (h.kind === 'bar') continue;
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
  if (!h || h.kind === 'portal' || h.kind === 'ice') return move;
  // Wind adds its push, but never past top speed: against it you are only slowed.
  if (h.kind === 'wind') return limitLength({ x: move.x + h.push.x, y: move.y + h.push.y }, SPEED_CAP);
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
