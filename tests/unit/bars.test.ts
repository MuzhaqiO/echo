import { describe, expect, it } from 'vitest';
import { BAR_HALF_LENGTH, BAR_HALF_WIDTH, BAR_TURN_TICKS, DOT_RADIUS } from '../../src/logic/config';
import { FIELD_ORDER, insideField, isWinding } from '../../src/logic/fields';
import { barEnds, barPush, hazardsFor, type BarHazard } from '../../src/logic/hazards';
import { createRun, simulate, step } from '../../src/logic/sim';

const bar: BarHazard = { kind: 'bar', x: 0, y: 0, r: BAR_HALF_LENGTH, w: BAR_HALF_WIDTH, period: BAR_TURN_TICKS, phase: 0 };

describe('spinning bars', () => {
  it('come from round 25 on the open fields only, and fit inside them', () => {
    for (const shape of FIELD_ORDER) {
      expect(hazardsFor(24, shape).some((h) => h.kind === 'bar')).toBe(false);
      const bars = hazardsFor(25, shape).filter((h) => h.kind === 'bar');
      expect(bars.length > 0, shape).toBe(!isWinding(shape) && shape !== 'cross');
      for (const h of bars) {
        for (let t = 0; t < BAR_TURN_TICKS; t += 15) {
          for (const end of barEnds(h as BarHazard, t)) expect(insideField(shape, end.x, end.y, h.w), `${shape} ${t}`).toBe(true);
        }
      }
    }
  });

  it('turn once a period, from their phase', () => {
    expect(barEnds(bar, 0)).toEqual([{ x: -BAR_HALF_LENGTH, y: 0 }, { x: BAR_HALF_LENGTH, y: 0 }]);
    const [, quarter] = barEnds(bar, BAR_TURN_TICKS / 4);
    expect(quarter).toEqual({ x: 0, y: BAR_HALF_LENGTH });
    expect(barEnds(bar, BAR_TURN_TICKS)).toEqual(barEnds(bar, 0));
  });

  it('push a body out of the way and leave one clear alone', () => {
    const need = BAR_HALF_WIDTH + DOT_RADIUS;
    expect(barPush([bar], { x: 1_000, y: need + 10 }, 0, DOT_RADIUS)).toBeNull();
    expect(barPush([bar], { x: 1_000, y: 100 }, 0, DOT_RADIUS)).toEqual({ x: 0, y: need - 100 + 1 });
    expect(barPush([bar], { x: 1_000, y: -100 }, 0, DOT_RADIUS)).toEqual({ x: 0, y: -(need - 100 + 1) });
    // Past an end, out from the end.
    const tip = barPush([bar], { x: BAR_HALF_LENGTH + 200, y: 0 }, 0, DOT_RADIUS);
    expect(tip).toEqual({ x: need - 200 + 1, y: 0 });
  });

  it('never kill: standing in the sweep for many turns only moves the dot', () => {
    const run = createRun(3, { hazards: [{ ...bar, x: 0, y: 0 }], sparkFor: () => ({ x: 15_000, y: 0 }) });
    for (let i = 0; i < 470 && run.alive; i++) step(run, { x: 0, y: 0 });
    expect(run.alive).toBe(true);
    expect(run.dot).not.toEqual({ x: 0, y: 0 });
    const replay = simulate(3, run.inputLog, { hazards: [{ ...bar, x: 0, y: 0 }], sparkFor: () => ({ x: 15_000, y: 0 }) });
    expect(replay).toMatchObject({ valid: true, checksum: run.checksum() });
  });
});

describe('pad sound cue', () => {
  it('says onPad once, on the tick the dot steps onto a pad', () => {
    const pad = { kind: 'pad', x: 1_500, y: 0, r: 600, push: { x: 0, y: 165 } } as const;
    const run = createRun(3, { hazards: [pad], sparkFor: () => ({ x: 15_000, y: 0 }) });
    const ticks: number[] = [];
    for (let i = 0; i < 20; i++) {
      const result = step(run, { x: 140, y: 0 });
      if (result?.onPad) ticks.push(result.tick);
    }
    expect(ticks).toHaveLength(1);
  });
});
