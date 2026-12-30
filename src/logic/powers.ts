// Superpowers: earned by catches in a row, held one at a time, used when the player chooses.
import { POWER_LEVEL_TICKS, POWER_MAX_LEVEL, POWER_STREAK, POWER_TICKS } from './config';

export type Power = 'freeze' | 'phase' | 'slow' | 'magnet' | 'dash' | 'decoy';
/** New powers go at the end: replays and saves refer to them by index. */
export const POWERS: readonly Power[] = ['freeze', 'phase', 'slow', 'magnet', 'dash', 'decoy'];
/** Powers a run may start holding (a power charge): not the decoy, as there is no hunter at the start. */
export const START_POWERS: readonly Power[] = POWERS.filter((p) => p !== 'decoy');

/**
 * Whether round `round` shows superpowers: it has room for a streak (its goal of `round` catches
 * reaches POWER_STREAK), or the player has already cleared such a round (`stars`: best stars per
 * round, from round 1) and came back to an early one.
 */
export function powersShown(round: number, stars: readonly number[]): boolean {
  return round >= POWER_STREAK || stars.slice(POWER_STREAK - 1).some((s) => s > 0);
}

/** A power in use: from run time `start` for `ticks` ticks. */
export interface PowerWindow {
  readonly power: Power;
  readonly start: number;
  readonly ticks: number;
}

/** Shop upgrade level of each power, 0 to POWER_MAX_LEVEL. */
export type PowerLevels = Readonly<Record<Power, number>>;
export const NO_LEVELS: PowerLevels = { freeze: 0, phase: 0, slow: 0, magnet: 0, dash: 0, decoy: 0 };

/** How long a power lasts at an upgrade level. */
export function powerTicks(power: Power, level = 0): number {
  const i = POWERS.indexOf(power);
  const steps = Math.min(POWER_MAX_LEVEL, Math.max(0, Math.trunc(level)));
  return (POWER_TICKS[i] ?? 0) + steps * (POWER_LEVEL_TICKS[i] ?? 0);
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
  if (k < 0 || k >= window.ticks) return false;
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
    const end = Math.min(t, w.start + w.ticks);
    const ticks = end - w.start;
    if (ticks <= 0) continue;
    if (w.power === 'freeze') lost += ticks;
    else if (w.power === 'slow') lost += Math.floor(ticks / 2);
  }
  return t - lost;
}

export interface ActivePower {
  readonly power: Power;
  /** Ticks left, counting the asked one. */
  readonly left: number;
  /** Its whole length. */
  readonly ticks: number;
}

/** The power in use at run time `t`, if any. */
export function activePower(windows: readonly PowerWindow[], t: number): ActivePower | null {
  const last = windows[windows.length - 1];
  if (!last) return null;
  const left = last.start + last.ticks - t;
  return t >= last.start && left > 0 ? { power: last.power, left, ticks: last.ticks } : null;
}
