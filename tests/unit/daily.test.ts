import { describe, expect, it } from 'vitest';
import {
  canPlayScored,
  currentStreak,
  dailyCoins,
  daysBetween,
  finishScored,
  formatWait,
  msUntilUtcMidnight,
  startScored,
  streakAfter,
} from '../../src/logic/daily';
import { freshSave } from '../../src/logic/save';

const fresh = freshSave().daily;

describe('daily', () => {
  it('counts days between UTC day keys, across months and years', () => {
    expect(daysBetween('2026-12-28', '2026-12-29')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
    expect(daysBetween('2026-12-28', '2026-12-28')).toBe(0);
  });

  it('grows the streak on the next day, keeps it on the same day, resets it after a gap', () => {
    expect(streakAfter(null, '2026-12-28', 0)).toBe(1);
    expect(streakAfter('2026-12-27', '2026-12-28', 4)).toBe(5);
    expect(streakAfter('2026-12-28', '2026-12-28', 4)).toBe(4);
    expect(streakAfter('2026-12-26', '2026-12-28', 4)).toBe(1);
    expect(currentStreak({ ...fresh, lastDay: '2026-12-27', streak: 4 }, '2026-12-28')).toBe(4);
    expect(currentStreak({ ...fresh, lastDay: '2026-12-25', streak: 4 }, '2026-12-28')).toBe(0);
  });

  it('allows one scored try a day, used as soon as it starts', () => {
    expect(canPlayScored(fresh, '2026-12-28')).toBe(true);
    const started = startScored({ ...fresh, lastDay: '2026-12-27', streak: 2, best: 9 }, '2026-12-28');
    expect(started).toEqual({ lastDay: '2026-12-28', streak: 3, lastCatches: 0, best: 9 });
    expect(canPlayScored(started, '2026-12-28')).toBe(false);
    expect(canPlayScored(started, '2026-12-29')).toBe(true);
    expect(finishScored(started, 12)).toEqual({ ...started, lastCatches: 12, best: 12 });
    expect(finishScored(started, 4).best).toBe(9);
  });

  it('pays 1 coin per catch and 5 per streak day up to 7', () => {
    expect(dailyCoins(10, 1)).toBe(15);
    expect(dailyCoins(10, 30)).toBe(45);
    expect(dailyCoins(0, 0)).toBe(0);
  });

  it('counts down to the next UTC midnight', () => {
    expect(msUntilUtcMidnight(new Date('2026-12-28T23:00:00Z'))).toBe(3_600_000);
    expect(msUntilUtcMidnight(new Date('2026-12-31T00:00:00Z'))).toBe(86_400_000);
    expect(formatWait(3_600_000 * 5 + 12 * 60_000)).toBe('5h 12m');
    expect(formatWait(59_000)).toBe('1m');
  });
});
