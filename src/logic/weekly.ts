// The weekly challenge: one field, hazard layout, twist and seed for the whole ISO week (UTC).
// Like Endless: no goal, every star adds an echo until you die; tries are unlimited and the
// week's best is kept (docs/GDD.md "Weekly challenge").
import type { Boss } from './boss';
import { WEEKLY_SEED_PREFIX } from './config';

/** The twists a week can have: never the closing walls, which end a run without a goal. */
export const WEEKLY_TWISTS: readonly Boss[] = ['drift', 'rush', 'dark', 'reverse'];
/** The campaign rounds a week borrows its field and hazards from (no boss rounds). */
export const WEEKLY_ROUNDS: readonly number[] = [21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37, 38, 39];

export interface WeeklySetup {
  readonly round: number;
  readonly twist: Boss;
  readonly seed: number;
}

export interface WeeklyState {
  /** The week of the best ("YYYY-Www"), or none yet. */
  readonly week: string | null;
  readonly best: number;
  readonly tries: number;
}

export const FRESH_WEEKLY: WeeklyState = { week: null, best: 0, tries: 0 };

/** 32-bit FNV-1a of WEEKLY_SEED_PREFIX + the week key. */
function weekHash(week: string): number {
  let hash = 0x811c9dc5;
  for (const char of WEEKLY_SEED_PREFIX + week) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
}

/** The week's round to borrow, twist and seed: the same for everyone all week. */
export function weeklySetup(week: string): WeeklySetup {
  const hash = weekHash(week);
  return {
    round: WEEKLY_ROUNDS[hash % WEEKLY_ROUNDS.length] ?? 21,
    twist: WEEKLY_TWISTS[(hash >>> 8) % WEEKLY_TWISTS.length] ?? 'drift',
    seed: hash,
  };
}

/** This week's best so far (0 when the saved best is from another week). */
export function weeklyBest(state: WeeklyState, week: string): number {
  return state.week === week ? state.best : 0;
}

/** Records a finished try: a new week starts the best and the tries again. */
export function recordWeekly(state: WeeklyState, week: string, catches: number): WeeklyState {
  const caught = Math.max(0, Math.trunc(catches));
  if (state.week !== week) return { week, best: caught, tries: 1 };
  return { week, best: Math.max(state.best, caught), tries: state.tries + 1 };
}

/** Time until the next ISO week starts (Monday 00:00 UTC), in ms. */
export function msUntilNextWeek(now: Date): number {
  const weekday = now.getUTCDay() || 7;
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 8 - weekday);
  return next - now.getTime();
}

/** A saved weekly record, repaired. */
export function parseWeekly(value: unknown): WeeklyState {
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const week = typeof raw.week === 'string' && /^\d{4}-W\d{2}$/.test(raw.week) ? raw.week : null;
  const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  return week === null ? FRESH_WEEKLY : { week, best: count(raw.best), tries: count(raw.tries) };
}
