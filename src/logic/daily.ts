// The daily challenge: one scored endless run per UTC day, a streak of days in a row, and its coins.
import { DAILY_COINS_PER_CATCH, DAILY_STREAK_CAP, DAILY_STREAK_COINS } from './config';
import type { DailyState } from './save';

const DAY_MS = 86_400_000;

/** Days from one "YYYY-MM-DD" key to another (UTC); NaN for a malformed key. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** Streak after a scored try today: +1 the day after the last one, the same on the same day, else 1. */
export function streakAfter(lastDay: string | null, today: string, streak: number): number {
  if (lastDay === null) return 1;
  const gap = daysBetween(lastDay, today);
  if (gap === 0) return Math.max(1, streak);
  return gap === 1 ? streak + 1 : 1;
}

/** The streak as it stands today, before playing: kept if the last try was today or yesterday. */
export function currentStreak(daily: DailyState, today: string): number {
  if (daily.lastDay === null) return 0;
  const gap = daysBetween(daily.lastDay, today);
  return gap === 0 || gap === 1 ? daily.streak : 0;
}

/** Today's scored try is still to play. */
export function canPlayScored(daily: DailyState, today: string): boolean {
  return daily.lastDay !== today;
}

/** Marks today's scored try as started (saved at once: closing the tab still uses it). */
export function startScored(daily: DailyState, today: string): DailyState {
  return { ...daily, lastDay: today, streak: streakAfter(daily.lastDay, today, daily.streak), lastCatches: 0 };
}

export function dailyCoins(catches: number, streak: number): number {
  return DAILY_COINS_PER_CATCH * catches + DAILY_STREAK_COINS * Math.min(Math.max(0, streak), DAILY_STREAK_CAP);
}

/** Records the scored try's catches. */
export function finishScored(daily: DailyState, catches: number): DailyState {
  return { ...daily, lastCatches: catches, best: Math.max(daily.best, catches) };
}

/** Time until the next UTC day, in ms. */
export function msUntilUtcMidnight(now: Date): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return next - now.getTime();
}

/** "5h 12m", or "12m" under an hour. */
export function formatWait(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}
