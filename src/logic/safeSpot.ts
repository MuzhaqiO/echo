// Where a shield revive puts the dot: the grid point that keeps farthest from every ghost over the next ticks.
import { ARENA_RADIUS, REVIVE_GRID_STEP, SPARK_EDGE_MARGIN } from './config';
import type { Vec } from './vec';

const REACH = ARENA_RADIUS - SPARK_EDGE_MARGIN;

/** Candidate points, row by row from the top left: a square grid inside radius REACH. */
export const REVIVE_CANDIDATES: readonly Vec[] = (() => {
  const points: Vec[] = [];
  const steps = Math.floor(REACH / REVIVE_GRID_STEP);
  for (let j = -steps; j <= steps; j++) {
    for (let i = -steps; i <= steps; i++) {
      const x = i * REVIVE_GRID_STEP;
      const y = j * REVIVE_GRID_STEP;
      // + 0 turns -0 into 0, which positions never hold elsewhere.
      if (x * x + y * y <= REACH * REACH) points.push({ x: x + 0, y: y + 0 });
    }
  }
  return points;
})();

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
export function safeSpot(paths: readonly Int32Array[], from: number, ticks: number, fallback: Vec): Vec {
  if (paths.length === 0) return fallback;
  let best = REVIVE_CANDIDATES[0] ?? fallback;
  let bestClearance = -1;
  for (const point of REVIVE_CANDIDATES) {
    const c = clearance(paths, point, from, ticks);
    if (c > bestClearance) {
      best = point;
      bestClearance = c;
    }
  }
  return best;
}
