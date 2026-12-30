import { describe, expect, it } from 'vitest';
import { keyVector, splitDrag, Ticker } from '../../src/logic/ticker';

const run = (deltas: number[]): number[] => {
  const ticker = new Ticker();
  return deltas.map((d) => ticker.advance(d));
};

describe('Ticker', () => {
  it('accumulates 8 ms frames into whole ticks', () => {
    expect(run([8, 8, 8, 8, 8])).toEqual([0, 0, 1, 0, 1]);
  });

  it('gives one tick per 16.7 ms frame and 60 per second', () => {
    expect(run([16.7, 16.7, 16.7])).toEqual([1, 1, 1]);
    expect(run(Array<number>(60).fill(1000 / 60)).reduce((a, b) => a + b)).toBe(60);
  });

  it('gives two ticks per 33.4 ms frame', () => {
    expect(run([33.4, 33.4, 33.4])).toEqual([2, 2, 2]);
  });

  it('runs at most 5 ticks for a 500 ms frame and drops the rest', () => {
    expect(run([500, 8, 16.7])).toEqual([5, 0, 1]);
  });

  it('reports the fraction of the next tick and ignores bad deltas', () => {
    const ticker = new Ticker();
    ticker.advance(25);
    expect(ticker.alpha).toBeCloseTo(0.5);
    expect(ticker.advance(Number.NaN)).toBe(0);
    expect(ticker.advance(-100)).toBe(0);
    expect(ticker.alpha).toBeCloseTo(0.5);
  });
});

describe('splitDrag', () => {
  // An arena radius of 200 px makes 1 px equal 50 units.
  it('converts px to arena units', () => {
    expect(splitDrag({ x: 1, y: -1.5 }, 1, 200)).toEqual([{ x: 50, y: -75 }]);
  });

  it('splits the motion across ticks without losing units to rounding', () => {
    const parts = splitDrag({ x: 2, y: 0 }, 3, 200);
    expect(parts.map((p) => p.x)).toEqual([33, 34, 33]);
  });

  it('caps each tick and does not bank the excess', () => {
    expect(splitDrag({ x: 100, y: 0 }, 2, 200)).toEqual([
      { x: 140, y: 0 },
      { x: 140, y: 0 },
    ]);
  });

  it('gives the motion left at release to one tick, then stops', () => {
    expect(splitDrag({ x: 2, y: 0 }, 3, 200, true)).toEqual([
      { x: 100, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
    expect(splitDrag({ x: 100, y: 0 }, 2, 200, true).map((p) => p.x)).toEqual([140, 0]);
  });

  it('returns integers, zeros without motion, and nothing for zero ticks', () => {
    const [part] = splitDrag({ x: 0.337, y: 0.911 }, 1, 173);
    expect(Number.isInteger(part?.x) && Number.isInteger(part?.y)).toBe(true);
    expect(splitDrag({ x: 0, y: 0 }, 1, 200)).toEqual([{ x: 0, y: 0 }]);
    expect(splitDrag({ x: 5, y: 5 }, 0, 200)).toEqual([]);
  });
});

describe('keyVector', () => {
  it('moves at the cap, and (98, 98) diagonally', () => {
    expect(keyVector(1, 0)).toEqual({ x: 140, y: 0 });
    expect(keyVector(0, -1)).toEqual({ x: 0, y: -140 });
    expect(keyVector(1, 1)).toEqual({ x: 98, y: 98 });
    expect(keyVector(-1, -1)).toEqual({ x: -98, y: -98 });
    expect(keyVector(0, 0)).toEqual({ x: 0, y: 0 });
  });
});
