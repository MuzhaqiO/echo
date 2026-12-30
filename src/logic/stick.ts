// Touch steering: a floating joystick on its half of the screen, or a finger dragging the ghost;
// and the move a stick offset gives.
import { GRAB_MIN_PX, SPEED_CAP, STICK_CORNER_GAP_PX, STICK_DEAD_PERCENT } from './config';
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

/** Where the resting stick is drawn: the bottom left corner, or the bottom right with `onRight`. */
export function stickBase(width: number, height: number, radiusPx: number, onRight: boolean): Vec {
  const inset = radiusPx + STICK_CORNER_GAP_PX;
  return { x: onRight ? Math.max(inset, width - inset) : inset, y: Math.max(inset, height - inset) };
}

/** A touch at screen x steers the stick: it is on the stick's half of the screen. */
export function onStickSide(x: number, width: number, onRight: boolean): boolean {
  return onRight ? x >= width / 2 : x < width / 2;
}

/** What a new touch does: drag the ghost (on or near it, either half), start the stick (on its half), or nothing. */
export function touchMode(touch: Vec, width: number, onRight: boolean, ghost: Vec | null, ghostRadiusPx: number): 'drag' | 'stick' | null {
  if (ghost) {
    const grab = Math.max(GRAB_MIN_PX, ghostRadiusPx * 1.5);
    if (Math.hypot(touch.x - ghost.x, touch.y - ghost.y) <= grab) return 'drag';
  }
  return onStickSide(touch.x, width, onRight) ? 'stick' : null;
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
