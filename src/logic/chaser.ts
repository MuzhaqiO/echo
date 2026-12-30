// The chasing ghost: which one, how fast, and one step toward the player.
import { CHASER_FASTER_AT, CHASER_SPEED_PERCENT, DOT_RADIUS, SPEED_CAP } from './config';
import { FIELDS, insideField, moveInField, type FieldShape } from './fields';

/** On a corridor, the chaser aims at the line's next point at least this far ahead of it. */
const CORRIDOR_STEP_AHEAD = 200;
import { createRng } from './rng';
import { limitLength, type Vec } from './vec';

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

/** How far along a corridor's line the point nearest to `p` is (in units from its first point). */
export function along(points: readonly Vec[], p: Vec): number {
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
 * Where the chaser heads: straight for the target when it can see it; on a corridor field, when a
 * bend is in the way, the corridor line's next point toward the target.
 */
export function chaseTarget(shape: FieldShape, from: Vec, target: Vec): Vec {
  const field = FIELDS[shape];
  if (field.kind !== 'path' || field.points.length < 3 || inSight(shape, from, target)) return target;
  const points = field.points;
  const here = along(points, from);
  const goal = along(points, target);
  const forward = goal > here;
  let walked = 0;
  let next: Vec = target;
  for (let i = 0; i < points.length; i++) {
    // The index is inside the list.
    const point = points[i]!;
    if (i > 0) {
      // The index is inside the list.
      const prev = points[i - 1]!;
      walked += Math.sqrt((point.x - prev.x) ** 2 + (point.y - prev.y) ** 2);
    }
    // Ahead: the first point past here (a little, so a point just reached is not aimed at again);
    // back: the last point before here.
    if (forward && walked > here + CORRIDOR_STEP_AHEAD) return walked > goal ? target : point;
    if (!forward && walked < here - CORRIDOR_STEP_AHEAD) next = walked < goal ? target : point;
  }
  return next;
}

/**
 * One step from `from` toward `target` (along the corridor round its bends), at most `speed` long, sliding along the field's
 * edges. When the edge blocks it fully, it tries a quarter turn left, then right, so it does not
 * stick on a wall.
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
