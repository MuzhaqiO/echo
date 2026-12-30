// Badges: each earned once when its number reaches its target, paying coins. Checked against the save.
import { COSMETICS, isOwned } from './cosmetics';
import type { EndlessState } from './endless';
import type { Progress } from './progress';
import type { DailyState } from './save';
import type { Stats } from './stats';

export interface BadgeFacts {
  readonly stats: Stats;
  readonly progress: Progress;
  readonly daily: DailyState;
  readonly endless: EndlessState;
  /** Chapters with all their stars (their reward paid). */
  readonly chapters: readonly number[];
}

export interface Badge {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly target: number;
  readonly coins: number;
  /** How far along the save is (earned at `target`). */
  readonly value: (facts: BadgeFacts) => number;
}

const roundsCleared = (f: BadgeFacts): number => f.progress.stars.length;
const echoSkins = (f: BadgeFacts): number => COSMETICS.filter((item) => item.kind === 'echo' && isOwned(f.progress, item)).length;
const powersUsed = (f: BadgeFacts): number => f.stats.freezeUsed + f.stats.phaseUsed + f.stats.slowUsed + f.stats.magnetUsed + f.stats.dashUsed + f.stats.decoyUsed;

export const BADGES: readonly Badge[] = [
  { id: 'first-star', name: 'First light', text: 'Catch your first star', target: 1, coins: 5, value: (f) => f.stats.catches },
  { id: 'stars-100', name: 'Stargazer', text: 'Catch 100 stars', target: 100, coins: 20, value: (f) => f.stats.catches },
  { id: 'stars-1000', name: 'Constellation', text: 'Catch 1,000 stars', target: 1_000, coins: 60, value: (f) => f.stats.catches },
  { id: 'quick-25', name: 'Quick hands', text: 'Make 25 Quick! catches', target: 25, coins: 20, value: (f) => f.stats.quickCatches },
  { id: 'close-50', name: 'Close shave', text: 'Get 50 Close! calls', target: 50, coins: 25, value: (f) => f.stats.nearMisses },
  { id: 'round-5', name: 'Warming up', text: 'Clear round 5', target: 5, coins: 15, value: roundsCleared },
  { id: 'round-10', name: 'Crowd control', text: 'Clear round 10', target: 10, coins: 30, value: roundsCleared },
  { id: 'round-20', name: 'Echo chamber', text: 'Clear round 20', target: 20, coins: 50, value: roundsCleared },
  {
    id: 'three-star-10',
    name: 'Perfectionist',
    text: 'Get 3 stars on 10 rounds',
    target: 10,
    coins: 30,
    value: (f) => f.progress.stars.filter((n) => n === 3).length,
  },
  { id: 'echoes-10', name: 'Haunted', text: 'Play on with 10 echoes at once', target: 10, coins: 25, value: (f) => f.stats.mostEchoes },
  { id: 'echoes-20', name: 'Full house', text: 'Play on with 20 echoes at once', target: 20, coins: 50, value: (f) => f.stats.mostEchoes },
  { id: 'run-25', name: 'Marathon', text: 'Catch 25 stars in one run', target: 25, coins: 40, value: (f) => f.stats.bestCatchStreak },
  { id: 'daily-1', name: 'Daily habit', text: 'Play a daily challenge', target: 1, coins: 10, value: (f) => f.stats.dailiesPlayed },
  {
    id: 'daily-streak-7',
    name: 'Week streak',
    text: 'Play the daily 7 days in a row',
    target: 7,
    coins: 50,
    value: (f) => Math.max(f.stats.bestDailyStreak, f.daily.streak),
  },
  { id: 'daily-20', name: 'Daily star', text: 'Catch 20 stars in a daily', target: 20, coins: 40, value: (f) => f.daily.best },
  { id: 'endless-25', name: 'No end in sight', text: 'Catch 25 stars in one endless run', target: 25, coins: 40, value: (f) => Math.max(f.endless.best.easy, f.endless.best.normal, f.endless.best.hard) },
  { id: 'weekly-10', name: 'Week warrior', text: 'Catch 10 stars in a weekly challenge', target: 10, coins: 40, value: (f) => f.stats.bestWeekly },
  { id: 'endless-hard-15', name: 'Hard as nails', text: 'Catch 15 stars in an endless run on Hard', target: 15, coins: 50, value: (f) => f.endless.best.hard },
  { id: 'power-1', name: 'Superpowered', text: 'Use a superpower', target: 1, coins: 10, value: powersUsed },
  { id: 'power-25', name: 'Power user', text: 'Use 25 superpowers', target: 25, coins: 30, value: powersUsed },
  {
    id: 'all-powers',
    name: 'Full kit',
    text: 'Use every superpower once',
    target: 6,
    coins: 25,
    value: (f) => [f.stats.freezeUsed, f.stats.phaseUsed, f.stats.slowUsed, f.stats.magnetUsed, f.stats.dashUsed, f.stats.decoyUsed].filter((n) => n > 0).length,
  },
  { id: 'shield-1', name: 'Second chance', text: 'Save a run with a shield', target: 1, coins: 10, value: (f) => f.stats.shieldsUsed },
  { id: 'hour', name: 'Devoted', text: 'Play for an hour', target: 60 * 60 * 60, coins: 40, value: (f) => f.stats.playTicks },
  { id: 'round-30', name: 'Deep echo', text: 'Clear round 30', target: 30, coins: 70, value: roundsCleared },
  { id: 'round-50', name: 'Echo legend', text: 'Clear round 50', target: 50, coins: 120, value: roundsCleared },
  { id: 'chapter-stars', name: 'Star collector', text: 'Earn all 30 stars of a chapter', target: 1, coins: 50, value: (f) => f.chapters.length },
  { id: 'coins-50', name: 'Coin hunter', text: 'Pick up 50 field coins', target: 50, coins: 25, value: (f) => f.stats.fieldCoins },
  { id: 'all-coins-10', name: 'Spotless', text: 'Clear 10 rounds with every field coin', target: 10, coins: 40, value: (f) => f.stats.allCoinRounds },
  { id: 'boss-1', name: 'Boss buster', text: 'Beat a boss round', target: 1, coins: 20, value: (f) => f.stats.bossClears },
  { id: 'boss-5', name: 'Twist master', text: 'Beat 5 boss rounds', target: 5, coins: 60, value: (f) => f.stats.bossClears },
  { id: 'skins-3', name: 'Echo stylist', text: 'Own 3 echo skins', target: 3, coins: 30, value: echoSkins },
];

export const BADGE_IDS: readonly string[] = BADGES.map((b) => b.id);

export function findBadge(id: string): Badge | undefined {
  return BADGES.find((b) => b.id === id);
}

/** Progress toward a badge, capped at its target. */
export function badgeProgress(badge: Badge, facts: BadgeFacts): number {
  return Math.min(badge.target, Math.max(0, badge.value(facts)));
}

/** Badges the facts now reach that `earned` does not hold yet, in list order. */
export function newBadges(earned: readonly string[], facts: BadgeFacts): Badge[] {
  return BADGES.filter((b) => !earned.includes(b.id) && b.value(facts) >= b.target);
}
