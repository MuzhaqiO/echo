// Boss rounds: every BOSS_EVERY-th round gets one twist, in turn: a drifting star, closing walls, rushing echoes,
// then (from round 40) lights out and echoes that replay backwards.
import { BOSS_EVERY, ROUND_TICKS, SHRINK_MAX, SHRINK_START_TICKS, STAR_DRIFT_SPEED } from './config';
import { insideField, type FieldShape } from './fields';
import type { Vec } from './vec';

export type Boss = 'drift' | 'shrink' | 'rush' | 'dark' | 'reverse';
export const BOSS_ORDER: readonly Boss[] = ['drift', 'shrink', 'rush', 'dark', 'reverse'];

/** The boss twist of a round, or null for an ordinary round. */
export function bossFor(round: number): Boss | null {
  if (!Number.isInteger(round) || round < BOSS_EVERY || round % BOSS_EVERY !== 0) return null;
  return BOSS_ORDER[(round / BOSS_EVERY - 1) % BOSS_ORDER.length] ?? null;
}

/** How far the deadly edge has closed in at `tick` of a loop: nothing at first, then steadily to SHRINK_MAX. */
export function shrinkInset(tick: number): number {
  if (tick <= SHRINK_START_TICKS) return 0;
  return Math.floor((SHRINK_MAX * Math.min(tick - SHRINK_START_TICKS, ROUND_TICKS - SHRINK_START_TICKS)) / (ROUND_TICKS - SHRINK_START_TICKS));
}

/** Eight directions at the drift speed, as integers (diagonals scaled by about 1 / sqrt 2). */
const DIAGONAL = Math.round(STAR_DRIFT_SPEED * 0.7071);
const DRIFTS: readonly Vec[] = [
  { x: STAR_DRIFT_SPEED, y: 0 },
  { x: DIAGONAL, y: DIAGONAL },
  { x: 0, y: STAR_DRIFT_SPEED },
  { x: -DIAGONAL, y: DIAGONAL },
  { x: -STAR_DRIFT_SPEED, y: 0 },
  { x: -DIAGONAL, y: -DIAGONAL },
  { x: 0, y: -STAR_DRIFT_SPEED },
  { x: DIAGONAL, y: -DIAGONAL },
];

/** The drift a loop's star starts with: a hash of the seed and the loop. */
export function driftFor(seed: number, loop: number): Vec {
  let h = Math.imul(seed ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(loop, 0x85ebca77);
  h = (h ^ (h >>> 15)) >>> 0;
  return DRIFTS[h % DRIFTS.length] ?? { x: STAR_DRIFT_SPEED, y: 0 };
}

/** One tick of a drifting star: it bounces off the field's edge (kept `inset` inside it). */
export function driftStep(shape: FieldShape, at: Vec, drift: Vec, inset: number): { at: Vec; drift: Vec } {
  const tries: Vec[] = [drift, { x: -drift.x, y: drift.y }, { x: drift.x, y: -drift.y }, { x: -drift.x, y: -drift.y }];
  for (const d of tries) {
    const next = { x: at.x + d.x, y: at.y + d.y };
    if (insideField(shape, next.x, next.y, inset)) return { at: next, drift: d };
  }
  return { at, drift: { x: -drift.x, y: -drift.y } };
}

/** A star pulled toward the middle until it is `inset` inside the field (closing walls; convex fields). */
export function pullInside(shape: FieldShape, p: Vec, inset: number): Vec {
  let out = p;
  for (let i = 0; i < 12 && !insideField(shape, out.x, out.y, inset); i++) out = { x: Math.trunc((out.x * 4) / 5), y: Math.trunc((out.y * 4) / 5) };
  return out;
}
