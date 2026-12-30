import { describe, expect, it } from 'vitest';
import { SPEED_CAP } from '../../src/logic/config';
import { beatsBest, packInputs, parseBestRun, raceLead, unpackInputs } from '../../src/logic/race';
import { createRun, step } from '../../src/logic/sim';
import type { Vec } from '../../src/logic/vec';

describe('race your best', () => {
  it('packs every input in 3 characters and back', () => {
    const log: Vec[] = [
      { x: 0, y: 0 },
      { x: SPEED_CAP, y: -SPEED_CAP },
      { x: -SPEED_CAP, y: SPEED_CAP },
      { x: 98, y: -98 },
      { x: -1, y: 1 },
    ];
    const text = packInputs(log);
    expect(text).toHaveLength(15);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(unpackInputs(text)).toEqual(log);
    expect(unpackInputs('')).toEqual([]);
    expect(unpackInputs('AB')).toBeNull();
    expect(unpackInputs('A$A')).toBeNull();
    expect(unpackInputs('___')).toBeNull();
  });

  it('re-simulates a packed try to the same run', () => {
    const run = createRun(42);
    const moves = Array.from({ length: 300 }, (_, i): Vec => ({ x: Math.round(SPEED_CAP * Math.cos(i / 20)), y: Math.round(SPEED_CAP * Math.sin(i / 31)) }));
    for (const move of moves) step(run, move);
    const again = createRun(42);
    for (const move of unpackInputs(packInputs(run.inputLog)) ?? []) step(again, move);
    expect(again.checksum()).toBe(run.checksum());
  });

  it('keeps the best try of the day by catches; another day always replaces it', () => {
    const best = { day: '2026-12-30', inputs: '', powerUses: [], catches: 6 };
    expect(beatsBest(3, '2026-12-30', null)).toBe(true);
    expect(beatsBest(6, '2026-12-30', best)).toBe(false);
    expect(beatsBest(7, '2026-12-30', best)).toBe(true);
    expect(beatsBest(0, '2026-12-31', best)).toBe(true);
    expect([raceLead(3, 2), raceLead(2, 2), raceLead(1, 2)]).toEqual([1, 0, -1]);
  });

  it('repairs a broken save to none', () => {
    const inputs = packInputs([{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    const good = { day: '2026-12-30', inputs, powerUses: [0, 2], catches: 1 };
    expect(parseBestRun(good)).toEqual(good);
    expect(parseBestRun(null)).toBeNull();
    expect(parseBestRun({ ...good, day: 'today' })).toBeNull();
    expect(parseBestRun({ ...good, inputs: 'xx' })).toBeNull();
    expect(parseBestRun({ ...good, catches: -1 })).toBeNull();
    expect(parseBestRun({ ...good, powerUses: [2, 0] })).toBeNull();
    expect(parseBestRun({ ...good, powerUses: [9] })).toBeNull();
  });
});
