// What the shop sells for coins. Pure: every purchase returns new progress and leaves its input alone.
import { MAX_SHIELDS, SHIELD_PRICE } from './config';
import type { Progress } from './progress';

export type Purchase =
  | { readonly ok: true; readonly progress: Progress }
  | { readonly ok: false; readonly reason: 'coins' | 'full' | 'owned' | 'locked' | 'unknown' };

export function canBuyShield(progress: Progress): boolean {
  return progress.coins >= SHIELD_PRICE && progress.shields < MAX_SHIELDS;
}

export function buyShield(progress: Progress): Purchase {
  if (progress.shields >= MAX_SHIELDS) return { ok: false, reason: 'full' };
  if (progress.coins < SHIELD_PRICE) return { ok: false, reason: 'coins' };
  return { ok: true, progress: { ...progress, coins: progress.coins - SHIELD_PRICE, shields: progress.shields + 1 } };
}
