import { describe, expect, it } from 'vitest';
import { goalFor, radiusFor, nextRound, roundSeed, themeIndex } from '../../src/logic/rounds';

describe('rounds', () => {
  it('asks rounds 1 to 5 for 1 to 5 ghosts, then slowly more, up to 25 from round 50', () => {
    expect([1, 2, 5, 6, 9, 10, 17, 28, 39, 50, 51, 120].map(goalFor)).toEqual([1, 2, 5, 5, 6, 7, 10, 15, 20, 25, 25, 25]);
    for (let r = 2; r <= 60; r++) expect(goalFor(r) - goalFor(r - 1)).toBeGreaterThanOrEqual(0);
    for (let r = 2; r <= 60; r++) expect(goalFor(r) - goalFor(r - 1)).toBeLessThanOrEqual(1);
    expect(() => goalFor(0)).toThrow(RangeError);
    expect(() => goalFor(1.5)).toThrow(RangeError);
  });

  it('gives each round its own seed, the same on every retry', () => {
    expect(roundSeed(12345, 3)).toBe(roundSeed(12345, 3));
    const seeds = new Set(Array.from({ length: 50 }, (_, i) => roundSeed(12345, i + 1)));
    expect(seeds.size).toBe(50);
    expect(roundSeed(12345, 1)).not.toBe(roundSeed(12346, 1));
    const seed = roundSeed(0xffffffff, 7);
    expect(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff).toBe(true);
  });

  it('moves on after a clear and retries after a death', () => {
    expect(nextRound(4, 'cleared')).toBe(5);
    expect(nextRound(4, 'died')).toBe(4);
  });

  it('cycles the themes from round 1', () => {
    expect([1, 2, 8, 9, 17].map((round) => themeIndex(round, 8))).toEqual([0, 1, 7, 0, 0]);
  });
  it('makes the bodies very big with few echoes and smaller as the goal grows', () => {
    expect(radiusFor(1)).toBe(700);
    expect(radiusFor(50)).toBe(278);
    expect(radiusFor(120)).toBe(278);
    for (let r = 2; r <= 60; r++) expect(radiusFor(r)).toBeLessThanOrEqual(radiusFor(r - 1));
    // A round's start, revive spots and hazards still leave room in the narrowest corridor (2 200 half width).
    expect(radiusFor(1) * 2).toBeLessThan(2_200 * 2);
  });
});
