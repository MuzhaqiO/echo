import { describe, expect, it } from 'vitest';
import { freshProgress, type Progress } from '../../src/logic/progress';
import { buyShield, canBuyShield } from '../../src/logic/shop';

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
