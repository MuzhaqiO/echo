// The floating touch joystick: where its base sits and the move a stick offset gives.
import { SPEED_CAP, STICK_DEAD_PERCENT } from './config';
import { capInput, type Vec } from './vec';

/**
 * One tick of movement for a stick pushed `offsetPx` from its base, as a capped integer vector.
 * Inside the dead zone it is still; from there to the rim the speed grows to SPEED_CAP.
 */
export function stickVector(offsetPx: Vec, radiusPx: number): Vec {
  const length = Math.hypot(offsetPx.x, offsetPx.y);
  const dead = (radiusPx * STICK_DEAD_PERCENT) / 100;
  if (radiusPx <= 0 || length <= dead) return { x: 0, y: 0 };
  const push = Math.min(1, (length - dead) / (radiusPx - dead));
  const scale = (push * SPEED_CAP) / length;
  return capInput({ x: Math.round(offsetPx.x * scale) + 0, y: Math.round(offsetPx.y * scale) + 0 });
}

/** The base after the finger moves to `finger`: it is dragged along when the finger goes past the rim. */
export function followBase(base: Vec, finger: Vec, radiusPx: number): Vec {
  const dx = finger.x - base.x;
  const dy = finger.y - base.y;
  const length = Math.hypot(dx, dy);
  if (length <= radiusPx) return base;
  const back = radiusPx / length;
  return { x: finger.x - dx * back, y: finger.y - dy * back };
}
