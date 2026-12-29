// Field hazards from later rounds: speed pads, mud and portal pairs, placed by hand per shape.
import { HAZARDS_FROM, MUD_SPEED, PAD_SPEED, PORTAL_RADIUS, PAD_RADIUS, MUD_RADIUS } from './config';
import type { FieldShape } from './fields';
import type { Vec } from './vec';

export type Hazard =
  | { readonly kind: 'pad' | 'mud'; readonly x: number; readonly y: number; readonly r: number }
  /** One end of a portal pair: stepping in comes out at `to`. `pair` tells the pairs apart. */
  | { readonly kind: 'portal'; readonly x: number; readonly y: number; readonly r: number; readonly to: Vec; readonly pair: number };

interface Layout {
  readonly pads: readonly Vec[];
  readonly mud: readonly Vec[];
  readonly portals: readonly (readonly [Vec, Vec])[];
}

/** The convex shapes share one layout, a quarter turn further per shape so they differ. */
const CONVEX: Layout = {
  pads: [
    { x: -4_200, y: -2_600 },
    { x: 4_200, y: 2_600 },
  ],
  mud: [
    { x: 3_600, y: -3_400 },
    { x: -3_600, y: 3_400 },
  ],
  portals: [
    [
      { x: 0, y: -5_200 },
      { x: 0, y: 5_200 },
    ],
  ],
};

const LAYOUTS: Record<FieldShape, Layout> = {
  circle: CONVEX,
  square: turn(CONVEX, 1),
  hexagon: turn(CONVEX, 2),
  diamond: turn(CONVEX, 3),
  cross: {
    pads: [
      { x: 0, y: -6_000 },
      { x: 6_000, y: 0 },
    ],
    mud: [
      { x: 0, y: 6_000 },
      { x: -6_000, y: 0 },
    ],
    portals: [
      [
        { x: -8_200, y: 2_000 },
        { x: 8_200, y: -2_000 },
      ],
    ],
  },
  // Pads on the straights, mud on the bends, a portal across the infield.
  track: {
    pads: [
      { x: -2_200, y: -4_300 },
      { x: 2_200, y: 4_300 },
    ],
    mud: [
      { x: 7_900, y: 0 },
      { x: -7_900, y: 0 },
    ],
    portals: [
      [
        { x: 6_640, y: -3_040 },
        { x: -6_640, y: 3_040 },
      ],
    ],
  },
};

/** The layout turned by `quarters` quarter turns (exact on integers). */
function turn(layout: Layout, quarters: number): Layout {
  const rotate = (v: Vec): Vec => {
    let { x, y } = v;
    for (let i = 0; i < quarters; i++) [x, y] = [-y + 0, x];
    return { x, y };
  };
  return {
    pads: layout.pads.map(rotate),
    mud: layout.mud.map(rotate),
    portals: layout.portals.map(([a, b]) => [rotate(a), rotate(b)] as const),
  };
}

/** The hazards of a round on its field: pads from HAZARDS_FROM[0], mud from [1], portals from [2]. */
export function hazardsFor(round: number, shape: FieldShape): Hazard[] {
  const layout = LAYOUTS[shape];
  const [padsFrom = Infinity, mudFrom = Infinity, portalsFrom = Infinity] = HAZARDS_FROM;
  const out: Hazard[] = [];
  if (round >= padsFrom) for (const p of layout.pads) out.push({ kind: 'pad', x: p.x, y: p.y, r: PAD_RADIUS });
  if (round >= mudFrom) for (const p of layout.mud) out.push({ kind: 'mud', x: p.x, y: p.y, r: MUD_RADIUS });
  if (round >= portalsFrom) {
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

/** One tick of movement `move` started at `at`: faster on a pad, slower in mud. Integer math. */
export function hazardMove(hazards: readonly Hazard[], at: Vec, move: Vec): Vec {
  const h = hazards.length === 0 ? null : hazardAt(hazards, at);
  if (!h || h.kind === 'portal') return move;
  const [num, den] = h.kind === 'pad' ? PAD_SPEED : MUD_SPEED;
  return { x: Math.trunc((move.x * num) / den) + 0, y: Math.trunc((move.y * num) / den) + 0 };
}

/** A speed scaled like hazardMove, for the hunter. */
export function hazardSpeed(hazards: readonly Hazard[], at: Vec, speed: number): number {
  const h = hazards.length === 0 ? null : hazardAt(hazards, at);
  if (!h || h.kind === 'portal') return speed;
  const [num, den] = h.kind === 'pad' ? PAD_SPEED : MUD_SPEED;
  return Math.trunc((speed * num) / den);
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
