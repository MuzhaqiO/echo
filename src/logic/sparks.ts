// Spark placement. Sparks come from the run seed alone, never from the player (docs/GDD.md).
import { FIELD_HALF_H, FIELD_HALF_W, SPARK_EDGE_MARGIN, SPARK_MAX_WALK, SPARK_MIN_DISTANCE, SPARK_PLACEMENT_ATTEMPTS } from './config';
import { fieldStart, insideField, walkDistance, type FieldShape } from './fields';
import { createRng, type Rng } from './rng';
import { reviveCandidates } from './safeSpot';
import { distanceSq, type Vec } from './vec';

const REACH_X = FIELD_HALF_W - SPARK_EDGE_MARGIN;
const REACH_Y = FIELD_HALF_H - SPARK_EDGE_MARGIN;

/**
 * Next spark in a field: SPARK_EDGE_MARGIN inside its edges, SPARK_MIN_DISTANCE from `previous`
 * and (along a winding corridor) at most SPARK_MAX_WALK from it, by rejection sampling; the
 * fallback is the grid point farthest from `previous` within that walk.
 */
export function placeSparkIn(shape: FieldShape, previous: Vec, rng: Rng): Vec {
  const minSq = SPARK_MIN_DISTANCE * SPARK_MIN_DISTANCE;
  for (let attempt = 0; attempt < SPARK_PLACEMENT_ATTEMPTS; attempt++) {
    const point: Vec = { x: rng.int(-REACH_X, REACH_X), y: rng.int(-REACH_Y, REACH_Y) };
    if (insideField(shape, point.x, point.y, SPARK_EDGE_MARGIN) && distanceSq(point, previous) >= minSq && walkDistance(shape, point, previous) <= SPARK_MAX_WALK) return point;
  }
  let best = fieldStart(shape);
  let bestSq = -1;
  for (const point of reviveCandidates(shape)) {
    const d = distanceSq(point, previous);
    if (d > bestSq && walkDistance(shape, point, previous) <= SPARK_MAX_WALK) {
      best = point;
      bestSq = d;
    }
  }
  return best;
}

/** Spark position of each loop (from 1) for a seed and field. Loops can be read in any order. */
export function createSparkSequence(seed: number, shape: FieldShape = 'oval'): (loop: number) => Vec {
  const rng = createRng(seed);
  const sparks: Vec[] = [];
  let previous: Vec = fieldStart(shape);
  return (loop) => {
    if (!Number.isInteger(loop) || loop < 1) throw new RangeError(`no loop ${loop}`);
    while (sparks.length < loop) {
      previous = placeSparkIn(shape, previous, rng);
      sparks.push(previous);
    }
    // The loop above filled every index below `loop`.
    return sparks[loop - 1]!;
  };
}
