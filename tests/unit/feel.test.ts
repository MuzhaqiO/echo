import { describe, expect, it } from 'vitest';
import { inWarning, isQuickCatch, timeLeft, warnBeep } from '../../src/logic/feel';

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
