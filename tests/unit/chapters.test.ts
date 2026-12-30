import { describe, expect, it } from 'vitest';
import { CHAPTER_REWARD } from '../../src/logic/config';
import { chapterFinished, chapterOf, chapterRounds, chapterStars, claimChapters, parseChapters } from '../../src/logic/chapters';
import { freshProgress, type Progress } from '../../src/logic/progress';
import { parseSave, SAVE_VERSION } from '../../src/logic/save';

const withStars = (stars: number[]): Progress => ({ ...freshProgress(), stars });

describe('chapters', () => {
  it('groups the rounds in tens', () => {
    expect([1, 10, 11, 20, 21, 95].map(chapterOf)).toEqual([1, 1, 2, 2, 3, 10]);
    expect(chapterRounds(1)).toEqual([1, 10]);
    expect(chapterRounds(3)).toEqual([21, 30]);
  });

  it('counts a chapter stars out of 30', () => {
    const progress = withStars([3, 2, 1, ...Array.from({ length: 9 }, () => 3)]);
    expect(chapterStars(progress, 1)).toEqual({ earned: 3 + 2 + 1 + 7 * 3, most: 30 });
    expect(chapterStars(progress, 2)).toEqual({ earned: 6, most: 30 });
    expect(chapterStars(progress, 5)).toEqual({ earned: 0, most: 30 });
  });

  it('pays a full chapter once', () => {
    const full = withStars([...Array.from({ length: 10 }, () => 3), 3, 3]);
    const first = claimChapters(full, []);
    expect(first.paid).toEqual([1]);
    expect(first.claimed).toEqual([1]);
    expect(first.progress.coins).toBe(CHAPTER_REWARD);
    const again = claimChapters(first.progress, first.claimed);
    expect(again.paid).toEqual([]);
    expect(again.progress).toBe(first.progress);
    const almost = withStars([...Array.from({ length: 9 }, () => 3), 2]);
    expect(claimChapters(almost, []).paid).toEqual([]);
  });

  it('repairs the saved list', () => {
    expect(parseChapters([3, 1, 1, 0, -2, 2.5, 'x'])).toEqual([1, 3]);
    expect(parseChapters('1')).toEqual([]);
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, chapters: [2, 2] })).chapters).toEqual([2]);
    expect(parseSave('').chapters).toEqual([]);
  });
});

describe('chapter celebration', () => {
  it('celebrates the first clear of a chapter last round only', () => {
    expect(chapterFinished(10, true)).toBe(1);
    expect(chapterFinished(30, true)).toBe(3);
    expect(chapterFinished(10, false)).toBeNull();
    expect(chapterFinished(9, true)).toBeNull();
    expect(chapterFinished(11, true)).toBeNull();
  });
});
