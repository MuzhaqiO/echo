import { describe, expect, it } from 'vitest';
import { freshProgress, type Progress } from '../../src/logic/progress';
import { buyCharge, buyShield, buyUpgrade, canBuyShield, spendCharge, upgradePrice } from '../../src/logic/shop';

const wallet = (coins: number, shields: number): Progress => ({ ...freshProgress(), coins, shields });

describe('shop', () => {
  it('sells a shield for 60 coins', () => {
    const before = wallet(75, 2);
    const copy = structuredClone(before);
    expect(buyShield(before)).toEqual({ ok: true, progress: { ...before, coins: 15, shields: 3 } });
    expect(before).toEqual(copy);
    expect(canBuyShield(before)).toBe(true);
  });

  it('refuses without enough coins or with 9 shields', () => {
    expect(buyShield(wallet(59, 0))).toEqual({ ok: false, reason: 'coins' });
    expect(buyShield(wallet(500, 9))).toEqual({ ok: false, reason: 'full' });
    expect([canBuyShield(wallet(59, 0)), canBuyShield(wallet(500, 9)), canBuyShield(wallet(60, 8))]).toEqual([false, false, true]);
  });
});

describe('power upgrades and charges', () => {
  const rich = { ...freshProgress(), coins: 1_000 };
  it('raises a power a level at a time, at rising prices, up to the top', () => {
    let progress = rich;
    const paid: (number | null)[] = [];
    for (let i = 0; i < 3; i++) {
      paid.push(upgradePrice(progress, 'freeze'));
      const result = buyUpgrade(progress, 'freeze');
      if (!result.ok) throw new Error('could not buy');
      progress = result.progress;
    }
    expect(paid).toEqual([60, 120, 200]);
    expect([progress.powerLevels.freeze, progress.powerLevels.slow, progress.coins]).toEqual([3, 0, 620]);
    expect(upgradePrice(progress, 'freeze')).toBeNull();
    expect(buyUpgrade(progress, 'freeze')).toEqual({ ok: false, reason: 'full' });
    expect(buyUpgrade({ ...freshProgress(), coins: 59 }, 'slow')).toEqual({ ok: false, reason: 'coins' });
  });
  it('sells up to 3 charges and spends one at a time', () => {
    let progress = rich;
    for (let i = 0; i < 3; i++) {
      const result = buyCharge(progress);
      if (!result.ok) throw new Error('could not buy');
      progress = result.progress;
    }
    expect([progress.charges, progress.coins]).toEqual([3, 850]);
    expect(buyCharge(progress)).toEqual({ ok: false, reason: 'full' });
    expect(spendCharge(spendCharge(spendCharge(spendCharge(progress)))).charges).toBe(0);
  });
});
