// Spark placement. Sparks come from the run seed alone, never from the player (docs/GDD.md).
import { ARENA_RADIUS, SPARK_EDGE_MARGIN, SPARK_MIN_DISTANCE, SPARK_PLACEMENT_ATTEMPTS, START_X, START_Y } from './config';
import { createRng, type Rng } from './rng';
import { distanceSq, type Vec } from './vec';

const MAX_RADIUS = ARENA_RADIUS - SPARK_EDGE_MARGIN;

/** The point at MAX_RADIUS on the far side of the middle from `previous`. */
function oppositeOf(previous: Vec): Vec {
  const lenSq = previous.x * previous.x + previous.y * previous.y;
  if (lenSq === 0) return { x: MAX_RADIUS, y: 0 };
  const len = Math.floor(Math.sqrt(lenSq));
  // "+ 0" turns -0 into 0.
  let x = Math.trunc((-previous.x * MAX_RADIUS) / len) + 0;
  let y = Math.trunc((-previous.y * MAX_RADIUS) / len) + 0;
  while (x * x + y * y > MAX_RADIUS * MAX_RADIUS) {
    if (Math.abs(x) >= Math.abs(y)) x -= x > 0 ? 1 : -1;
    else y -= y > 0 ? 1 : -1;
  }
  return { x, y };
}

/** Next spark after `previous`, by rejection sampling with a fixed fallback. */
export function placeSpark(previous: Vec, rng: Rng): Vec {
  for (let attempt = 0; attempt < SPARK_PLACEMENT_ATTEMPTS; attempt++) {
    const point: Vec = { x: rng.int(-MAX_RADIUS, MAX_RADIUS), y: rng.int(-MAX_RADIUS, MAX_RADIUS) };
    const inside = point.x * point.x + point.y * point.y <= MAX_RADIUS * MAX_RADIUS;
    if (inside && distanceSq(point, previous) >= SPARK_MIN_DISTANCE * SPARK_MIN_DISTANCE) return point;
  }
  return oppositeOf(previous);
}

/** Spark position of each round (from 1) for a seed. Rounds can be read in any order. */
export function createSparkSequence(seed: number): (round: number) => Vec {
  const rng = createRng(seed);
  const sparks: Vec[] = [];
  let previous: Vec = { x: START_X, y: START_Y };
  return (round) => {
    if (!Number.isInteger(round) || round < 1) throw new RangeError(`no round ${round}`);
    while (sparks.length < round) {
      previous = placeSpark(previous, rng);
      sparks.push(previous);
    }
    // The loop above filled every index below `round`.
    return sparks[round - 1]!;
  };
}
