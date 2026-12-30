// Saved round progress: best stars per round, coins and shields (docs/GDD.md "Progress and economy").
import { goalFor } from './rounds';
import {
  COINS_PER_NEW_STAR,
  FIRST_CLEAR_COINS,
  FIRST_CLEAR_COINS_PER_ROUND,
  FREE_SHIELD_EVERY,
  MAX_SHIELDS,
  PAR_TICKS_PER_CATCH,
  REPLAY_CLEAR_COINS,
} from './config';
import { NO_LEVELS, type PowerLevels } from './powers';

export interface Look {
  readonly colour: string;
  readonly hat: string | null;
  /** The trail drawn behind the player (a trail cosmetic's id), or none. */
  readonly trail: string | null;
  /** The echoes' skin (an echo cosmetic's id), or the plain look. */
  readonly echo: string | null;
}

export interface Progress {
  /** Best stars of round i + 1 (0 to 3); rounds past the end have 0. */
  readonly stars: readonly number[];
  readonly coins: number;
  readonly shields: number;
  /** Cosmetic ids bought or unlocked. */
  readonly owned: readonly string[];
  readonly equipped: Look;
  /** Shop upgrade level of each superpower. */
  readonly powerLevels: PowerLevels;
  /** Power charges: a round attempt starts holding a power. */
  readonly charges: number;
}

export const DEFAULT_COLOUR = 'coral';

export function freshProgress(): Progress {
  return { stars: [], coins: 0, shields: 0, owned: [DEFAULT_COLOUR], equipped: { colour: DEFAULT_COLOUR, hat: null, trail: null, echo: null }, powerLevels: NO_LEVELS, charges: 0 };
}

/** How a round was cleared. */
export interface Clear {
  readonly round: number;
  /** Sum of the pickup ticks over the round's catches. */
  readonly sparkTicks: number;
  readonly shieldsUsed: number;
  /** Coins from "Quick!" and "Close!" pops during the attempt. */
  readonly bonusCoins?: number;
}

/** Most spark ticks for 3 stars in a round: PAR_TICKS_PER_CATCH for each of its goal + 1 catches. */
export function parTicks(round: number): number {
  return PAR_TICKS_PER_CATCH * (goalFor(round) + 1);
}

/** Most spark ticks for each star of a round: none for the first (any clear), 1.5x par for the second, par for the third. */
export function starTimes(round: number): readonly [null, number, number] {
  const par = parTicks(round);
  return [null, Math.floor((par * 3) / 2), par];
}

/** Stars by time: 1 for a clear, 2 within 1.5x par, 3 within par. A shield used caps it at 1. */
export function starsFor(clear: Clear): number {
  if (clear.shieldsUsed > 0) return 1;
  const [, two, three] = starTimes(clear.round);
  return clear.sparkTicks <= three ? 3 : clear.sparkTicks <= two ? 2 : 1;
}

export function starsOf(progress: Progress, round: number): number {
  return progress.stars[round - 1] ?? 0;
}

export function totalStars(progress: Progress): number {
  return progress.stars.reduce((sum, s) => sum + s, 0);
}

/** First round without stars: where "Play" continues. */
export function nextUnplayedRound(progress: Progress): number {
  const index = progress.stars.findIndex((s) => s === 0);
  return (index === -1 ? progress.stars.length : index) + 1;
}

/** Can be played: cleared before, or the next unplayed round. */
export function isUnlocked(progress: Progress, round: number): boolean {
  return round >= 1 && (starsOf(progress, round) > 0 || round <= nextUnplayedRound(progress));
}

export interface ClearReward {
  readonly progress: Progress;
  /** Stars earned this time (the round keeps its best). */
  readonly stars: number;
  /** Stars above the round's previous best. */
  readonly newStars: number;
  readonly firstClear: boolean;
  readonly coins: number;
  readonly shieldAwarded: boolean;
}

/** Coins for a clear, before pops. */
export function coinsFor(round: number, firstClear: boolean, newStars: number): number {
  const base = firstClear ? FIRST_CLEAR_COINS + FIRST_CLEAR_COINS_PER_ROUND * round : REPLAY_CLEAR_COINS;
  return base + COINS_PER_NEW_STAR * newStars;
}

/** Records a clear. Returns new progress; the input is left as it is. */
export function applyClear(progress: Progress, clear: Clear): ClearReward {
  const { round } = clear;
  if (!Number.isInteger(round) || round < 1) throw new RangeError(`no round ${round}`);
  const before = starsOf(progress, round);
  const stars = starsFor(clear);
  const newStars = Math.max(0, stars - before);
  const firstClear = before === 0;
  const coins = coinsFor(round, firstClear, newStars) + Math.max(0, Math.trunc(clear.bonusCoins ?? 0));
  const shieldAwarded = firstClear && round % FREE_SHIELD_EVERY === 0 && progress.shields < MAX_SHIELDS;
  const best = [...progress.stars];
  while (best.length < round) best.push(0);
  best[round - 1] = Math.max(before, stars);
  return {
    progress: {
      ...progress,
      stars: best,
      coins: progress.coins + coins,
      shields: progress.shields + Number(shieldAwarded),
    },
    stars,
    newStars,
    firstClear,
    coins,
    shieldAwarded,
  };
}

/** Spends one shield; null when there is none. */
export function spendShield(progress: Progress): Progress | null {
  return progress.shields > 0 ? { ...progress, shields: progress.shields - 1 } : null;
}

/** Adds coins earned outside a clear (pops in a failed attempt, the daily). */
export function addCoins(progress: Progress, coins: number): Progress {
  return { ...progress, coins: progress.coins + Math.max(0, Math.trunc(coins)) };
}
