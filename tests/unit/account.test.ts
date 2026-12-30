import { describe, expect, it } from 'vitest';
import { cleanName, displayName, guestName, hasProgress, isWelcomed, NAME_MAX, pickSave, profileSummary } from '../../src/logic/account';
import { freshSave, parseSave, resetProgress, type Save } from '../../src/logic/save';

const played = (savedAt: number): Save => {
  const save = freshSave();
  return { ...save, progress: { ...save.progress, stars: [3, 2], coins: 40 }, savedAt };
};

describe('names', () => {
  it('cleans typed names', () => {
    expect(cleanName('  Ana   Maria ')).toBe('Ana Maria');
    expect(cleanName('<b>Bo</b>')).toBe('bBo/b');
    expect(cleanName('a\u0000b\u200bc')).toBe('abc');
    expect(cleanName('x'.repeat(40))).toHaveLength(NAME_MAX);
    expect(cleanName('    ')).toBe('');
    expect(cleanName('🙂'.repeat(20))).toHaveLength(NAME_MAX);
    expect(cleanName('🙂'.repeat(20))).toBe('🙂'.repeat(NAME_MAX / 2));
    expect(cleanName('abcdefghijklmno🙂')).toBe('abcdefghijklmno');
  });
  it('makes guest names and shows a name', () => {
    expect(guestName(0)).toBe('Guest 1000');
    expect(guestName(12345)).toMatch(/^Guest \d{4}$/);
    expect(guestName(-7.9)).toBe('Guest 1007');
    const save = freshSave();
    expect(displayName(save)).toBe('Guest');
    expect(isWelcomed(save)).toBe(false);
    const named = { ...save, profile: { name: 'Ana' } };
    expect(displayName(named)).toBe('Ana');
    expect(isWelcomed(named)).toBe(true);
  });
  it('keeps the name through parse and reset, cleaned', () => {
    const save = { ...freshSave(), profile: { name: '  Ana<> ' }, savedAt: 123 };
    const back = parseSave(JSON.stringify(save));
    expect(back.profile.name).toBe('Ana');
    expect(back.savedAt).toBe(123);
    expect(parseSave(JSON.stringify({ ...save, profile: 5, savedAt: -1 }))).toMatchObject({ profile: { name: '' }, savedAt: 0 });
    expect(resetProgress(played(9)).profile).toEqual({ name: '' });
    expect(resetProgress({ ...played(9), profile: { name: 'Bo' } }).profile.name).toBe('Bo');
  });
});

describe('pickSave', () => {
  it('keeps local without a cloud copy, else the newer one, the cloud on a tie', () => {
    expect(pickSave(played(5), null)).toBe('local');
    expect(pickSave(played(5), played(9))).toBe('cloud');
    expect(pickSave(played(9), played(5))).toBe('local');
    expect(pickSave(played(5), played(5))).toBe('cloud');
  });
  it('never trades progress for an empty copy', () => {
    const empty = { ...freshSave(), savedAt: 99 };
    expect(hasProgress(empty)).toBe(false);
    expect(pickSave(played(1), empty)).toBe('local');
    expect(pickSave({ ...freshSave(), savedAt: 99 }, played(1))).toBe('cloud');
  });
});

describe('profileSummary', () => {
  it('counts money, stars, looks, ghosts and bests', () => {
    const base = played(1);
    const save: Save = {
      ...base,
      progress: { ...base.progress, owned: [...base.progress.owned, 'specs', 'bow'], equipped: { ...base.progress.equipped, echo: 'bow' } },
      badges: ['first-star'],
      daily: { ...base.daily, streak: 3, best: 12 },
      endless: { ...base.endless, best: { easy: 4, normal: 9, hard: 0 } },
    };
    const summary = profileSummary(save);
    expect(summary).toMatchObject({ coins: 40, stars: 5, roundsCleared: 2, dailyStreak: 3, bestDaily: 12, endlessBest: { easy: 4, normal: 9, hard: 0 } });
    expect(summary.badges.owned).toBe(1);
    expect(summary.looks.echo.owned).toBe(2);
    expect(summary.echoSkins.filter((s) => s.owned).map((s) => s.id)).toEqual(['specs', 'bow']);
    expect(summary.echoSkins.find((s) => s.worn)?.id).toBe('bow');
    expect(summary.looks.colour.owned).toBeGreaterThanOrEqual(1);
  });
});
