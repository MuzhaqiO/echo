// Daily seed and period keys, all in UTC. The caller passes the date in.
import { DAILY_SEED_PREFIX } from './config';

const MS_PER_DAY = 86_400_000;

/** "YYYY-MM-DD" of the UTC day. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "YYYY-Www": ISO week (Monday start) of the UTC day, with its ISO week year. */
export function weekKey(date: Date): string {
  // An ISO week belongs to the year of its Thursday.
  const weekday = date.getUTCDay() || 7;
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 4 - weekday));
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * MS_PER_DAY)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** 32-bit FNV-1a of DAILY_SEED_PREFIX + "YYYY-MM-DD". */
export function dailySeed(date: Date): number {
  let hash = 0x811c9dc5;
  for (const char of DAILY_SEED_PREFIX + dayKey(date)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  }
  return hash;
}
