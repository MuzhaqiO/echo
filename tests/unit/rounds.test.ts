import { describe, expect, it } from 'vitest';
import { goalFor, nextRound, roundSeed, themeIndex } from '../../src/logic/rounds';

describe('rounds', () => {
  it('asks round N to survive N ghosts', () => {
    expect([1, 2, 5, 30].map(goalFor)).toEqual([1, 2, 5, 30]);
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
});
