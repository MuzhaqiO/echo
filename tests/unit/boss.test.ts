import { describe, expect, it } from 'vitest';
import { GHOST_PHASE_IN_TICKS, REVERSE_PHASE_IN_TICKS, ROUND_TICKS, SHRINK_MAX, STAR_DRIFT_SPEED } from '../../src/logic/config';
import { bossFor, driftFor, driftStep, pullInside, shrinkInset } from '../../src/logic/boss';
import { fieldFor, insideField } from '../../src/logic/fields';
import { createRun, step } from '../../src/logic/sim';

const ORIGIN = { x: 0, y: 0 };

describe('bossFor', () => {
  it('makes every 10th round a boss, in turn, with lights out and reverse from round 40', () => {
    expect([9, 10, 11, 20, 30, 40, 50, 60, 0].map(bossFor)).toEqual([null, 'drift', null, 'shrink', 'rush', 'dark', 'reverse', 'drift', null]);
  });
  it('puts drift on the oval, shrink on the rect, rush on the cross, lights out on the blob and reverse on the hexagon', () => {
    expect([10, 20, 30, 40, 50, 60].map(fieldFor)).toEqual(['oval', 'rect', 'cross', 'blob', 'hexagon', 'oval']);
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
    const p = pullInside('rect', { x: 15_500, y: -8_500 }, SHRINK_MAX + 800);
    expect(insideField('rect', p.x, p.y, SHRINK_MAX + 800)).toBe(true);
    expect(pullInside('rect', { x: 10, y: 0 }, 900)).toEqual({ x: 10, y: 0 });
  });
});

describe('drifting star', () => {
  it('moves at the drift speed and bounces, staying inside', () => {
    let state = { at: { x: 0, y: 0 }, drift: driftFor(7, 1) };
    for (let t = 0; t < 2_000; t++) {
      state = driftStep('oval', state.at, state.drift, 1_000);
      expect(insideField('oval', state.at.x, state.at.y, 1_000)).toBe(true);
    }
    expect(Math.hypot(state.drift.x, state.drift.y)).toBeLessThanOrEqual(STAR_DRIFT_SPEED + 1);
  });
  it('picks the same drift for the same seed and loop', () => {
    expect(driftFor(3, 4)).toEqual(driftFor(3, 4));
  });
});

describe('reverse', () => {
  it('replays an echo from its end, backwards, and keeps it harmless twice as long', () => {
    const star = { x: 4_200, y: 0 };
    const options = { sparkFor: (loop: number) => (loop === 1 ? star : { x: -12_000, y: 0 }), noChaser: true } as const;
    const plain = createRun(1, options);
    const reverse = createRun(1, { ...options, boss: 'reverse' });
    for (const run of [plain, reverse]) {
      expect(run.nextEchoSpot()).toEqual(run === reverse ? star : ORIGIN);
      for (let i = 0; i < 60 && run.loop === 1; i++) step(run, { x: 110, y: 0 });
      expect(run.loop).toBe(2);
    }
    expect(plain.ghostPosition(0, 0)).toEqual({ x: 110, y: 0 }); // its first step
    expect(reverse.ghostPosition(0, 0)).toEqual(reverse.dot);
    expect(reverse.ghostPosition(0, 10).x).toBeLessThan(reverse.dot.x);
    expect([plain.ghostSolid(0, GHOST_PHASE_IN_TICKS), reverse.ghostSolid(0, GHOST_PHASE_IN_TICKS)]).toEqual([true, false]);
    expect(reverse.ghostSolid(0, REVERSE_PHASE_IN_TICKS)).toBe(true);
  });
});
