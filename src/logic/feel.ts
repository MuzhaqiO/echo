// When the game-feel cues fire: pure rules over sim ticks, so they can be tested (docs/tasks.md T19).
import { QUICK_CATCH_TICKS, ROUND_TICKS, WARN_BEEP_EVERY, WARN_TICKS } from './config';

/** A catch on this tick of its loop earns "Quick!". */
export function isQuickCatch(tick: number): boolean {
  return tick < QUICK_CATCH_TICKS;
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
