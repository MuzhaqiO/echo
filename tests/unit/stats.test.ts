import { describe, expect, it } from 'vitest';
import { applyStats, favouritePower, formatPlayTime, NO_STATS, parseStats } from '../../src/logic/stats';

describe('applyStats', () => {
  it('adds counts and keeps the higher best', () => {
    const a = applyStats(NO_STATS, { add: { catches: 3, playTicks: 120 }, best: { mostEchoes: 4 } });
    const b = applyStats(a, { add: { catches: 2 }, best: { mostEchoes: 2 } });
    expect([b.catches, b.playTicks, b.mostEchoes]).toEqual([5, 120, 4]);
  });
  it('returns the same object when nothing changes', () => {
    expect(applyStats(NO_STATS, {})).toBe(NO_STATS);
    expect(applyStats(NO_STATS, { add: { catches: 0 }, best: { mostEchoes: 0 } })).toBe(NO_STATS);
  });
});

describe('parseStats', () => {
  it('repairs broken values and keeps good ones', () => {
    const stats = parseStats({ catches: 12.7, clears: -3, nearMisses: 'x', mostEchoes: 9, unknown: 4 });
    expect([stats.catches, stats.clears, stats.nearMisses, stats.mostEchoes]).toEqual([12, 0, 0, 9]);
    expect(parseStats(null)).toEqual(NO_STATS);
  });
});

describe('formatPlayTime and favouritePower', () => {
  it('formats play time', () => {
    expect(formatPlayTime(60 * 450, 60)).toBe('7 m 30 s');
    expect(formatPlayTime(60 * 7500, 60)).toBe('2 h 05 m');
  });
  it('names the power used most', () => {
    expect(favouritePower(NO_STATS)).toBeNull();
    expect(favouritePower({ ...NO_STATS, slowUsed: 2, magnetUsed: 5 })).toBe('magnet');
  });
});
