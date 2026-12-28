// Looks for the player ghost: colours and hats, bought with coins or unlocked by total stars.
import { DEFAULT_COLOUR, totalStars, type Progress } from './progress';
import type { Purchase } from './shop';

export type CosmeticKind = 'colour' | 'hat';

export interface Cosmetic {
  readonly id: string;
  readonly kind: CosmeticKind;
  readonly name: string;
  /** Coins to buy it; 0 is free. Ignored when `stars` is set. */
  readonly price: number;
  /** Unlocked for free once the player has this many stars in total. */
  readonly stars?: number;
  /** Body colour (colours only), 0xRRGGBB. */
  readonly body?: number;
}

export const COSMETICS: readonly Cosmetic[] = [
  { id: DEFAULT_COLOUR, kind: 'colour', name: 'Coral', price: 0, body: 0xff7a59 },
  { id: 'mint', kind: 'colour', name: 'Mint', price: 80, body: 0x3fcf9a },
  { id: 'sky', kind: 'colour', name: 'Sky', price: 80, body: 0x4fa3ff },
  { id: 'sun', kind: 'colour', name: 'Sun', price: 120, body: 0xffc12e },
  { id: 'rose', kind: 'colour', name: 'Rose', price: 150, body: 0xff5fae },
  { id: 'grape', kind: 'colour', name: 'Grape', price: 0, stars: 20, body: 0x9b6bff },
  { id: 'leaf', kind: 'hat', name: 'Leaf', price: 0, stars: 6 },
  { id: 'flower', kind: 'hat', name: 'Flower', price: 60 },
  { id: 'beanie', kind: 'hat', name: 'Beanie', price: 90 },
  { id: 'party', kind: 'hat', name: 'Party hat', price: 120 },
  { id: 'tophat', kind: 'hat', name: 'Top hat', price: 200 },
  { id: 'crown', kind: 'hat', name: 'Crown', price: 0, stars: 40 },
];

export function findCosmetic(id: string): Cosmetic | null {
  return COSMETICS.find((item) => item.id === id) ?? null;
}

/** Owned: bought, free, or unlocked by stars. */
export function isOwned(progress: Progress, item: Cosmetic): boolean {
  if (item.stars !== undefined) return totalStars(progress) >= item.stars || progress.owned.includes(item.id);
  return item.price === 0 || progress.owned.includes(item.id);
}

export function buyCosmetic(progress: Progress, id: string): Purchase {
  const item = findCosmetic(id);
  if (!item) return { ok: false, reason: 'unknown' };
  if (isOwned(progress, item)) return { ok: false, reason: 'owned' };
  if (item.stars !== undefined) return { ok: false, reason: 'locked' };
  if (progress.coins < item.price) return { ok: false, reason: 'coins' };
  return { ok: true, progress: { ...progress, coins: progress.coins - item.price, owned: [...progress.owned, id] } };
}

/** Wears an owned item (a colour, or a hat); null when it is unknown or not owned. */
export function equip(progress: Progress, id: string): Progress | null {
  const item = findCosmetic(id);
  if (!item || !isOwned(progress, item)) return null;
  // Star unlocks join the owned list when first worn, so the save keeps them.
  const owned = progress.owned.includes(id) ? progress.owned : [...progress.owned, id];
  const equipped = item.kind === 'colour' ? { ...progress.equipped, colour: id } : { ...progress.equipped, hat: id };
  return { ...progress, owned, equipped };
}

export function takeOffHat(progress: Progress): Progress {
  return { ...progress, equipped: { ...progress.equipped, hat: null } };
}
