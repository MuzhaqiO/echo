import { describe, expect, it } from 'vitest';
import { freshSave, parseSave, resetProgress, SAVE_VERSION, stepMusicVolume } from '../../src/logic/save';
import { SAVE_KEY, SaveStore, type KeyValueStore } from '../../src/storage';

class FakeStore implements KeyValueStore {
  readonly items = new Map<string, string>();
  failWrites = false;
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('full', 'QuotaExceededError');
    this.items.set(key, value);
  }
}

describe('save', () => {
  it('gives a fresh save for missing, corrupt or other-version data', () => {
    const fresh = freshSave();
    expect(parseSave(null)).toEqual(fresh);
    expect(parseSave('{not json')).toEqual(fresh);
    expect(parseSave('[1,2]')).toEqual(fresh);
    expect(parseSave(JSON.stringify({ ...fresh, version: 99 }))).toEqual(fresh);
  });

  it('round-trips a save and repairs broken fields', () => {
    const save = freshSave();
    const good = {
      ...save,
      progress: { ...save.progress, stars: [3, 2], coins: 40, shields: 2, owned: ['coral', 'mint'], equipped: { colour: 'mint', hat: null, trail: null, echo: null } },
      daily: { lastDay: '2026-12-28', streak: 3, lastCatches: 9, best: 14 },
      seen: ['move', 'echo'],
      missions: { day: '2026-12-29', ids: ['catch-15', 'close-5', 'daily'], progress: [4, 5, 0], done: [false, true, false] },
    };
    expect(parseSave(JSON.stringify(good))).toEqual(good);
    const broken = parseSave(
      JSON.stringify({
        version: SAVE_VERSION,
        progress: { stars: [3, 7, 'x', -1], coins: -5, shields: 50, owned: 'all', equipped: { colour: 'gold', hat: 'crown' } },
        daily: { lastDay: 'yesterday', streak: 1.5 },
        settings: { sound: 'loud', vibration: false, colourBlind: 'yes' },
        seen: ['move', 'move', 'nonsense', 3],
      }),
    );
    expect(broken.seen).toEqual(['move']);
    expect(broken.missions).toEqual(save.missions);
    const odd = (missions: unknown): unknown => parseSave(JSON.stringify({ version: SAVE_VERSION, missions })).missions;
    expect(odd({ day: '2026-12-29', ids: ['catch-15', 'nope', 'daily'], progress: [1, 1, 1], done: [] })).toEqual(save.missions);
    expect(odd({ day: '2026-12-29', ids: ['catch-15', 'close-5', 'daily'], progress: [99, -1, 'x'], done: [true] })).toEqual({
      day: '2026-12-29',
      ids: ['catch-15', 'close-5', 'daily'],
      progress: [0, 0, 0],
      done: [true, false, false],
    });
    expect(broken.progress).toEqual({ ...save.progress, stars: [3, 0, 0, 0], coins: 0, shields: 0 });
    expect(broken.daily).toEqual(save.daily);
    expect(broken.settings).toEqual({ sound: true, music: true, musicVolume: 70, vibration: false, colourBlind: false, reducedMotion: false, bigText: false, leftHanded: false });
    const volume = (v: unknown): number => parseSave(JSON.stringify({ version: SAVE_VERSION, settings: { musicVolume: v } })).settings.musicVolume;
    expect([volume(44), volume(-5), volume(250), volume('x')]).toEqual([40, 0, 100, 70]);
  });
});

describe('storage', () => {
  it('writes the save under one key and reads it back', () => {
    const fake = new FakeStore();
    const store = new SaveStore(fake);
    expect(store.save).toEqual(freshSave());
    store.update((s) => ({ ...s, progress: { ...s.progress, coins: 12 } }));
    expect([...fake.items.keys()]).toEqual([SAVE_KEY]);
    expect(new SaveStore(fake).save.progress.coins).toBe(12);
  });

  it('never throws without storage, on quota errors or on read errors', () => {
    const none = new SaveStore(null);
    expect(none.write(freshSave())).toBe(false);
    const full = new FakeStore();
    full.failWrites = true;
    const store = new SaveStore(full);
    expect(store.update((s) => ({ ...s, progress: { ...s.progress, coins: 5 } })).progress.coins).toBe(5);
    const throwing: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(new SaveStore(throwing).save).toEqual(freshSave());
  });
});

describe('resetProgress', () => {
  it('clears progress, the daily and coins but keeps settings and seen hints', () => {
    const save = freshSave();
    const played = {
      ...save,
      progress: { ...save.progress, stars: [3, 3], coins: 99, shields: 2 },
      daily: { lastDay: '2026-12-28', streak: 2, lastCatches: 4, best: 9 },
      settings: { sound: false, music: true, musicVolume: 30, vibration: false, colourBlind: true, reducedMotion: true, bigText: false, leftHanded: true },
      seen: ['move'],
    };
    const reset = resetProgress(played);
    expect(reset.progress).toEqual(save.progress);
    expect(reset.daily).toEqual(save.daily);
    expect(reset.settings).toEqual(played.settings);
    expect(reset.seen).toEqual(['move']);
  });
});

describe('stepMusicVolume', () => {
  it('moves in steps of 10 and stays from 0 to 100', () => {
    expect([stepMusicVolume(70, 1), stepMusicVolume(70, -1), stepMusicVolume(100, 1), stepMusicVolume(0, -1)]).toEqual([80, 60, 100, 0]);
  });
});

describe('saved badges', () => {
  it('keeps known badge ids once each', () => {
    const save = parseSave(JSON.stringify({ version: SAVE_VERSION, badges: ['first-star', 'nope', 'first-star', 7, 'hour'] }));
    expect(save.badges).toEqual(['first-star', 'hour']);
  });
});

describe('saved power upgrades', () => {
  it('keeps levels from 0 to 3 and charges from 0 to 3; others are broken, so 0', () => {
    const progress = parseSave(
      JSON.stringify({ version: SAVE_VERSION, progress: { powerLevels: { freeze: 2, phase: 9, slow: -1, magnet: 'x' }, charges: 7 } }),
    ).progress;
    expect(progress.powerLevels).toEqual({ freeze: 2, phase: 0, slow: 0, magnet: 0, dash: 0, decoy: 0 });
    expect(progress.charges).toBe(0);
  });
});

describe('saved trails', () => {
  it('keeps an owned trail, drops others, and grants trails of earned badges', () => {
    const progress = { owned: ['coral', 'flames'], equipped: { colour: 'coral', hat: null, trail: 'flames' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress })).progress.equipped.trail).toBe('flames');
    const notOwned = { ...progress, equipped: { ...progress.equipped, trail: 'comet' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress: notOwned })).progress.equipped.trail).toBeNull();
    const hatAsTrail = { owned: ['coral', 'flower'], equipped: { colour: 'coral', hat: null, trail: 'flower' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress: hatAsTrail })).progress.equipped.trail).toBeNull();
    const earned = parseSave(JSON.stringify({ version: SAVE_VERSION, badges: ['all-powers'], progress }));
    expect(earned.progress.owned).toContain('rainbow');
    const wornBadgeTrail = { ...progress, equipped: { ...progress.equipped, trail: 'rainbow' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, badges: ['all-powers'], progress: wornBadgeTrail })).progress.equipped.trail).toBe('rainbow');
  });
});

describe('saved echo skins', () => {
  it('keeps an owned skin, drops one not owned or not a skin', () => {
    const progress = { owned: ['coral', 'specs'], equipped: { colour: 'coral', hat: null, trail: null, echo: 'specs' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress })).progress.equipped.echo).toBe('specs');
    const notOwned = { ...progress, equipped: { ...progress.equipped, echo: 'mask' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress: notOwned })).progress.equipped.echo).toBeNull();
    const trailAsSkin = { owned: ['coral', 'flames'], equipped: { colour: 'coral', hat: null, trail: null, echo: 'flames' } };
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress: trailAsSkin })).progress.equipped.echo).toBeNull();
    expect(parseSave(JSON.stringify({ version: SAVE_VERSION, progress: { owned: ['coral'] } })).progress.equipped.echo).toBeNull();
  });
});

describe('save stamps', () => {
  it('stamps every write, never back in time, and tells listeners', () => {
    let clock = 1000;
    const store = new SaveStore(new FakeStore(), () => clock);
    const heard: number[] = [];
    store.onWrite((save) => heard.push(save.savedAt));
    store.update((s) => s);
    expect(store.save.savedAt).toBe(1000);
    clock = 500;
    store.update((s) => s);
    expect(store.save.savedAt).toBe(1001);
    expect(heard).toEqual([1000, 1001]);
    store.replace({ ...store.save, savedAt: 42 });
    expect(store.save.savedAt).toBe(42);
    expect(heard).toHaveLength(2);
  });
});
