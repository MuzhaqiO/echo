import { describe, expect, it } from 'vitest';
import { ROUND_TICKS, SHRINK_MAX, STAR_DRIFT_SPEED } from '../../src/logic/config';
import { bossFor, driftFor, driftStep, pullInside, shrinkInset } from '../../src/logic/boss';
import { fieldFor, insideField } from '../../src/logic/fields';

describe('bossFor', () => {
  it('makes every 10th round a boss, in turn', () => {
    expect([9, 10, 11, 20, 30, 40, 0].map(bossFor)).toEqual([null, 'drift', null, 'shrink', 'rush', 'drift', null]);
  });
  it('puts each twist on a convex field where it works (drift, shrink) and rush on the cross', () => {
    expect([fieldFor(10), fieldFor(20), fieldFor(30), fieldFor(40), fieldFor(50)]).toEqual(['hexagon', 'square', 'cross', 'hexagon', 'square']);
  });
});

describe('closing walls', () => {
  it('closes from 0 to SHRINK_MAX over a loop, never back', () => {
    const insets = Array.from({ length: ROUND_TICKS }, (_, t) => shrinkInset(t));
    expect(insets[0]).toBe(0);
    expect(insets.at(-1)).toBeLessThanOrEqual(SHRINK_MAX);
    expect(shrinkInset(ROUND_TICKS - 1)).toBeGreaterThan(SHRINK_MAX - 20);
    for (let t = 1; t < insets.length; t++) expect((insets[t] ?? 0) >= (insets[t - 1] ?? 0)).toBe(true);
  });
  it('pulls a star near the edge inside', () => {
    const p = pullInside('square', { x: 8_000, y: -7_500 }, SHRINK_MAX + 800);
    expect(insideField('square', p.x, p.y, SHRINK_MAX + 800)).toBe(true);
    expect(pullInside('square', { x: 10, y: 0 }, 900)).toEqual({ x: 10, y: 0 });
  });
});

describe('drifting star', () => {
  it('moves at the drift speed and bounces, staying inside', () => {
    let state = { at: { x: 0, y: 0 }, drift: driftFor(7, 1) };
    for (let t = 0; t < 2_000; t++) {
      state = driftStep('hexagon', state.at, state.drift, 1_000);
      expect(insideField('hexagon', state.at.x, state.at.y, 1_000)).toBe(true);
    }
    expect(Math.hypot(state.drift.x, state.drift.y)).toBeLessThanOrEqual(STAR_DRIFT_SPEED + 1);
  });
  it('picks the same drift for the same seed and loop', () => {
    expect(driftFor(3, 4)).toEqual(driftFor(3, 4));
  });
});
