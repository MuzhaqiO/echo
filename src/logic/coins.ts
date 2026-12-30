// Field coins: one coin a loop, placed by the seed somewhere off the way to the star. Picking it up
// is optional: a small detour for a little extra (docs/GDD.md "Field coins").
import {
  COIN_EDGE_MARGIN,
  COIN_MAX_FROM_STAR,
  COIN_MIN_FROM_START,
  COIN_MIN_FROM_STAR,
  FIELD_HALF_H,
  FIELD_HALF_W,
  SPARK_MAX_WALK,
  SPARK_PLACEMENT_ATTEMPTS,
} from './config';
import { insideField, walkDistance, type FieldShape } from './fields';
import { createRng } from './rng';
import { distanceSq, type Vec } from './vec';

const REACH_X = FIELD_HALF_W - COIN_EDGE_MARGIN;
const REACH_Y = FIELD_HALF_H - COIN_EDGE_MARGIN;

/**
 * A round cleared with every coin it placed picked up: none left on the field and at least one
 * picked up. A new coin comes only the loop after a pickup, so this means taking each one before
 * the next star.
 */
export function allCoinsCollected(coinOnField: Vec | null, picked: number): boolean {
  return coinOnField === null && picked > 0;
}

/** The seed stream of loop `loop`'s coin: its own, so coins never move the stars. */
function coinSeed(seed: number, loop: number): number {
  let h = Math.imul((seed ^ 0x51ed270b) >>> 0, 0x9e3779b1) ^ Math.imul(loop + 7, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Loop `loop`'s coin: inside the field, COIN_MIN_FROM_STAR to COIN_MAX_FROM_STAR from the star
 * (a short detour on the way), COIN_MIN_FROM_START from where the loop starts, within a walk of
 * the star, and where `free` allows (off hazards). Null when no spot is found: that loop has none.
 */
export function placeCoin(shape: FieldShape, seed: number, loop: number, start: Vec, star: Vec, free: (p: Vec) => boolean): Vec | null {
  const rng = createRng(coinSeed(seed, loop));
  const near = COIN_MIN_FROM_STAR * COIN_MIN_FROM_STAR;
  const far = COIN_MAX_FROM_STAR * COIN_MAX_FROM_STAR;
  const fromStart = COIN_MIN_FROM_START * COIN_MIN_FROM_START;
  for (let attempt = 0; attempt < SPARK_PLACEMENT_ATTEMPTS; attempt++) {
    const p: Vec = { x: rng.int(-REACH_X, REACH_X), y: rng.int(-REACH_Y, REACH_Y) };
    const d = distanceSq(p, star);
    if (d < near || d > far || distanceSq(p, start) < fromStart) continue;
    if (!insideField(shape, p.x, p.y, COIN_EDGE_MARGIN) || !free(p)) continue;
    if (walkDistance(shape, p, star) > SPARK_MAX_WALK / 2) continue;
    return p;
  }
  return null;
}
