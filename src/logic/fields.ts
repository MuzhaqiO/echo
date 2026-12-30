// Field shapes: where a centre point may be, in integer arena units around (0, 0), and how movement
// slides along the edge. Every field is data (a polygon, or a corridor round a line) and fits the
// box from -FIELD_HALF_W to FIELD_HALF_W across and -FIELD_HALF_H to FIELD_HALF_H down.
import { BOSS_EVERY, DOT_RADIUS, FIELD_HALF_H, FIELD_HALF_W } from './config';
import { BLOB, RIPPLE, SERPENTINE, SNAKE } from './fieldTables';
import type { Vec } from './vec';

export type FieldShape = 'oval' | 'rect' | 'blob' | 'hexagon' | 'diamond' | 'snake' | 'cross' | 'ripple' | 'serpentine';

/** A field: a closed polygon, or every point within `half` of a line (a corridor with round ends). */
export type FieldDef =
  | { readonly kind: 'poly'; readonly points: readonly Vec[]; readonly start: Vec }
  | { readonly kind: 'path'; readonly points: readonly Vec[]; readonly half: number; readonly start: Vec };

/**
 * Round 1 is the oval; the shapes cycle from there. The first winding corridor (6) comes after the
 * hunter's first round (5) alone; pads start on the cross (7).
 */
export const FIELD_ORDER: readonly FieldShape[] = ['oval', 'rect', 'blob', 'hexagon', 'diamond', 'snake', 'cross', 'ripple', 'serpentine'];

/** Boss rounds have their own field, one per twist in BOSS_ORDER (src/logic/boss.ts): drift, shrink, rush. */
export const BOSS_FIELDS: readonly FieldShape[] = ['oval', 'rect', 'cross', 'blob', 'hexagon'];

export function fieldFor(round: number): FieldShape {
  if (Number.isInteger(round) && round >= BOSS_EVERY && round % BOSS_EVERY === 0) {
    // The index is always inside the table.
    return BOSS_FIELDS[(round / BOSS_EVERY - 1) % BOSS_FIELDS.length]!;
  }
  const index = (((round - 1) % FIELD_ORDER.length) + FIELD_ORDER.length) % FIELD_ORDER.length;
  // The index is always inside the table.
  return FIELD_ORDER[index]!;
}

const MIDDLE: Vec = { x: 0, y: 0 };
const box = (w: number, h: number): Vec[] => [
  { x: -w, y: -h },
  { x: w, y: -h },
  { x: w, y: h },
  { x: -w, y: h },
];

/** Every field, by name. */
export const FIELDS: Record<FieldShape, FieldDef> = {
  // A capsule: everything within FIELD_HALF_H of a line across the middle.
  oval: {
    kind: 'path',
    points: [
      { x: -(FIELD_HALF_W - FIELD_HALF_H), y: 0 },
      { x: FIELD_HALF_W - FIELD_HALF_H, y: 0 },
    ],
    half: FIELD_HALF_H,
    start: MIDDLE,
  },
  rect: { kind: 'poly', points: box(16_400, 9_200), start: MIDDLE },
  // Wavy edges (src/logic/fieldTables.ts, from scripts/gen-fields.mjs).
  blob: { kind: 'poly', points: BLOB, start: MIDDLE },
  ripple: { kind: 'poly', points: RIPPLE, start: MIDDLE },
  // Winding corridors.
  snake: { kind: 'path', points: SNAKE, half: 2_600, start: MIDDLE },
  serpentine: { kind: 'path', points: SERPENTINE, half: 2_200, start: MIDDLE },
  hexagon: {
    kind: 'poly',
    points: [
      { x: -12_000, y: -9_200 },
      { x: 12_000, y: -9_200 },
      { x: FIELD_HALF_W, y: 0 },
      { x: 12_000, y: 9_200 },
      { x: -12_000, y: 9_200 },
      { x: -FIELD_HALF_W, y: 0 },
    ],
    start: MIDDLE,
  },
  diamond: {
    kind: 'poly',
    points: [
      { x: 0, y: -FIELD_HALF_H },
      { x: FIELD_HALF_W, y: 0 },
      { x: 0, y: FIELD_HALF_H },
      { x: -FIELD_HALF_W, y: 0 },
    ],
    start: MIDDLE,
  },
  // A long arm across and a short one down.
  cross: {
    kind: 'poly',
    points: [
      { x: -4_200, y: -9_600 },
      { x: 4_200, y: -9_600 },
      { x: 4_200, y: -3_800 },
      { x: 16_600, y: -3_800 },
      { x: 16_600, y: 3_800 },
      { x: 4_200, y: 3_800 },
      { x: 4_200, y: 9_600 },
      { x: -4_200, y: 9_600 },
      { x: -4_200, y: 3_800 },
      { x: -16_600, y: 3_800 },
      { x: -16_600, y: -3_800 },
      { x: -4_200, y: -3_800 },
    ],
    start: MIDDLE,
  },
};

/** Where a run starts. */
/** A path field that bends (the snake, the serpentine): more than a straight corridor. */
export function isWinding(shape: FieldShape): boolean {
  const field = FIELDS[shape];
  return field.kind === 'path' && field.points.length >= 3;
}

export function fieldStart(shape: FieldShape): Vec {
  return FIELDS[shape].start;
}

/** How far along a corridor's line the point nearest to `p` is (in units from its first point). */
export function alongPath(points: readonly Vec[], p: Vec): number {
  let best = Infinity;
  let at = 0;
  let walked = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    // Both indexes are inside the list.
    const a = points[i]!;
    const b = points[i + 1]!;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const length = Math.sqrt(ex * ex + ey * ey);
    const lengthSq = ex * ex + ey * ey;
    let t = lengthSq === 0 ? 0 : ((p.x - a.x) * ex + (p.y - a.y) * ey) / lengthSq;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = p.x - (a.x + t * ex);
    const dy = p.y - (a.y + t * ey);
    const d = dx * dx + dy * dy;
    if (d < best) {
      best = d;
      at = walked + t * length;
    }
    walked += length;
  }
  return at;
}

/**
 * How far apart two points are along a winding corridor (along its line); for any other field,
 * the straight distance.
 */
export function walkDistance(shape: FieldShape, a: Vec, b: Vec): number {
  const field = FIELDS[shape];
  if (field.kind !== 'path' || field.points.length < 3) return Math.hypot(a.x - b.x, a.y - b.y);
  return Math.abs(alongPath(field.points, a) - alongPath(field.points, b));
}

/** Squared distance from (x, y) to the segment a-b (plain IEEE math: the same on every run). */
function segmentDistanceSq(x: number, y: number, a: Vec, b: Vec): number {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const lengthSq = ex * ex + ey * ey;
  let t = lengthSq === 0 ? 0 : ((x - a.x) * ex + (y - a.y) * ey) / lengthSq;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - (a.x + t * ex);
  const dy = y - (a.y + t * ey);
  return dx * dx + dy * dy;
}

/** Squared distance from (x, y) to the nearest edge of a closed polygon, or to an open line. */
export function edgeDistanceSq(points: readonly Vec[], x: number, y: number, closed: boolean): number {
  const n = points.length;
  const first = points[0];
  if (n === 1 && first) return (x - first.x) ** 2 + (y - first.y) ** 2;
  let best = Infinity;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    // Both indexes are inside the list.
    const d = segmentDistanceSq(x, y, points[i]!, points[(i + 1) % n]!);
    if (d < best) best = d;
  }
  return best;
}

/** Even-odd rule: a ray to the right crosses the polygon's edges an odd number of times. */
function insidePolygon(points: readonly Vec[], x: number, y: number): boolean {
  let inside = false;
  const n = points.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    // Both indexes are inside the list.
    const a = points[i]!;
    const b = points[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * A centre at (x, y) is at least `inset` units inside the field's edges (a negative inset reaches
 * that far outside them).
 */
export function insideField(shape: FieldShape, x: number, y: number, inset: number): boolean {
  if (Math.abs(x) > FIELD_HALF_W - inset || Math.abs(y) > FIELD_HALF_H - inset) return false;
  const field = FIELDS[shape];
  if (field.kind === 'path') {
    const reach = field.half - inset;
    return reach >= 0 && edgeDistanceSq(field.points, x, y, false) <= reach * reach;
  }
  const inside = insidePolygon(field.points, x, y);
  if (inset === 0) return inside;
  const d = edgeDistanceSq(field.points, x, y, true);
  return inset > 0 ? inside && d >= inset * inset : inside || d <= inset * inset;
}

/**
 * Moves a centre that must stay `inset` inside the field by `move`. Blocked moves slide along
 * the edge: of the moves along each axis and each diagonal, the longest that stays inside wins
 * (ties go to the first). Fully blocked: it stays.
 */
export function moveInField(shape: FieldShape, from: Vec, move: Vec, inset: number = DOT_RADIUS): Vec {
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
