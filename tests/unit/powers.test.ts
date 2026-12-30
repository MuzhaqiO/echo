import { describe, expect, it } from 'vitest';
import { activePower, ghostsStill, ghostTime, pickPower, POWERS, powersShown, powerTicks } from '../../src/logic/powers';

describe('pickPower', () => {
  it('is the same for a seed and gives every power across runs', () => {
    expect(pickPower(42, 0)).toBe(pickPower(42, 0));
    const seen = new Set(Array.from({ length: 64 }, (_, i) => pickPower(i * 7919, i % 3)));
    expect([...seen].sort()).toEqual([...POWERS].sort());
  });
});

describe('ghostTime', () => {
  it('is run time with no power used', () => {
    expect(ghostTime([], 500)).toBe(500);
  });
  it('stops through a freeze, then carries on', () => {
    const freeze = [{ power: 'freeze' as const, start: 100, ticks: powerTicks('freeze') }];
    expect(ghostTime(freeze, 100)).toBe(100);
    expect(ghostTime(freeze, 150)).toBe(100);
    expect(ghostTime(freeze, 100 + powerTicks('freeze'))).toBe(100);
    expect(ghostTime(freeze, 100 + powerTicks('freeze') + 7)).toBe(107);
    expect(ghostsStill(freeze, 99)).toBe(false);
    expect(ghostsStill(freeze, 100)).toBe(true);
    expect(ghostsStill(freeze, 100 + powerTicks('freeze'))).toBe(false);
  });
  it('runs at half speed through a slow-mo, and never goes back', () => {
    const slow = [{ power: 'slow' as const, start: 0, ticks: powerTicks('slow') }];
    const times = Array.from({ length: powerTicks('slow') + 3 }, (_, t) => ghostTime(slow, t));
    for (let t = 1; t < times.length; t++) expect((times[t] ?? 0) - (times[t - 1] ?? 0)).toBeGreaterThanOrEqual(0);
    expect(ghostTime(slow, powerTicks('slow'))).toBe(powerTicks('slow') / 2);
  });
  it('is not changed by a ghost walk or a magnet', () => {
    expect(ghostTime([{ power: 'phase', start: 0, ticks: 180 }, { power: 'magnet', start: 200, ticks: 300 }], 600)).toBe(600);
  });
});

describe('activePower', () => {
  it('names the power in use and its ticks left', () => {
    const windows = [{ power: 'magnet' as const, start: 50, ticks: powerTicks('magnet') }];
    expect(activePower(windows, 49)).toBeNull();
    expect(activePower(windows, 50)).toEqual({ power: 'magnet', left: powerTicks('magnet'), ticks: powerTicks('magnet') });
    expect(activePower(windows, 50 + powerTicks('magnet'))).toBeNull();
    expect(activePower([], 0)).toBeNull();
  });
});

describe('powerTicks', () => {
  it('grows with the upgrade level, up to the top level', () => {
    expect([0, 1, 2, 3, 9].map((level) => powerTicks('freeze', level))).toEqual([180, 216, 252, 288, 288]);
    expect(powerTicks('magnet', 2)).toBe(420);
  });
});

describe('powersShown', () => {
  it('hides powers in rounds 1 to 4 until a round from 5 on has been cleared', () => {
    expect([1, 4, 5, 9].map((r) => powersShown(r, []))).toEqual([false, false, true, true]);
    expect(powersShown(2, [3, 3, 3, 3])).toBe(false);
    expect(powersShown(2, [3, 3, 3, 3, 1])).toBe(true);
    expect(powersShown(1, [0, 0, 0, 0, 0, 0, 2])).toBe(true);
  });
});
