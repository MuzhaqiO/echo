// Fixed-step ticking, and turning one frame's input into one vector per tick.
import { ARENA_RADIUS, DRAG_GAIN_PERCENT, MAX_TICKS_PER_FRAME, SPEED_CAP, TICKS_PER_SECOND } from './config';
import { capInput, type Vec } from './vec';

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Absorbs float error, so that a delta of exactly one tick gives one tick. */
const EPSILON_MS = 1e-6;

/** Accumulates frame time and hands it out as whole ticks. */
export class Ticker {
  #pending = 0;

  /** Returns the number of ticks to simulate for a frame that took `deltaMs`. */
  advance(deltaMs: number): number {
    if (Number.isFinite(deltaMs) && deltaMs > 0) this.#pending += deltaMs;
    const due = Math.floor((this.#pending + EPSILON_MS) / TICK_MS);
    if (due > MAX_TICKS_PER_FRAME) {
      this.#pending = 0;
      return MAX_TICKS_PER_FRAME;
    }
    this.#pending = Math.max(0, this.#pending - due * TICK_MS);
    return due;
  }

  /** How far the frame is into the next tick (0 to 1), for interpolation. */
  get alpha(): number {
    return Math.min(1, this.#pending / TICK_MS);
  }
}

/**
 * Splits a finger motion in screen px over `ticks` ticks as capped integer arena vectors.
 * Motion above the cap is lost, not carried over.
 * After a release the first tick takes all of it, so the dot is still from the second one on.
 */
export function splitDrag(motionPx: Vec, ticks: number, arenaRadiusPx: number, released = false): Vec[] {
  const scale = arenaRadiusPx > 0 ? (ARENA_RADIUS * DRAG_GAIN_PERCENT) / (100 * arenaRadiusPx) : 0;
  // Rounding running totals keeps the sum of the shares equal to the rounded motion.
  const moving = released ? 1 : ticks;
  const upTo = (total: number, i: number): number => Math.round((total * scale * Math.min(i, moving)) / moving);
  return Array.from({ length: ticks }, (_, i) =>
    capInput({
      x: upTo(motionPx.x, i + 1) - upTo(motionPx.x, i),
      y: upTo(motionPx.y, i + 1) - upTo(motionPx.y, i),
    }),
  );
}

/** One tick of movement for held direction keys: `dx` and `dy` are -1, 0 or 1. */
export function keyVector(dx: number, dy: number): Vec {
  return capInput({ x: dx * SPEED_CAP, y: dy * SPEED_CAP });
}
