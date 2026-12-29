// Superpowers: earned by quick catches in a row, held one at a time, used when the player chooses.
import { POWER_TICKS } from './config';

export type Power = 'freeze' | 'phase' | 'slow' | 'magnet';
export const POWERS: readonly Power[] = ['freeze', 'phase', 'slow', 'magnet'];

/** A power in use: from run time `start` for its POWER_TICKS ticks. */
export interface PowerWindow {
  readonly power: Power;
  readonly start: number;
}

export function powerTicks(power: Power): number {
  return POWER_TICKS[POWERS.indexOf(power)] ?? 0;
}

/** The `n`-th power (0 first) a run with this seed earns: a hash, so it is the same in every replay. */
export function pickPower(seed: number, n: number): Power {
  let h = Math.imul((seed ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  h = (h ^ (h >>> 16)) >>> 0;
  return POWERS[h % POWERS.length] ?? 'freeze';
}

/** Ghosts stand still at run time `t` of this window: every tick of a freeze, every other one of a slow. */
function lostAt(window: PowerWindow, t: number): boolean {
  const k = t - window.start;
  if (k < 0 || k >= powerTicks(window.power)) return false;
  if (window.power === 'freeze') return true;
  return window.power === 'slow' && k % 2 === 1;
}

/** Ghosts do not move at run time `t`. */
export function ghostsStill(windows: readonly PowerWindow[], t: number): boolean {
  return windows.some((w) => lostAt(w, t));
}

/**
 * Ghost time at run time `t`: run time minus the ticks the ghosts stood still before it. Ghost
 * replays and ages run on it, so a freeze holds every ghost where it is, then they carry on.
 */
export function ghostTime(windows: readonly PowerWindow[], t: number): number {
  let lost = 0;
  for (const w of windows) {
    const end = Math.min(t, w.start + powerTicks(w.power));
    const ticks = end - w.start;
    if (ticks <= 0) continue;
    if (w.power === 'freeze') lost += ticks;
    else if (w.power === 'slow') lost += Math.floor(ticks / 2);
  }
  return t - lost;
}

/** The power in use at run time `t`, if any, and its ticks left (counting `t`). */
export function activePower(windows: readonly PowerWindow[], t: number): { power: Power; left: number } | null {
  const last = windows[windows.length - 1];
  if (!last) return null;
  const left = last.start + powerTicks(last.power) - t;
  return t >= last.start && left > 0 ? { power: last.power, left } : null;
}
