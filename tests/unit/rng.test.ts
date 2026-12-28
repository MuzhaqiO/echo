import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/logic/rng';

describe('createRng', () => {
  it('returns the golden sequence for seed 12345', () => {
    const rng = createRng(12345);
    expect(Array.from({ length: 6 }, () => rng.next())).toEqual([
      4207900869, 1317490944, 2079646450, 3513001552, 2187978186, 1492380277,
    ]);
  });

  it('int(a, b) stays inside [a, b] over 10 000 draws and reaches both ends', () => {
    const rng = createRng(12345);
    const draws = Array.from({ length: 10_000 }, () => rng.int(-3, 7));
    expect(draws.every((n) => Number.isInteger(n) && n >= -3 && n <= 7)).toBe(true);
    expect(Math.min(...draws)).toBe(-3);
    expect(Math.max(...draws)).toBe(7);
  });
});
