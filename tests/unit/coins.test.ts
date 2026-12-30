import { describe, expect, it } from 'vitest';
import { COIN_EDGE_MARGIN, COIN_MAX_FROM_STAR, COIN_MIN_FROM_START, COIN_MIN_FROM_STAR, COIN_RADIUS, DOT_RADIUS, SPEED_CAP } from '../../src/logic/config';
import { allCoinsCollected, placeCoin } from '../../src/logic/coins';
import { FIELD_ORDER, fieldStart, insideField } from '../../src/logic/fields';
import { hazardAt, hazardsFor } from '../../src/logic/hazards';
import { createRun, simulate, step } from '../../src/logic/sim';
import { createSparkSequence } from '../../src/logic/sparks';
import { distanceSq } from '../../src/logic/vec';

describe('field coins', () => {
  it('places a coin off the way to the star, inside the field and off hazards, the same every time', () => {
    for (const shape of FIELD_ORDER) {
      const hazards = hazardsFor(30, shape);
      const start = fieldStart(shape);
      const stars = createSparkSequence(99, shape);
      let placed = 0;
      for (let loop = 1; loop <= 30; loop++) {
        const star = stars(loop);
        const coin = placeCoin(shape, 99, loop, start, star, (p) => hazardAt(hazards, p) === null);
        expect(placeCoin(shape, 99, loop, start, star, (p) => hazardAt(hazards, p) === null)).toEqual(coin);
        if (!coin) continue;
        placed += 1;
        expect(insideField(shape, coin.x, coin.y, COIN_EDGE_MARGIN), shape).toBe(true);
        expect(hazardAt(hazards, coin)).toBeNull();
        const d = Math.sqrt(distanceSq(coin, star));
        expect(d).toBeGreaterThanOrEqual(COIN_MIN_FROM_STAR);
        expect(d).toBeLessThanOrEqual(COIN_MAX_FROM_STAR);
        expect(distanceSq(coin, start)).toBeGreaterThanOrEqual(COIN_MIN_FROM_START ** 2);
      }
      expect(placed, shape).toBeGreaterThan(15);
    }
  });

  it('is off unless asked for, and picked up once by walking over it', () => {
    expect(createRun(4).coin).toBeNull();
    const run = createRun(4, { fieldCoins: true });
    const coin = run.coin;
    expect(coin).not.toBeNull();
    if (!coin) return;
    let picked = 0;
    for (let i = 0; i < 400 && run.alive && run.coin !== null && run.loop === 1; i++) {
      const dx = coin.x - run.dot.x;
      const dy = coin.y - run.dot.y;
      const length = Math.hypot(dx, dy) || 1;
      const result = step(run, { x: Math.round((dx / length) * SPEED_CAP), y: Math.round((dy / length) * SPEED_CAP) });
      if (result?.coin) picked += 1;
    }
    expect(picked).toBe(1);
    expect(run.coinsPicked).toBe(1);
    expect(run.coin).toBeNull();
    expect(distanceSq(run.dot, coin)).toBeLessThanOrEqual((DOT_RADIUS + COIN_RADIUS) ** 2);
    expect(simulate(4, run.inputLog, { fieldCoins: true })).toMatchObject({ valid: true, checksum: run.checksum() });
  });

  it('stays put when a star is caught, and a new one comes the loop after it is picked up', () => {
    const star = { x: 4_400, y: 0 };
    const run = createRun(4, { fieldCoins: true, noChaser: true, sparkFor: (loop) => (loop === 1 ? star : { x: -9_000, y: 0 }) });
    const coin = run.coin;
    expect(coin).not.toBeNull();
    for (let i = 0; i < 60 && run.loop === 1; i++) step(run, { x: SPEED_CAP, y: 0 });
    expect(run.loop).toBe(2);
    expect(run.coinsPicked).toBe(0);
    expect(run.coin).toEqual(coin);
    // Picked up: none until the next loop, then a new one.
    const fresh = createRun(4, { fieldCoins: true, noChaser: true, sparkFor: (loop) => (loop === 1 ? { x: 12_000, y: 0 } : { x: -9_000, y: 0 }) });
    const target = fresh.coin;
    if (!target) return;
    for (let i = 0; i < 400 && fresh.coin !== null; i++) {
      const dx = target.x - fresh.dot.x;
      const dy = target.y - fresh.dot.y;
      const length = Math.hypot(dx, dy) || 1;
      step(fresh, { x: Math.round((dx / length) * SPEED_CAP), y: Math.round((dy / length) * SPEED_CAP) });
    }
    expect([fresh.coin, fresh.loop, fresh.coinsPicked]).toEqual([null, 1, 1]);
    for (let i = 0; i < 400 && fresh.loop === 1 && fresh.alive; i++) {
      const dx = 12_000 - fresh.dot.x;
      const dy = -fresh.dot.y;
      const length = Math.hypot(dx, dy) || 1;
      step(fresh, { x: Math.round((dx / length) * SPEED_CAP), y: Math.round((dy / length) * SPEED_CAP) });
    }
    expect(fresh.loop).toBe(2);
    expect(fresh.coin).not.toBeNull();
  });

  it('counts all coins collected only with none left and at least one picked up', () => {
    expect(allCoinsCollected(null, 3)).toBe(true);
    expect(allCoinsCollected({ x: 1, y: 2 }, 3)).toBe(false);
    expect(allCoinsCollected(null, 0)).toBe(false);
  });
});
