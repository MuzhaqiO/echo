import { describe, expect, it } from 'vitest';
import { QUICK_CATCH_TICKS, SHARE_STEADY_TICKS } from '../../src/logic/config';
import { catchSquare, shareDay, shareText } from '../../src/logic/share';

describe('shareText', () => {
  it('names the day, the score and one square per catch', () => {
    const text = shareText({ day: '2026-12-29', catches: 3, streak: 4, catchTicks: [30, 200, 500], end: 'hunter', powers: 1, url: 'https://example.test/echo/' });
    expect(text).toBe('Echo daily · 29 Dec 2026\n⭐ 3 catches · 🔥 4-day streak · ⚡ 1 power\n🟩🟨🟧👹\nhttps://example.test/echo/');
  });
  it('wraps the squares ten to a line and leaves out powers when none were used', () => {
    const text = shareText({ day: '2027-01-05', catches: 12, streak: 1, catchTicks: Array<number>(12).fill(10), end: 'time', powers: 0, url: 'u' });
    expect(text.split('\n')).toEqual(['Echo daily · 5 Jan 2027', '⭐ 12 catches · 🔥 1-day streak', '🟩'.repeat(10), '🟩🟩⏰', 'u']);
  });
});

describe('catchSquare and shareDay', () => {
  it('colours by catch time', () => {
    expect([catchSquare(QUICK_CATCH_TICKS - 1), catchSquare(QUICK_CATCH_TICKS), catchSquare(SHARE_STEADY_TICKS)]).toEqual(['🟩', '🟨', '🟧']);
  });
  it('formats the day', () => {
    expect(shareDay('2026-02-01')).toBe('1 Feb 2026');
  });
});
