// The player's account as rules: their name, which copy of the save wins a sync, and the numbers
// their profile shows. Firebase itself is src/online.
import { BADGES } from './achievements';
import { COSMETICS, isOwned, type CosmeticKind } from './cosmetics';
import { DIFFICULTIES, type Difficulty } from './endless';
import { totalStars } from './progress';
import type { Save } from './save';

/** The longest name, in characters. */
export const NAME_MAX = 16;

/** A typed name made safe to show: no control characters or angle brackets, spaces collapsed, at most NAME_MAX. */
export function cleanName(text: string): string {
  const plain = Array.from(text.normalize('NFC'))
    .filter((ch) => !/[\p{Cc}\p{Cf}<>]/u.test(ch))
    .join('')
    .replace(/\s+/gu, ' ')
    .trim();
  // At most NAME_MAX characters, and NAME_MAX UTF-16 units too (an emoji is two), as the
  // account's rules count them (firestore.rules).
  const kept: string[] = [];
  let units = 0;
  for (const ch of Array.from(plain)) {
    if (kept.length >= NAME_MAX || units + ch.length > NAME_MAX) break;
    kept.push(ch);
    units += ch.length;
  }
  return kept.join('').trim();
}

/** A name for a guest who typed none: "Guest 4821" from any whole number (the caller picks it). */
export function guestName(n: number): string {
  const digits = ((Math.trunc(Math.abs(n)) % 9000) + 1000).toString();
  return `Guest ${digits}`;
}

/** The name to show for a save. */
export function displayName(save: Save): string {
  return save.profile.name === '' ? 'Guest' : save.profile.name;
}

/** The player has passed the welcome panel (picked a name, or took a guest one). */
export function isWelcomed(save: Save): boolean {
  return save.profile.name !== '';
}

/** Anything played or bought: a save worth keeping over an empty one. */
export function hasProgress(save: Save): boolean {
  const p = save.progress;
  return p.stars.length > 0 || p.coins > 0 || p.shields > 0 || p.owned.length > 1 || save.stats.playTicks > 0 || save.badges.length > 0;
}

/**
 * Which copy wins when this device's save meets the account's: the newer one (the cloud on a tie);
 * the local one when there is no cloud copy, or when only the local one has any progress.
 */
export function pickSave(local: Save, cloud: Save | null): 'local' | 'cloud' {
  if (cloud === null) return 'local';
  if (hasProgress(local) && !hasProgress(cloud)) return 'local';
  if (hasProgress(cloud) && !hasProgress(local)) return 'cloud';
  return local.savedAt > cloud.savedAt ? 'local' : 'cloud';
}

export interface Owned {
  readonly owned: number;
  readonly total: number;
}

export interface ProfileSummary {
  readonly name: string;
  readonly coins: number;
  readonly shields: number;
  readonly stars: number;
  readonly roundsCleared: number;
  readonly badges: Owned;
  readonly looks: Readonly<Record<CosmeticKind, Owned>>;
  /** Echo skins in shop order, owned or not, and the one worn. */
  readonly echoSkins: readonly { readonly id: string; readonly name: string; readonly owned: boolean; readonly worn: boolean }[];
  readonly endlessBest: Readonly<Record<Difficulty, number>>;
  readonly dailyStreak: number;
  readonly bestDaily: number;
}

/** The numbers the profile panel shows. */
export function profileSummary(save: Save): ProfileSummary {
  const p = save.progress;
  const looks = (kind: CosmeticKind): Owned => {
    const items = COSMETICS.filter((item) => item.kind === kind);
    return { owned: items.filter((item) => isOwned(p, item)).length, total: items.length };
  };
  const best = {} as Record<Difficulty, number>;
  for (const difficulty of DIFFICULTIES) best[difficulty] = save.endless.best[difficulty];
  return {
    name: displayName(save),
    coins: p.coins,
    shields: p.shields,
    stars: totalStars(p),
    roundsCleared: p.stars.filter((s) => s > 0).length,
    badges: { owned: save.badges.length, total: BADGES.length },
    looks: { colour: looks('colour'), hat: looks('hat'), trail: looks('trail'), echo: looks('echo') },
    echoSkins: COSMETICS.filter((item) => item.kind === 'echo').map((item) => ({ id: item.id, name: item.name, owned: isOwned(p, item), worn: p.equipped.echo === item.id })),
    endlessBest: best,
    dailyStreak: save.daily.streak,
    bestDaily: save.daily.best,
  };
}
