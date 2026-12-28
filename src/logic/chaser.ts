// The chasing ghost: which one, how fast, and one step toward the player.
import { CHASER_FASTER_AT, CHASER_SPEED_PERCENT, DOT_RADIUS, SPEED_CAP } from './config';
import { insideField, moveInField, TRACK_HALF_STRAIGHT, TRACK_INNER, TRACK_OUTER, type FieldShape } from './fields';
import { createRng } from './rng';
import { distanceSq, limitLength, type Vec } from './vec';

/** Salt so the chaser pick does not follow the spark sequence of the same seed. */
const PICK_SALT = 0x5eed_c4a5;

/** Which of the first `ghosts` ghosts chases, for a run seed. */
export function pickChaser(seed: number, ghosts: number): number {
  return createRng((seed ^ PICK_SALT) >>> 0).int(0, ghosts - 1);
}

/** Units per tick the chaser moves with `ghosts` ghosts on the field. */
export function chaserSpeed(ghosts: number): number {
  const [slow, mid, fast] = CHASER_SPEED_PERCENT;
  const [midAt, fastAt] = CHASER_FASTER_AT;
  const percent = ghosts >= fastAt ? fast : ghosts >= midAt ? mid : slow;
  return Math.trunc((SPEED_CAP * percent) / 100);
}

const LANE = (TRACK_OUTER + TRACK_INNER) / 2;
/** LANE x sqrt(2) / 2, rounded. */
const LANE_DIAGONAL = 3_041;
const H = TRACK_HALF_STRAIGHT;

/** The racetrack lane's middle line, clockwise on screen from the top left, 45 degrees apart on the bends. */
export const TRACK_WAYPOINTS: readonly Vec[] = [
  { x: -H, y: -LANE },
  { x: H, y: -LANE },
  { x: H + LANE_DIAGONAL, y: -LANE_DIAGONAL },
  { x: H + LANE, y: 0 },
  { x: H + LANE_DIAGONAL, y: LANE_DIAGONAL },
  { x: H, y: LANE },
  { x: -H, y: LANE },
  { x: -H - LANE_DIAGONAL, y: LANE_DIAGONAL },
  { x: -H - LANE, y: 0 },
  { x: -H - LANE_DIAGONAL, y: -LANE_DIAGONAL },
];

const SIGHT_SAMPLES = 12;

/** The straight line from `a` to `b` stays on the field (checked at a few points along it). */
export function inSight(shape: FieldShape, a: Vec, b: Vec): boolean {
  for (let k = 1; k < SIGHT_SAMPLES; k++) {
    const x = a.x + Math.trunc(((b.x - a.x) * k) / SIGHT_SAMPLES);
    const y = a.y + Math.trunc(((b.y - a.y) * k) / SIGHT_SAMPLES);
    if (!insideField(shape, x, y, DOT_RADIUS / 2)) return false;
  }
  return true;
}

function nearestWaypoint(p: Vec): number {
  let best = 0;
  let bestSq = Infinity;
  TRACK_WAYPOINTS.forEach((w, i) => {
    const d = distanceSq(p, w);
    if (d < bestSq) {
      best = i;
      bestSq = d;
    }
  });
  return best;
}

/**
 * Where the chaser heads: straight for the target when it can see it; on the racetrack, when the
 * infield is in the way, the next waypoint around the shorter way.
 */
export function chaseTarget(shape: FieldShape, from: Vec, target: Vec): Vec {
  if (shape !== 'track' || inSight(shape, from, target)) return target;
  const n = TRACK_WAYPOINTS.length;
  const here = nearestWaypoint(from);
  const forward = (nearestWaypoint(target) - here + n) % n;
  if (forward === 0) return target;
  const next = forward <= n / 2 ? (here + 1) % n : (here + n - 1) % n;
  // The index is below the length.
  return TRACK_WAYPOINTS[next]!;
}

/**
 * One step from `from` toward `target` (round the infield on the track), at most `speed` long, sliding along the field's
 * edges. When the edge blocks it fully, it tries a quarter turn left, then right, so it does not
 * stick on the racetrack's infield.
 */
export function chaseStep(shape: FieldShape, from: Vec, target: Vec, speed: number): Vec {
  const aim = chaseTarget(shape, from, target);
  const toward = limitLength({ x: aim.x - from.x, y: aim.y - from.y }, speed);
  const moved = moveInField(shape, from, toward, DOT_RADIUS);
  if (moved.x !== from.x || moved.y !== from.y || (toward.x === 0 && toward.y === 0)) return moved;
  for (const turn of [{ x: -toward.y, y: toward.x }, { x: toward.y, y: -toward.x }]) {
    const sideways = moveInField(shape, from, turn, DOT_RADIUS);
    if (sideways.x !== from.x || sideways.y !== from.y) return sideways;
  }
  return from;
}
