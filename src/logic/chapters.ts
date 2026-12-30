// Chapters: the rounds in groups of CHAPTER_ROUNDS. Earning every star of a chapter pays
// CHAPTER_REWARD coins, once (docs/GDD.md "Chapters").
import { CHAPTER_REWARD, CHAPTER_ROUNDS } from './config';
import { addCoins, starsOf, type Progress } from './progress';

/** The chapter of a round, from 1. */
export function chapterOf(round: number): number {
  return Math.floor((Math.max(1, Math.trunc(round)) - 1) / CHAPTER_ROUNDS) + 1;
}

/** The chapter a clear finishes: its last round cleared for the first time; else null. */
export function chapterFinished(round: number, firstClear: boolean): number | null {
  return firstClear && Number.isInteger(round) && round >= CHAPTER_ROUNDS && round % CHAPTER_ROUNDS === 0 ? round / CHAPTER_ROUNDS : null;
}

/** A chapter's first and last round. */
export function chapterRounds(chapter: number): readonly [number, number] {
  const first = (Math.max(1, Math.trunc(chapter)) - 1) * CHAPTER_ROUNDS + 1;
  return [first, first + CHAPTER_ROUNDS - 1];
}

/** Stars earned in a chapter, and the most it has. */
export function chapterStars(progress: Progress, chapter: number): { readonly earned: number; readonly most: number } {
  const [first, last] = chapterRounds(chapter);
  let earned = 0;
  for (let round = first; round <= last; round++) earned += starsOf(progress, round);
  return { earned, most: CHAPTER_ROUNDS * 3 };
}

export interface ChapterClaim {
  readonly progress: Progress;
  /** Chapters whose reward is paid, sorted. */
  readonly claimed: readonly number[];
  /** Chapters paid by this claim. */
  readonly paid: readonly number[];
}

/** Pays every chapter with all its stars whose reward is still unpaid. */
export function claimChapters(progress: Progress, claimed: readonly number[]): ChapterClaim {
  const chapters = Math.ceil(progress.stars.length / CHAPTER_ROUNDS);
  const paid: number[] = [];
  for (let chapter = 1; chapter <= chapters; chapter++) {
    if (claimed.includes(chapter)) continue;
    const { earned, most } = chapterStars(progress, chapter);
    if (earned === most) paid.push(chapter);
  }
  if (paid.length === 0) return { progress, claimed, paid };
  return {
    progress: addCoins(progress, CHAPTER_REWARD * paid.length),
    claimed: [...new Set([...claimed, ...paid])].sort((a, b) => a - b),
    paid,
  };
}

/** A saved list of paid chapters, repaired: whole numbers from 1, each once, sorted. */
export function parseChapters(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const ok = value.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1);
  return [...new Set(ok)].sort((a, b) => a - b);
}
