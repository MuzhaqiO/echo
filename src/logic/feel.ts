// When the game-feel cues fire: pure rules over sim ticks, so they can be tested (docs/tasks.md T19).
import { COMBO_MAX_BONUS, DANGER_FROM_PERCENT, QUICK_CATCH_TICKS, ROUND_TICKS, WARN_BEEP_EVERY, WARN_TICKS } from './config';

/** A catch on this tick of its loop earns "Quick!". */
export function isQuickCatch(tick: number): boolean {
  return tick < QUICK_CATCH_TICKS;
}

/**
 * How close a solid echo is to touching you, from 0 (far: DANGER_FROM_PERCENT of the hit distance or more)
 * to 1 (touching). `distance` and `hit` are centre-to-centre, in field units.
 */
export function dangerLevel(distance: number, hit: number): number {
  if (!(hit > 0) || !Number.isFinite(distance)) return 0;
  const from = (hit * DANGER_FROM_PERCENT) / 100;
  return Math.min(1, Math.max(0, (from - distance) / (from - hit)));
}

/** Quick catches in a row: one more after a quick catch, back to 0 after a slow one (or a death). */
export function nextCombo(combo: number, quick: boolean): number {
  return quick ? combo + 1 : 0;
}

/** Extra coins for a catch at combo `combo`: from the 2nd quick catch in a row, 1 more each, up to COMBO_MAX_BONUS. */
export function comboBonus(combo: number): number {
  return combo >= 2 ? Math.min(combo - 1, COMBO_MAX_BONUS) : 0;
}

/** Share of the loop's time left after `tick` ticks have run, from 1 down to 0. */
export function timeLeft(tick: number, loopTicks = ROUND_TICKS): number {
  return Math.min(1, Math.max(0, 1 - tick / loopTicks));
}

/** The last WARN_TICKS ticks before a missed spark. */
export function inWarning(tick: number, loopTicks = ROUND_TICKS): boolean {
  return tick >= loopTicks - WARN_TICKS;
}

/** A warning beep plays on the first warning tick and every WARN_BEEP_EVERY ticks after it. */
export function warnBeep(tick: number, loopTicks = ROUND_TICKS): boolean {
  return inWarning(tick, loopTicks) && tick < loopTicks && (tick - (loopTicks - WARN_TICKS)) % WARN_BEEP_EVERY === 0;
}
