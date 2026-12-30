// Lifetime stats: counters that only grow, and bests that only rise. The Menu's Stats page shows them.

/** Counted things: each adds up over every run. */
export const COUNT_KEYS = [
  'catches',
  'clears',
  'nearMisses',
  'quickCatches',
  'deathsByEcho',
  'deathsByHunter',
  'missedStars',
  'deathsByEdge',
  'shieldsUsed',
  'freezeUsed',
  'phaseUsed',
  'slowUsed',
  'magnetUsed',
  'dashUsed',
  'decoyUsed',
  'playTicks',
  'dailiesPlayed',
  'endlessRuns',
  'fieldCoins',
  'allCoinRounds',
  'weeklyRuns',
  'bossClears',
] as const;
/** Bests: each keeps the highest value seen. */
export const BEST_KEYS = ['mostEchoes', 'bestDailyStreak', 'bestCatchStreak', 'bestWeekly', 'bestCombo'] as const;

export type CountKey = (typeof COUNT_KEYS)[number];
export type BestKey = (typeof BEST_KEYS)[number];
export type StatKey = CountKey | BestKey;
export type Stats = Readonly<Record<StatKey, number>>;

export const NO_STATS: Stats = Object.fromEntries([...COUNT_KEYS, ...BEST_KEYS].map((key) => [key, 0])) as Record<StatKey, number>;

/** Changes waiting to be saved: counts to add and bests to compare. */
export interface StatChanges {
  readonly add?: Partial<Record<CountKey, number>>;
  readonly best?: Partial<Record<BestKey, number>>;
}

/** The stats with `changes` applied; the same object when nothing changes. */
export function applyStats(stats: Stats, changes: StatChanges): Stats {
  const next: Record<StatKey, number> = { ...stats };
  let changed = false;
  for (const key of COUNT_KEYS) {
    const n = changes.add?.[key] ?? 0;
    if (n > 0) {
      next[key] += Math.floor(n);
      changed = true;
    }
  }
  for (const key of BEST_KEYS) {
    const n = changes.best?.[key] ?? 0;
    if (n > next[key]) {
      next[key] = Math.floor(n);
      changed = true;
    }
  }
  return changed ? next : stats;
}

/** Saved stats, repaired: every key a whole number from 0. */
export function parseStats(raw: unknown): Stats {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<StatKey, number> = { ...NO_STATS };
  for (const key of [...COUNT_KEYS, ...BEST_KEYS]) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) out[key] = Math.floor(value);
  }
  return out;
}

/** Play time as "2 h 05 m" or "7 m 30 s". */
export function formatPlayTime(ticks: number, ticksPerSecond: number): string {
  const seconds = Math.floor(ticks / ticksPerSecond);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} m` : `${m} m ${String(s).padStart(2, '0')} s`;
}

/** The power used most, or null before any. */
export function favouritePower(stats: Stats): 'freeze' | 'phase' | 'slow' | 'magnet' | 'dash' | 'decoy' | null {
  const uses = [
    ['freeze', stats.freezeUsed],
    ['phase', stats.phaseUsed],
    ['slow', stats.slowUsed],
    ['magnet', stats.magnetUsed],
    ['dash', stats.dashUsed],
    ['decoy', stats.decoyUsed],
  ] as const;
  let top: (typeof uses)[number] | null = null;
  for (const entry of uses) if (entry[1] > 0 && (top === null || entry[1] > top[1])) top = entry;
  return top ? top[0] : null;
}
