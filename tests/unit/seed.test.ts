import { describe, expect, it } from 'vitest';
import { dailySeed, dayKey, weekKey } from '../../src/logic/seed';

const utc = (iso: string): Date => new Date(iso);

describe('dailySeed', () => {
  it('is the same for the whole UTC day and changes at midnight', () => {
    expect(dailySeed(utc('2026-12-28T00:00:00Z'))).toBe(2_892_229_608);
    expect(dailySeed(utc('2026-12-28T23:59:59Z'))).toBe(2_892_229_608);
    expect(dailySeed(utc('2026-12-29T00:00:00Z'))).toBe(2_909_007_227);
  });
});

describe('dayKey and weekKey', () => {
  it('use the UTC day and the ISO week year', () => {
    for (const [time, day, week] of [
      ['2026-12-28T00:00:00Z', '2026-12-28', '2026-W53'],
      ['2027-01-03T23:59:59Z', '2027-01-03', '2026-W53'],
      ['2027-01-04T00:00:00Z', '2027-01-04', '2027-W01'],
    ] as const) {
      expect([dayKey(utc(time)), weekKey(utc(time))]).toEqual([day, week]);
    }
  });
});
