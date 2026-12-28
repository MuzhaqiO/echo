import { describe, expect, it } from 'vitest';
import { buyCosmetic, COSMETICS, equip, findCosmetic, isOwned, takeOffHat } from '../../src/logic/cosmetics';
import { freshProgress, type Progress } from '../../src/logic/progress';

const rich = (coins: number, stars: number[] = []): Progress => ({ ...freshProgress(), coins, stars });

describe('cosmetics', () => {
  it('has 6 colours and 6 hats with unique ids', () => {
    expect(COSMETICS.filter((c) => c.kind === 'colour')).toHaveLength(6);
    expect(COSMETICS.filter((c) => c.kind === 'hat')).toHaveLength(6);
    expect(new Set(COSMETICS.map((c) => c.id)).size).toBe(COSMETICS.length);
    for (const c of COSMETICS.filter((c) => c.kind === 'colour')) expect(c.body).toBeDefined();
  });

  it('buys with coins and refuses unknown, owned, unaffordable and star-locked items', () => {
    const before = rich(100);
    const copy = structuredClone(before);
    const bought = buyCosmetic(before, 'mint');
    expect(bought).toEqual({ ok: true, progress: { ...before, coins: 20, owned: ['coral', 'mint'] } });
    expect(before).toEqual(copy);
    expect(buyCosmetic(before, 'nope')).toEqual({ ok: false, reason: 'unknown' });
    expect(buyCosmetic(before, 'coral')).toEqual({ ok: false, reason: 'owned' });
    expect(buyCosmetic(before, 'tophat')).toEqual({ ok: false, reason: 'coins' });
    expect(buyCosmetic(before, 'crown')).toEqual({ ok: false, reason: 'locked' });
  });

  it('unlocks star items at their total-star milestone', () => {
    const leaf = findCosmetic('leaf');
    expect(leaf && isOwned(rich(0, [3, 2]), leaf)).toBe(false);
    expect(leaf && isOwned(rich(0, [3, 3]), leaf)).toBe(true);
    expect(buyCosmetic(rich(0, [3, 3]), 'leaf')).toEqual({ ok: false, reason: 'owned' });
  });

  it('equips owned colours and hats only, and takes a hat off', () => {
    expect(equip(rich(0), 'mint')).toBeNull();
    expect(equip(rich(0), 'nope')).toBeNull();
    const withLeaf = equip(rich(0, [3, 3]), 'leaf');
    expect(withLeaf?.equipped).toEqual({ colour: 'coral', hat: 'leaf' });
    expect(withLeaf?.owned).toEqual(['coral', 'leaf']);
    const mint = buyCosmetic(rich(80), 'mint');
    const worn = mint.ok ? equip(mint.progress, 'mint') : null;
    expect(worn?.equipped).toEqual({ colour: 'mint', hat: null });
    expect(withLeaf && takeOffHat(withLeaf).equipped.hat).toBeNull();
  });
});
