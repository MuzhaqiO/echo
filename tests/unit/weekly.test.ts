import { describe, expect, it } from 'vitest';
import { fieldFor } from '../../src/logic/fields';
import { parseSave, SAVE_VERSION } from '../../src/logic/save';
import { weekKey } from '../../src/logic/seed';
import { FRESH_WEEKLY, msUntilNextWeek, parseWeekly, recordWeekly, WEEKLY_ROUNDS, WEEKLY_TWISTS, weeklyBest, weeklySetup } from '../../src/logic/weekly';

describe('weekly challenge', () => {
  it('gives every day of a week the same setup, and weeks different ones', () => {
    const monday = weekKey(new Date(Date.UTC(2026, 11, 28)));
    const sunday = weekKey(new Date(Date.UTC(2027, 0, 3, 23, 59)));
    expect(monday).toBe(sunday);
    expect(weeklySetup(monday)).toEqual(weeklySetup(sunday));
    const setups = Array.from({ length: 30 }, (_, i) => weeklySetup(weekKey(new Date(Date.UTC(2027, 0, 4 + 7 * i)))));
    expect(new Set(setups.map((s) => s.seed)).size).toBe(30);
    for (const setup of setups) {
      expect(WEEKLY_ROUNDS).toContain(setup.round);
      expect(WEEKLY_TWISTS).toContain(setup.twist);
      expect(setup.round % 10).not.toBe(0);
    }
    expect(new Set(setups.map((s) => fieldFor(s.round))).size).toBeGreaterThan(4);
    expect(new Set(setups.map((s) => s.twist)).size).toBe(WEEKLY_TWISTS.length);
  });

  it('keeps the week best, starts again in a new week', () => {
    let state = recordWeekly(FRESH_WEEKLY, '2027-W01', 4);
    state = recordWeekly(state, '2027-W01', 2);
    expect(state).toEqual({ week: '2027-W01', best: 4, tries: 2 });
    expect(weeklyBest(state, '2027-W01')).toBe(4);
    expect(weeklyBest(state, '2027-W02')).toBe(0);
    expect(recordWeekly(state, '2027-W02', 1)).toEqual({ week: '2027-W02', best: 1, tries: 1 });
  });

  it('counts down to Monday 00:00 UTC', () => {
    expect(msUntilNextWeek(new Date(Date.UTC(2027, 0, 3, 23, 0)))).toBe(3_600_000);
    expect(msUntilNextWeek(new Date(Date.UTC(2027, 0, 4, 0, 0)))).toBe(7 * 86_400_000);
  });

  it('repairs a saved record', () => {
    expect(parseWeekly({ week: '2027-W01', best: 3.6, tries: -1 })).toEqual({ week: '2027-W01', best: 3, tries: 0 });
    expect(parseWeekly({ week: 'soon', best: 3 })).toEqual(FRESH_WEEKLY);
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION })).weekly).toEqual(FRESH_WEEKLY);
  });
});
