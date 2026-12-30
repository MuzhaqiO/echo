// Where a shield revive puts the dot: the grid point that keeps farthest from every ghost over the next ticks.
import { FIELD_HALF_H, FIELD_HALF_W, REVIVE_GRID_STEP, SPARK_EDGE_MARGIN } from './config';
import { insideField, type FieldShape } from './fields';
import type { Vec } from './vec';

const candidates = new Map<FieldShape, readonly Vec[]>();

/**
 * Candidate points, row by row from the top left: a square grid at least SPARK_EDGE_MARGIN
 * inside the field's edges.
 */
export function reviveCandidates(shape: FieldShape): readonly Vec[] {
  const known = candidates.get(shape);
  if (known) return known;
  const points: Vec[] = [];
  const across = Math.floor((FIELD_HALF_W - SPARK_EDGE_MARGIN) / REVIVE_GRID_STEP);
  const down = Math.floor((FIELD_HALF_H - SPARK_EDGE_MARGIN) / REVIVE_GRID_STEP);
  for (let j = -down; j <= down; j++) {
    for (let i = -across; i <= across; i++) {
      // + 0 turns -0 into 0, which positions never hold elsewhere.
      const x = i * REVIVE_GRID_STEP + 0;
      const y = j * REVIVE_GRID_STEP + 0;
      if (insideField(shape, x, y, SPARK_EDGE_MARGIN)) points.push({ x, y });
    }
  }
  candidates.set(shape, points);
  return points;
}

/** The oval's candidates. */
export const REVIVE_CANDIDATES: readonly Vec[] = reviveCandidates('oval');

/**
 * Smallest squared distance from `point` to any ghost over ticks `from` to `from + ticks - 1`.
 * Each path holds (x, y) pairs and is replayed from the start when it runs out (tick mod length).
 */
export function clearance(paths: readonly Int32Array[], point: Vec, from: number, ticks: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const path of paths) {
    const length = path.length / 2;
    if (length === 0) continue;
    for (let t = from; t < from + ticks; t++) {
      const frame = t % length;
      const dx = point.x - (path[frame * 2] ?? 0);
      const dy = point.y - (path[frame * 2 + 1] ?? 0);
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
  }
  return best;
}

/**
 * The candidate with the largest clearance; ties go to the first candidate. Without ghosts,
 * `fallback` (the dot stays where it is).
 */
export function safeSpot(
  paths: readonly Int32Array[],
  from: number,
  ticks: number,
  fallback: Vec,
  shape: FieldShape = 'oval',
): Vec {
  if (paths.length === 0) return fallback;
  const points = reviveCandidates(shape);
  let best = points[0] ?? fallback;
  let bestClearance = -1;
  for (const point of points) {
    const c = clearance(paths, point, from, ticks);
    if (c > bestClearance) {
      best = point;
      bestClearance = c;
    }
  }
  return best;
}
