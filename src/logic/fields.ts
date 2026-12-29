// Field shapes: where a centre point may be, in integer arena units around (0, 0), and how movement
// slides along the edge. Every shape fits the square from -ARENA_RADIUS to ARENA_RADIUS.
import { ARENA_RADIUS, DOT_RADIUS } from './config';
import { clampToArena, type Vec } from './vec';

export type FieldShape = 'circle' | 'square' | 'hexagon' | 'diamond' | 'track' | 'cross';

/** Round 1 is the circle; the racetrack comes at round 3 (before any hunter), then every 6th round. */
export const FIELD_ORDER: readonly FieldShape[] = ['circle', 'square', 'track', 'hexagon', 'diamond', 'cross'];

export function fieldFor(round: number): FieldShape {
  const index = (((round - 1) % FIELD_ORDER.length) + FIELD_ORDER.length) % FIELD_ORDER.length;
  // The index is always inside the table.
  return FIELD_ORDER[index]!;
}

// Sizes in arena units.
export const SQUARE_HALF = 8_600;
export const DIAMOND_REACH = ARENA_RADIUS;
/** Flat-topped hexagon: distance from the middle to each edge (circumradius 10 000). */
export const HEX_APOTHEM = 8_660;
export const CROSS_ARM_HALF_WIDTH = 3_800;
export const CROSS_ARM_REACH = 9_600;
/** Racetrack: two half circles around (+-TRACK_HALF_STRAIGHT, 0), the lane between the radii. */
export const TRACK_HALF_STRAIGHT = 3_600;
export const TRACK_OUTER = 6_200;
export const TRACK_INNER = 2_400;

/** Where a run starts: the middle, or the middle of the top straight on the track. */
export function fieldStart(shape: FieldShape): Vec {
  return shape === 'track' ? { x: 0, y: -((TRACK_OUTER + TRACK_INNER) / 2) } : { x: 0, y: 0 };
}

/**
 * A centre at (x, y) is at least `inset` units inside the field's edges (a negative inset reaches
 * outside them). Integer math only: slanted edges use normals in thousandths.
 */
export function insideField(shape: FieldShape, x: number, y: number, inset: number): boolean {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  switch (shape) {
    case 'circle': {
      const reach = ARENA_RADIUS - inset;
      return reach >= 0 && x * x + y * y <= reach * reach;
    }
    case 'square':
      return ax <= SQUARE_HALF - inset && ay <= SQUARE_HALF - inset;
    case 'diamond':
      // Edge normal (1, 1) / sqrt 2: |x| + |y| <= reach - inset * sqrt 2.
      return 1_000 * (ax + ay) <= 1_000 * DIAMOND_REACH - 1_414 * inset;
    case 'hexagon':
      // Top and bottom edges, and four slanted edges with normal (sqrt 3 / 2, 1 / 2).
      return ay <= HEX_APOTHEM - inset && 866 * ax + 500 * ay <= 1_000 * (HEX_APOTHEM - inset);
    case 'cross': {
      const wide = ax <= CROSS_ARM_REACH - inset && ay <= CROSS_ARM_HALF_WIDTH - inset;
      const tall = ax <= CROSS_ARM_HALF_WIDTH - inset && ay <= CROSS_ARM_REACH - inset;
      return wide || tall;
    }
    case 'track': {
      const qx = Math.max(ax - TRACK_HALF_STRAIGHT, 0);
      const d = qx * qx + ay * ay;
      const outer = TRACK_OUTER - inset;
      const inner = Math.max(0, TRACK_INNER + inset);
      return outer >= 0 && d <= outer * outer && d >= inner * inner;
    }
  }
}

/**
 * Moves a centre that must stay `inset` inside the field by `move`. Blocked moves slide along
 * the edge: of the moves along each axis and each diagonal, the longest that stays inside wins
 * (ties go to the first). Fully blocked: it stays. The circle keeps its exact projection rule.
 */
export function moveInField(shape: FieldShape, from: Vec, move: Vec, inset: number = DOT_RADIUS): Vec {
  if (shape === 'circle' && inset === DOT_RADIUS) return clampToArena({ x: from.x + move.x, y: from.y + move.y });
  const full = { x: from.x + move.x, y: from.y + move.y };
  if (insideField(shape, full.x, full.y, inset)) return full;
  const along = Math.trunc((move.x + move.y) / 2) + 0;
  const across = Math.trunc((move.x - move.y) / 2) + 0;
  const slides: readonly Vec[] = [
    { x: move.x, y: 0 },
    { x: 0, y: move.y },
    { x: along, y: along },
    { x: across, y: -across },
  ];
  let best: Vec = from;
  let bestLength = 0;
  for (const slide of slides) {
    const length = slide.x * slide.x + slide.y * slide.y;
    if (length <= bestLength) continue;
    const to = { x: from.x + slide.x, y: from.y + slide.y };
    if (insideField(shape, to.x, to.y, inset)) {
      best = to;
      bestLength = length;
    }
  }
  return best;
}
