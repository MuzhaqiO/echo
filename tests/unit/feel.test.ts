import { describe, expect, it } from 'vitest';
import { comboBonus, dangerLevel, inWarning, isQuickCatch, nextCombo, timeLeft, warnBeep } from '../../src/logic/feel';

describe('feel', () => {
  it('calls catches before tick 90 quick', () => {
    expect([0, 89, 90, 400].map(isQuickCatch)).toEqual([true, true, false, false]);
  });

  it('empties the timer over the loop', () => {
    expect([0, 240, 480, 600].map((t) => timeLeft(t))).toEqual([1, 0.5, 0, 0]);
  });

  it('warns in the last 120 ticks and beeps every 30', () => {
    expect([359, 360, 479].map((t) => inWarning(t))).toEqual([false, true, true]);
    const beeps = Array.from({ length: 480 }, (_, t) => t).filter((t) => warnBeep(t));
    expect(beeps).toEqual([360, 390, 420, 450]);
  });
  it('follows a longer or shorter loop', () => {
    expect(timeLeft(300, 600)).toBe(0.5);
    expect(inWarning(299, 420)).toBe(false);
    expect(inWarning(300, 420)).toBe(true);
    expect(warnBeep(480, 600)).toBe(true);
    expect(warnBeep(360, 600)).toBe(false);
  });
});

describe('catch combo', () => {
  it('counts quick catches in a row and pays from the second, capped', () => {
    let combo = 0;
    const bonuses: number[] = [];
    for (const quick of [true, true, true, false, true, true, true, true, true, true, true]) {
      combo = nextCombo(combo, quick);
      bonuses.push(quick ? comboBonus(combo) : 0);
    }
    expect(bonuses).toEqual([0, 1, 2, 0, 0, 1, 2, 3, 4, 4, 4]);
    expect(comboBonus(0)).toBe(0);
    expect(comboBonus(1)).toBe(0);
  });
});

describe('danger glow', () => {
  it('is 0 far away, rises as an echo nears and is 1 at the hit distance', () => {
    expect(dangerLevel(2000, 1000)).toBe(0);
    expect(dangerLevel(1900, 1000)).toBe(0);
    expect(dangerLevel(1450, 1000)).toBeCloseTo(0.5);
    expect(dangerLevel(1000, 1000)).toBe(1);
    expect(dangerLevel(200, 1000)).toBe(1);
    expect(dangerLevel(1200, 1000)).toBeGreaterThan(dangerLevel(1600, 1000));
  });
  it('is 0 for a bad hit distance or distance', () => {
    expect(dangerLevel(500, 0)).toBe(0);
    expect(dangerLevel(Number.NaN, 1000)).toBe(0);
  });
});
