import { describe, expect, it } from 'vitest';
import { addPoints, newScore } from '../../src/logic/score';

describe('score', () => {
  it('adds points and tracks the best', () => {
    const s = addPoints(addPoints(newScore(3), 2), 2);
    expect(s.points).toBe(4);
    expect(s.best).toBe(4);
  });

  it('rejects negative or fractional amounts', () => {
    expect(() => addPoints(newScore(), -1)).toThrow();
    expect(() => addPoints(newScore(), 0.5)).toThrow();
  });
});
