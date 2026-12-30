import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cloud, CloudDoc } from '../../src/online/cloud';
import { AccountSync } from '../../src/online/sync';
import { freshSave, type Save } from '../../src/logic/save';
import { SaveStore, type KeyValueStore } from '../../src/storage';

class Memory implements KeyValueStore {
  items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

class FakeCloud implements Cloud {
  docs = new Map<string, CloudDoc>();
  stores = 0;
  fail = false;
  async signIn(): Promise<string> {
    if (this.fail) throw new Error('offline');
    return 'u1';
  }
  async load(uid: string): Promise<CloudDoc | null> {
    if (this.fail) throw new Error('offline');
    return this.docs.get(uid) ?? null;
  }
  async store(uid: string, doc: CloudDoc): Promise<void> {
    if (this.fail) throw new Error('offline');
    this.stores++;
    this.docs.set(uid, doc);
  }
}

const named = (save: Save, coins: number): Save => ({ ...save, profile: { name: 'Ana' }, progress: { ...save.progress, coins } });

function setup(cloud: FakeCloud | null, clock = { t: 1000 }) {
  const store = new SaveStore(new Memory(), () => clock.t);
  const wins: number[] = [];
  const sync = new AccountSync(store, cloud ? async () => cloud : null, { debounceMs: 4000, onCloudWin: () => wins.push(1) });
  return { store, sync, wins, clock };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('account sync', () => {
  it('does nothing without a project or before the welcome', async () => {
    const off = setup(null);
    off.store.update((s) => named(s, 5));
    await off.sync.start();
    expect(off.sync.status).toBe('offline');
    const cloud = new FakeCloud();
    const early = setup(cloud);
    await early.sync.start();
    expect(early.sync.status).toBe('offline');
    expect(cloud.stores).toBe(0);
  });

  it('uploads this device\'s progress the first time', async () => {
    const cloud = new FakeCloud();
    const { store, sync } = setup(cloud);
    store.update((s) => named(s, 30));
    await sync.start();
    expect(sync.status).toBe('synced');
    const doc = cloud.docs.get('u1');
    expect(doc?.name).toBe('Ana');
    expect(JSON.parse(doc?.save ?? '{}').progress.coins).toBe(30);
  });

  it('takes the account\'s newer copy and redraws', async () => {
    const cloud = new FakeCloud();
    const newer = { ...named(freshSave(), 500), savedAt: 9000 };
    cloud.docs.set('u1', { name: 'Ana', save: JSON.stringify(newer), savedAt: 9000 });
    const { store, sync, wins } = setup(cloud);
    store.update((s) => named(s, 3));
    await sync.start();
    expect(store.save.progress.coins).toBe(500);
    expect(store.save.savedAt).toBe(9000);
    expect(wins).toHaveLength(1);
    expect(cloud.stores).toBe(0);
  });

  it('writes changes once, a few seconds after the last one', async () => {
    const cloud = new FakeCloud();
    const { store, sync, clock } = setup(cloud);
    store.update((s) => named(s, 1));
    await sync.start();
    const before = cloud.stores;
    for (let i = 0; i < 5; i++) {
      clock.t += 100;
      store.update((s) => ({ ...s, progress: { ...s.progress, coins: s.progress.coins + 1 } }));
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(cloud.stores).toBe(before);
    await vi.advanceTimersByTimeAsync(4000);
    expect(cloud.stores).toBe(before + 1);
    expect(JSON.parse(cloud.docs.get('u1')?.save ?? '{}').progress.coins).toBe(6);
  });

  it('flushes at once when asked (page hidden)', async () => {
    const cloud = new FakeCloud();
    const { store, sync } = setup(cloud);
    store.update((s) => named(s, 1));
    await sync.start();
    store.update((s) => ({ ...s, progress: { ...s.progress, coins: 77 } }));
    await sync.flush();
    expect(JSON.parse(cloud.docs.get('u1')?.save ?? '{}').progress.coins).toBe(77);
  });

  it('keeps playing through errors and catches up later', async () => {
    const cloud = new FakeCloud();
    cloud.fail = true;
    const { store, sync } = setup(cloud);
    store.update((s) => named(s, 8));
    await sync.start();
    expect(sync.status).toBe('error');
    expect(store.save.progress.coins).toBe(8);
    cloud.fail = false;
    store.update((s) => ({ ...s, progress: { ...s.progress, coins: 9 } }));
    await vi.advanceTimersByTimeAsync(4000);
    expect(sync.status).toBe('synced');
    expect(JSON.parse(cloud.docs.get('u1')?.save ?? '{}').progress.coins).toBe(9);
  });

  it('gives up on a cloud that never answers, then tries again later', async () => {
    const cloud = new FakeCloud();
    let hang = true;
    const load = cloud.load.bind(cloud);
    cloud.load = (uid) => (hang ? new Promise(() => {}) : load(uid));
    const { store, sync } = setup(cloud);
    store.update((s) => named(s, 4));
    const started = sync.start();
    await vi.advanceTimersByTimeAsync(15000);
    await started;
    expect(sync.status).toBe('error');
    hang = false;
    store.update((s) => ({ ...s, progress: { ...s.progress, coins: 5 } }));
    await vi.advanceTimersByTimeAsync(4000);
    expect(sync.status).toBe('synced');
  });
});
