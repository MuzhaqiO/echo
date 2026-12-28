// Integer 2D vector rules.
import { ARENA_RADIUS, DOT_RADIUS, SPEED_CAP } from './config';

export interface Vec {
  readonly x: number;
  readonly y: number;
}

/** A vector to write into, where allocating a new one every frame would cost too much. */
export interface MutableVec {
  x: number;
  y: number;
}

export function distanceSq(a: Vec, b: Vec): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Shrinks an integer vector toward zero until its length is at most `max`. */
export function limitLength(v: Vec, max: number): Vec {
  const lenSq = v.x * v.x + v.y * v.y;
  if (lenSq <= max * max) return v;
  const len = Math.floor(Math.sqrt(lenSq));
  const divisor = len * len < lenSq ? len + 1 : len; // ceil(sqrt(lenSq))
  // "+ 0" turns -0 into 0.
  let x = Math.trunc((v.x * max) / divisor) + 0;
  let y = Math.trunc((v.y * max) / divisor) + 0;
  while (x * x + y * y > max * max) {
    if (Math.abs(x) >= Math.abs(y)) x -= x > 0 ? 1 : -1;
    else y -= y > 0 ? 1 : -1;
  }
  return { x, y };
}

/** Limits one tick of movement to the speed cap. */
export function capInput(v: Vec): Vec {
  return limitLength(v, SPEED_CAP);
}

/** Keeps the dot's center inside the arena. */
export function clampToArena(p: Vec): Vec {
  return limitLength(p, ARENA_RADIUS - DOT_RADIUS);
}
