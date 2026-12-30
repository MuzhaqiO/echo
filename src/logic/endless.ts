// Endless mode: no goal, every catch adds an echo until you die. The difficulty tunes the loop,
// the echoes and the hunter (docs/GDD.md "Endless").
import { CHASER_MIN_GHOSTS, ENDLESS_COINS_PER_CATCH, ROUND_TICKS } from './config';
import { isWinding, type FieldShape } from './fields';
import type { Hazard } from './hazards';

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export interface DifficultyTune {
  /** Ticks to catch each star. */
  readonly loopTicks: number;
  /** Echoes replay at this speed: [numerator, denominator]. */
  readonly echoSpeed: readonly [number, number];
  /** Echoes on the field before one starts to hunt. */
  readonly chaserFrom: number;
  /** The hunter's speed, in percent of its usual speed. */
  readonly chaserPercent: number;
  /** Coins, in percent of the usual. */
  readonly coinPercent: number;
  /** The hazards on the field. */
  readonly hazards: readonly Hazard['kind'][];
}

export const TUNES: Readonly<Record<Difficulty, DifficultyTune>> = {
  easy: { loopTicks: 600, echoSpeed: [3, 4], chaserFrom: 8, chaserPercent: 80, coinPercent: 50, hazards: ['pad'] },
  normal: { loopTicks: ROUND_TICKS, echoSpeed: [1, 1], chaserFrom: CHASER_MIN_GHOSTS, chaserPercent: 100, coinPercent: 100, hazards: ['pad', 'mud'] },
  hard: { loopTicks: 420, echoSpeed: [5, 4], chaserFrom: 3, chaserPercent: 120, coinPercent: 150, hazards: ['pad', 'mud', 'portal', 'bar'] },
};

/** The campaign's rhythm, for rounds and the daily. */
export const NORMAL_TUNE = TUNES.normal;

export interface EndlessState {
  /** The difficulty played last: the panel offers it first. */
  readonly difficulty: Difficulty;
  /** Most catches in one run, per difficulty. */
  readonly best: Readonly<Record<Difficulty, number>>;
}

export const FRESH_ENDLESS: EndlessState = { difficulty: 'normal', best: { easy: 0, normal: 0, hard: 0 } };

/** Coins for an endless run's catches. */
export function endlessCoins(catches: number, difficulty: Difficulty): number {
  return Math.floor((Math.max(0, Math.trunc(catches)) * ENDLESS_COINS_PER_CATCH * TUNES[difficulty].coinPercent) / 100);
}

/** Records a finished run: the difficulty is remembered and the best can only rise. */
export function recordEndless(state: EndlessState, difficulty: Difficulty, catches: number): EndlessState {
  const best = Math.max(state.best[difficulty], Math.max(0, Math.trunc(catches)));
  return { difficulty, best: { ...state.best, [difficulty]: best } };
}

/** The campaign round whose field and hazard layout an endless run borrows: 21 to 29, no boss among them. */
export function endlessRound(pick: number): number {
  return 21 + ((Math.trunc(pick) % 9) + 9) % 9;
}

/** The hazards a difficulty keeps, from a layout that has every kind. A winding field keeps its portals: they shorten it. */
export function endlessHazards(difficulty: Difficulty, hazards: readonly Hazard[], shape: FieldShape): Hazard[] {
  const kinds = TUNES[difficulty].hazards;
  return hazards.filter((h) => kinds.includes(h.kind) || (h.kind === 'portal' && isWinding(shape)));
}

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && (DIFFICULTIES as readonly string[]).includes(value);
}

/** A saved endless record, repaired: unknown difficulty → normal, bests whole numbers from 0. */
export function parseEndless(value: unknown): EndlessState {
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const bests = typeof raw.best === 'object' && raw.best !== null ? (raw.best as Record<string, unknown>) : {};
  const best = (d: Difficulty): number => {
    const n = bests[d];
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  return { difficulty: isDifficulty(raw.difficulty) ? raw.difficulty : 'normal', best: { easy: best('easy'), normal: best('normal'), hard: best('hard') } };
}
