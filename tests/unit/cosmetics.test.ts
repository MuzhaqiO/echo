import { describe, expect, it } from 'vitest';
import { BADGE_IDS } from '../../src/logic/achievements';
import { badgeReward, buyCosmetic, COSMETICS, equip, findCosmetic, isOwned, takeOff, takeOffHat, withBadgeRewards } from '../../src/logic/cosmetics';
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
    expect(withLeaf?.equipped).toEqual({ colour: 'coral', hat: 'leaf', trail: null, echo: null });
    expect(withLeaf?.owned).toEqual(['coral', 'leaf']);
    const mint = buyCosmetic(rich(80), 'mint');
    const worn = mint.ok ? equip(mint.progress, 'mint') : null;
    expect(worn?.equipped).toEqual({ colour: 'mint', hat: null, trail: null, echo: null });
    expect(withLeaf && takeOffHat(withLeaf).equipped.hat).toBeNull();
  });
  it('sells some trails and unlocks the others with badges, also badges earned before', () => {
    const trails = COSMETICS.filter((item) => item.kind === 'trail');
    expect(trails.map((item) => item.id)).toEqual(['sparkle', 'bubbles', 'flames', 'stars', 'rainbow', 'comet']);
    for (const item of trails) if (item.badge !== undefined) expect(BADGE_IDS).toContain(item.badge);
    const rich = { ...freshProgress(), coins: 500 };
    expect(buyCosmetic(rich, 'rainbow')).toEqual({ ok: false, reason: 'locked' });
    const bought = buyCosmetic(rich, 'flames');
    expect(bought.ok && equip(bought.progress, 'flames')?.equipped.trail).toBe('flames');
    expect(equip(rich, 'rainbow')).toBeNull();
    const unlocked = withBadgeRewards(rich, ['all-powers', 'first-star']);
    expect(unlocked.owned).toContain('rainbow');
    expect(withBadgeRewards(unlocked, ['all-powers'])).toBe(unlocked);
    expect(badgeReward('all-powers')?.id).toBe('rainbow');
    expect(badgeReward('first-star')).toBeNull();
    const worn = equip(unlocked, 'rainbow');
    expect(worn && takeOff(worn, 'trail').equipped.trail).toBeNull();
  });
});

describe('echo skins', () => {
  it('buys, wears and takes off a skin; the halo comes with 30 stars', () => {
    const wallet = rich(500);
    const bought = buyCosmetic(wallet, 'specs');
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    const worn = equip(bought.progress, 'specs');
    expect(worn?.equipped).toEqual({ ...wallet.equipped, echo: 'specs' });
    expect(worn && takeOff(worn, 'echo').equipped.echo).toBeNull();
    expect(equip(wallet, 'halo')).toBeNull();
    expect(buyCosmetic(wallet, 'halo')).toEqual({ ok: false, reason: 'locked' });
    const starry = rich(500, Array.from({ length: 10 }, () => 3));
    expect(equip(starry, 'halo')?.equipped.echo).toBe('halo');
    expect(COSMETICS.filter((item) => item.kind === 'echo')).toHaveLength(6);
  });
});
