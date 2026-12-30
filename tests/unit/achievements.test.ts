import { describe, expect, it } from 'vitest';
import { badgeProgress, BADGE_IDS, BADGES, findBadge, newBadges, type BadgeFacts } from '../../src/logic/achievements';
import { freshSave } from '../../src/logic/save';
import { NO_STATS } from '../../src/logic/stats';

const fresh: BadgeFacts = freshSave();

describe('badges', () => {
  it('has 20 badges with unique ids and positive rewards', () => {
    expect(BADGES).toHaveLength(20);
    expect(new Set(BADGE_IDS).size).toBe(20);
    for (const badge of BADGES) expect(badge.coins > 0 && badge.target > 0).toBe(true);
  });
  it('earns none on a fresh save', () => {
    expect(newBadges([], fresh)).toEqual([]);
  });
  it('earns a badge once its target is reached, and only once', () => {
    const facts = { ...fresh, stats: { ...NO_STATS, catches: 100, freezeUsed: 1, magnetUsed: 1, slowUsed: 1, phaseUsed: 1, dashUsed: 1, decoyUsed: 1 } };
    const ids = newBadges([], facts).map((b) => b.id);
    expect(ids).toEqual(['first-star', 'stars-100', 'power-1', 'all-powers']);
    expect(newBadges(ids, facts)).toEqual([]);
  });
  it('reads rounds, 3-star rounds and the daily from the save', () => {
    const facts = { ...fresh, progress: { ...fresh.progress, stars: Array<number>(10).fill(3) }, daily: { ...fresh.daily, best: 22, streak: 7 } };
    const ids = newBadges([], facts).map((b) => b.id);
    expect(ids).toEqual(['round-5', 'round-10', 'three-star-10', 'daily-streak-7', 'daily-20']);
  });
  it('caps progress at the target', () => {
    const badge = findBadge('quick-25');
    expect(badge && badgeProgress(badge, { ...fresh, stats: { ...NO_STATS, quickCatches: 40 } })).toBe(25);
  });
});
