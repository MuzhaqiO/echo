// The saved game as one JSON value: parsing never throws, and anything broken falls back to defaults.
import { parseChapters } from './chapters';
import { FRESH_WEEKLY, parseWeekly, type WeeklyState } from './weekly';
import { COSMETICS, withBadgeRewards } from './cosmetics';
import { FRESH_ENDLESS, parseEndless, type EndlessState } from './endless';
import { parseBestRun, type BestRun } from './race';

import { DEFAULT_COLOUR, freshProgress, type Look, type Progress } from './progress';
import { DEFAULT_MUSIC_VOLUME, MAX_CHARGES, MAX_SHIELDS, MISSIONS_PER_DAY, MUSIC_VOLUME_STEP, POWER_MAX_LEVEL } from './config';
import type { Power, PowerLevels } from './powers';
import { findMission, NO_MISSIONS, type MissionState } from './missions';
import { BADGE_IDS } from './achievements';
import { NO_STATS, parseStats, type Stats } from './stats';
import { HINT_IDS } from './tutorial';
import { cleanName } from './account';

/** Trail cosmetics' ids: a saved trail must be one. */
const TRAIL_IDS: readonly string[] = COSMETICS.filter((item) => item.kind === 'trail').map((item) => item.id);
/** Echo skins' ids: a saved skin must be one. */
const ECHO_IDS: readonly string[] = COSMETICS.filter((item) => item.kind === 'echo').map((item) => item.id);

export const SAVE_VERSION = 1;

export interface DailyState {
  /** UTC day key ("YYYY-MM-DD") of the last scored daily try, or null. */
  readonly lastDay: string | null;
  /** Consecutive UTC days with a scored try, ending on `lastDay`. */
  readonly streak: number;
  /** Catches in the scored try of `lastDay`. */
  readonly lastCatches: number;
  /** Most catches in any scored try. */
  readonly best: number;
}

export interface Settings {
  readonly sound: boolean;
  readonly music: boolean;
  /** Music volume in percent, a multiple of MUSIC_VOLUME_STEP from 0 to 100. */
  readonly musicVolume: number;
  readonly vibration: boolean;
  /** Colours told apart by shape and by an Okabe-Ito palette. */
  readonly colourBlind: boolean;
  /** No shake, crossfades, spinning portals or pulsing arrows. */
  readonly reducedMotion: boolean;
  /** HUD, banner and button text 1.25x. */
  readonly bigText: boolean;
  /** Settings' "Joystick on right": the stick on the right and the power button on the left (the old name stays in saves). */
  readonly leftHanded: boolean;
}

export interface Save {
  readonly version: typeof SAVE_VERSION;
  readonly progress: Progress;
  readonly daily: DailyState;
  /** Race your best: today's best daily try (scored or practice), to race. */
  readonly race: BestRun | null;
  /** Endless mode: the last difficulty and the best per difficulty. */
  readonly endless: EndlessState;
  readonly settings: Settings;
  /** First-time hints already shown (ids from src/logic/tutorial.ts). */
  readonly seen: readonly string[];
  readonly missions: MissionState;
  readonly stats: Stats;
  /** Badges earned (ids from src/logic/achievements.ts): each pays once. */
  readonly badges: readonly string[];
  /** Chapters whose all-stars reward is paid (src/logic/chapters.ts). */
  readonly chapters: readonly number[];
  /** The weekly challenge: this week's best and tries (src/logic/weekly.ts). */
  readonly weekly: WeeklyState;
  /** The player's profile: '' until the welcome panel (src/logic/account.ts). */
  readonly profile: Profile;
  /** When this save was last written, in ms since 1970 (0: never); the newer copy wins a sync. */
  readonly savedAt: number;
}

export interface Profile {
  readonly name: string;
}

export function freshSave(): Save {
  return {
    version: SAVE_VERSION,
    progress: freshProgress(),
    daily: { lastDay: null, streak: 0, lastCatches: 0, best: 0 },
    endless: FRESH_ENDLESS,
    race: null,
    settings: { sound: true, music: true, musicVolume: DEFAULT_MUSIC_VOLUME, vibration: true, colourBlind: false, reducedMotion: false, bigText: false, leftHanded: false },
    seen: [],
    missions: NO_MISSIONS,
    stats: NO_STATS,
    badges: [],
    chapters: [],
    weekly: FRESH_WEEKLY,
    profile: { name: '' },
    savedAt: 0,
  };
}

type Loose = Record<string, unknown>;

function isObject(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A whole number in [min, max], or the fallback. */
function count(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function dayKeyOrNull(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** Saved progress, repaired; `badges` earned unlock their looks before the worn look is checked. */
function parseProgress(value: unknown, badges: readonly string[]): Progress {
  const fresh = freshProgress();
  if (!isObject(value)) return fresh;
  const stars = Array.isArray(value.stars) ? value.stars.map((s) => count(s, 0, 0, 3)) : fresh.stars;
  const listed = Array.isArray(value.owned)
    ? [...new Set([DEFAULT_COLOUR, ...value.owned.filter((id): id is string => typeof id === 'string')])]
    : fresh.owned;
  // Looks unlocked by badges are owned, also for badges earned before the look existed.
  const owned = withBadgeRewards({ ...fresh, owned: listed }, badges).owned;
  const look = isObject(value.equipped) ? value.equipped : {};
  const colour = typeof look.colour === 'string' && owned.includes(look.colour) ? look.colour : DEFAULT_COLOUR;
  const hat = typeof look.hat === 'string' && owned.includes(look.hat) ? look.hat : null;
  const trail = typeof look.trail === 'string' && owned.includes(look.trail) && TRAIL_IDS.includes(look.trail) ? look.trail : null;
  const echo = typeof look.echo === 'string' && owned.includes(look.echo) && ECHO_IDS.includes(look.echo) ? look.echo : null;
  const equipped: Look = { colour, hat, trail, echo };
  return {
    stars,
    coins: count(value.coins, 0),
    shields: count(value.shields, 0, 0, MAX_SHIELDS),
    owned,
    equipped,
    powerLevels: parseLevels(value.powerLevels),
    charges: count(value.charges, 0, 0, MAX_CHARGES),
  };
}

/** Saved power upgrade levels, each a whole number from 0 to POWER_MAX_LEVEL. */
function parseLevels(value: unknown): PowerLevels {
  const raw = isObject(value) ? value : {};
  const level = (power: Power): number => count(raw[power], 0, 0, POWER_MAX_LEVEL);
  return { freeze: level('freeze'), phase: level('phase'), slow: level('slow'), magnet: level('magnet'), dash: level('dash'), decoy: level('decoy') };
}

/** The known ids in a saved list, once each. */
function knownIds(raw: unknown, known: readonly string[]): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((id): id is string => typeof id === 'string' && known.includes(id)))] : [];
}

/** A saved music volume, snapped to the steps; the default when broken. */
function musicVolume(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_MUSIC_VOLUME;
  return Math.min(100, Math.max(0, Math.round(value / MUSIC_VOLUME_STEP) * MUSIC_VOLUME_STEP));
}

/** The music volume `steps` steps up (or down when negative), kept from 0 to 100. */
export function stepMusicVolume(volume: number, steps: number): number {
  return Math.min(100, Math.max(0, volume + steps * MUSIC_VOLUME_STEP));
}

/** A day's missions as saved; anything off gives no missions (the day picks them again). */
function parseMissions(value: unknown): MissionState {
  if (!isObject(value)) return NO_MISSIONS;
  const day = dayKeyOrNull(value.day);
  const { ids, progress, done } = value;
  if (day === null || !Array.isArray(ids) || !Array.isArray(progress) || !Array.isArray(done)) return NO_MISSIONS;
  const known = ids.filter((id): id is string => typeof id === 'string' && findMission(id) !== undefined);
  if (known.length !== MISSIONS_PER_DAY || new Set(known).size !== known.length) return NO_MISSIONS;
  return {
    day,
    ids: known,
    progress: known.map((id, i) => count(progress[i], 0, 0, findMission(id)?.target ?? 0)),
    done: known.map((_, i) => flag(done[i], false)),
  };
}

/** A fresh start that keeps the settings and the hints already seen (the Menu's "Reset progress"). */
export function resetProgress(save: Save): Save {
  return { ...freshSave(), settings: save.settings, seen: save.seen, profile: save.profile };
}

/** Reads a saved JSON string. Missing, corrupt or other-version data gives a fresh save. */
export function parseSave(text: string | null): Save {
  if (text === null) return freshSave();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return freshSave();
  }
  if (!isObject(raw) || raw.version !== SAVE_VERSION) return freshSave();
  const fresh = freshSave();
  const daily = isObject(raw.daily) ? raw.daily : {};
  const settings = isObject(raw.settings) ? raw.settings : {};
  const profile = isObject(raw.profile) ? raw.profile : {};
  return {
    profile: { name: typeof profile.name === 'string' ? cleanName(profile.name) : '' },
    savedAt: count(raw.savedAt, 0),
    version: SAVE_VERSION,
    progress: parseProgress(raw.progress, knownIds(raw.badges, BADGE_IDS)),
    daily: {
      lastDay: dayKeyOrNull(daily.lastDay),
      streak: count(daily.streak, 0),
      lastCatches: count(daily.lastCatches, 0),
      best: count(daily.best, 0),
    },
    endless: parseEndless(raw.endless),
    race: parseBestRun(raw.race),
    chapters: parseChapters(raw.chapters),
    weekly: parseWeekly(raw.weekly),
    settings: {
      sound: flag(settings.sound, fresh.settings.sound),
      music: flag(settings.music, fresh.settings.music),
      musicVolume: musicVolume(settings.musicVolume),
      vibration: flag(settings.vibration, fresh.settings.vibration),
      colourBlind: flag(settings.colourBlind, fresh.settings.colourBlind),
      reducedMotion: flag(settings.reducedMotion, fresh.settings.reducedMotion),
      bigText: flag(settings.bigText, fresh.settings.bigText),
      leftHanded: flag(settings.leftHanded, fresh.settings.leftHanded),
    },
    missions: parseMissions(raw.missions),
    stats: parseStats(raw.stats),
    badges: knownIds(raw.badges, BADGE_IDS),
    seen: Array.isArray(raw.seen) ? [...new Set(raw.seen.filter((id): id is string => typeof id === 'string' && (HINT_IDS as readonly string[]).includes(id)))] : [],
  };
}
