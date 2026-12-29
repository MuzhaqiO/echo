// What the shop sells for coins. Pure: every purchase returns new progress and leaves its input alone.
import { CHARGE_PRICE, MAX_CHARGES, MAX_SHIELDS, POWER_MAX_LEVEL, POWER_UPGRADE_PRICES, SHIELD_PRICE } from './config';
import type { Power } from './powers';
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

/** The price of a power's next upgrade level; null at the top level. */
export function upgradePrice(progress: Progress, power: Power): number | null {
  const level = progress.powerLevels[power];
  return level >= POWER_MAX_LEVEL ? null : (POWER_UPGRADE_PRICES[level] ?? null);
}

export function buyUpgrade(progress: Progress, power: Power): Purchase {
  const price = upgradePrice(progress, power);
  if (price === null) return { ok: false, reason: 'full' };
  if (progress.coins < price) return { ok: false, reason: 'coins' };
  const powerLevels = { ...progress.powerLevels, [power]: progress.powerLevels[power] + 1 };
  return { ok: true, progress: { ...progress, coins: progress.coins - price, powerLevels } };
}

export function buyCharge(progress: Progress): Purchase {
  if (progress.charges >= MAX_CHARGES) return { ok: false, reason: 'full' };
  if (progress.coins < CHARGE_PRICE) return { ok: false, reason: 'coins' };
  return { ok: true, progress: { ...progress, coins: progress.coins - CHARGE_PRICE, charges: progress.charges + 1 } };
}

/** A power charge spent: the power it started the attempt with was used. */
export function spendCharge(progress: Progress): Progress {
  return { ...progress, charges: Math.max(0, progress.charges - 1) };
}
