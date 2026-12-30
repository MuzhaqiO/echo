import { describe, expect, it } from 'vitest';
import {
  addCoins,
  applyClear,
  freshProgress,
  isUnlocked,
  nextUnplayedRound,
  parTicks,
  spendShield,
  starsFor,
  starTimes,
  totalStars,
  type Progress,
} from '../../src/logic/progress';

const withStars = (stars: number[], extra: Partial<Progress> = {}): Progress => ({ ...freshProgress(), stars, ...extra });

describe('progress', () => {
  it('gives stars by time: 1 for a clear, 2 within 1.5x par, 3 within par; 1 with a shield', () => {
    expect(parTicks(4)).toBe(1_200);
    expect(starTimes(4)).toEqual([null, 1_800, 1_200]);
    expect(starsFor({ round: 4, sparkTicks: 100, shieldsUsed: 1 })).toBe(1);
    expect(starsFor({ round: 4, sparkTicks: 1_801, shieldsUsed: 0 })).toBe(1);
    expect(starsFor({ round: 4, sparkTicks: 1_800, shieldsUsed: 0 })).toBe(2);
    expect(starsFor({ round: 4, sparkTicks: 1_201, shieldsUsed: 0 })).toBe(2);
    expect(starsFor({ round: 4, sparkTicks: 1_200, shieldsUsed: 0 })).toBe(3);
  });

  it('pays a first clear, a replay and new stars', () => {
    const first = applyClear(freshProgress(), { round: 3, sparkTicks: 1_400, shieldsUsed: 0 });
    expect(first).toMatchObject({ stars: 2, newStars: 2, firstClear: true, coins: 10 + 6 + 10, shieldAwarded: false });
    expect(first.progress.stars).toEqual([0, 0, 2]);
    expect(first.progress.coins).toBe(26);

    const better = applyClear(first.progress, { round: 3, sparkTicks: 0, shieldsUsed: 0, bonusCoins: 2 });
    expect(better).toMatchObject({ stars: 3, newStars: 1, firstClear: false, coins: 3 + 5 + 2 });
    expect(better.progress.stars).toEqual([0, 0, 3]);

    const worse = applyClear(better.progress, { round: 3, sparkTicks: 0, shieldsUsed: 1 });
    expect(worse).toMatchObject({ stars: 1, newStars: 0, coins: 3 });
    expect(worse.progress.stars).toEqual([0, 0, 3]);
  });

  it('gives a free shield on the first clear of every 5th round, up to 9', () => {
    const clear = { round: 5, sparkTicks: 0, shieldsUsed: 0 };
    const first = applyClear(withStars([3, 3, 3, 3]), clear);
    expect(first.shieldAwarded).toBe(true);
    expect(first.progress.shields).toBe(1);
    expect(applyClear(first.progress, clear).shieldAwarded).toBe(false);
    expect(applyClear(withStars([], { shields: 9 }), { ...clear, round: 10 }).progress.shields).toBe(9);
    expect(applyClear(freshProgress(), { ...clear, round: 4 }).shieldAwarded).toBe(false);
  });

  it('never changes its input', () => {
    const before = withStars([1]);
    const copy = structuredClone(before);
    applyClear(before, { round: 2, sparkTicks: 0, shieldsUsed: 0 });
    spendShield(before);
    addCoins(before, 5);
    expect(before).toEqual(copy);
    expect(() => applyClear(before, { round: 0, sparkTicks: 0, shieldsUsed: 0 })).toThrow(RangeError);
  });

  it('continues at the first round without stars and unlocks up to it', () => {
    expect(nextUnplayedRound(freshProgress())).toBe(1);
    expect(nextUnplayedRound(withStars([2, 3, 1]))).toBe(4);
    expect(nextUnplayedRound(withStars([2, 0, 1]))).toBe(2);
    const p = withStars([2, 3]);
    expect([1, 2, 3, 4, 0].map((r) => isUnlocked(p, r))).toEqual([true, true, true, false, false]);
    expect(totalStars(withStars([2, 3, 1]))).toBe(6);
  });

  it('spends shields and adds coins', () => {
    expect(spendShield(freshProgress())).toBeNull();
    expect(spendShield(withStars([], { shields: 2 }))?.shields).toBe(1);
    expect(addCoins(freshProgress(), 7).coins).toBe(7);
    expect(addCoins(freshProgress(), -3).coins).toBe(0);
  });
});
