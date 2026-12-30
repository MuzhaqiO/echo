import { describe, expect, it } from 'vitest';
import { DOT_RADIUS, PAD_MAX_SPEED, PAD_PUSH, SPEED_CAP, WIND_PUSH } from '../../src/logic/config';
import { createRun, simulate, step } from '../../src/logic/sim';
import { FIELD_ORDER, fieldStart, insideField, type FieldShape } from '../../src/logic/fields';
import { clearOfPortals, hazardAt, hazardMove, hazardSpeed, hazardsFor, iceMove, PAD_PUSHES, padPush } from '../../src/logic/hazards';

describe('hazardsFor', () => {
  it('gives the winding fields their portals from the first round: 3 pairs on the serpentine, 1 on the snake', () => {
    const portals = (round: number, shape: FieldShape): number => hazardsFor(round, shape).filter((h) => h.kind === 'portal').length;
    expect(portals(9, 'serpentine')).toBe(6);
    expect(portals(6, 'snake')).toBe(2);
    expect([...new Set(hazardsFor(9, 'serpentine').map((h) => h.kind))].sort()).toEqual(['pad', 'portal']);
    expect(portals(8, 'ripple')).toBe(0);
    expect(portals(19, 'ripple')).toBe(2);
  });

  it('has none before round 7, then pads, then mud from 13 and portals from 19', () => {
    const kinds = (round: number): string[] => [...new Set(hazardsFor(round, 'oval').map((h) => h.kind))];
    expect(kinds(6)).toEqual([]);
    expect(kinds(7)).toEqual(['pad']);
    expect(kinds(13)).toEqual(['pad', 'mud']);
    expect(kinds(19)).toEqual(['pad', 'mud', 'portal']);
  });
  it('fits every hazard inside every field, clear of the start and of each other', () => {
    for (const shape of FIELD_ORDER) {
      const hazards = hazardsFor(40, shape);
      const start = fieldStart(shape);
      for (const h of hazards) {
        expect(insideField(shape, h.x, h.y, h.r), `${shape} ${h.kind} at ${h.x},${h.y}`).toBe(true);
        expect(Math.hypot(start.x - h.x, start.y - h.y)).toBeGreaterThan(h.r + DOT_RADIUS);
      }
      for (const [i, a] of hazards.entries()) {
        for (const b of hazards.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${shape}`).toBeGreaterThan(a.r + b.r);
      }
    }
  });
  it('pairs each portal with the other end', () => {
    const portals = hazardsFor(19, 'cross').filter((h) => h.kind === 'portal');
    expect(portals).toHaveLength(2);
    const [a, b] = portals;
    expect(a?.kind === 'portal' && b?.kind === 'portal' && a.to.x === b.x && b.to.x === a.x).toBe(true);
  });
});

describe('pad directions', () => {
  it('are the same every try and spread over all eight ways across rounds', () => {
    expect(padPush(7, 0)).toEqual(padPush(7, 0));
    const seen = new Set<string>();
    for (let round = 7; round < 60; round++) for (const i of [0, 1]) seen.add(JSON.stringify(padPush(round, i)));
    expect(seen.size).toBe(PAD_PUSHES.length);
  });
  it('point each pad of a round on its own, not all one way', () => {
    const differ = Array.from({ length: 40 }, (_, k) => k + 7).filter((r) => JSON.stringify(padPush(r, 0)) !== JSON.stringify(padPush(r, 1)));
    expect(differ.length).toBeGreaterThan(25);
  });
});

describe('hazard effects', () => {
  const hazards = hazardsFor(19, 'oval');
  const pad = hazards.find((h) => h.kind === 'pad');
  const mud = hazards.find((h) => h.kind === 'mud');
  it('pushes a move its own way on a pad and slows it in mud', () => {
    if (!pad || !mud || pad.kind !== 'pad') throw new Error('missing hazards');
    const { push } = pad;
    // Standing still: carried at the push. Against it: pushed back. With it: fast, but capped.
    expect(hazardMove(hazards, pad, { x: 0, y: 0 })).toEqual(push);
    const against = hazardMove(hazards, pad, { x: -Math.trunc((push.x * SPEED_CAP) / PAD_PUSH), y: -Math.trunc((push.y * SPEED_CAP) / PAD_PUSH) });
    expect(against.x * push.x + against.y * push.y).toBeGreaterThan(0);
    const along = hazardMove(hazards, pad, { x: Math.trunc((push.x * SPEED_CAP) / PAD_PUSH), y: Math.trunc((push.y * SPEED_CAP) / PAD_PUSH) });
    expect(Math.hypot(along.x, along.y)).toBeLessThanOrEqual(PAD_MAX_SPEED);
    expect(Math.hypot(along.x, along.y)).toBeGreaterThan(PAD_MAX_SPEED - 10);
    expect(hazardMove(hazards, mud, { x: -110, y: 55 })).toEqual({ x: -55, y: 27 });
    expect(hazardMove(hazards, { x: 0, y: 0 }, { x: 110, y: 0 })).toEqual({ x: 110, y: 0 });
    expect([hazardSpeed(hazards, pad, 77), hazardSpeed(hazards, mud, 77)]).toEqual([77, 38]);
    expect(hazardAt(hazards, { x: 0, y: 0 })).toBeNull();
  });
  it('pushes a star out of a portal, staying in the field', () => {
    const portal = hazards.find((h) => h.kind === 'portal');
    if (!portal) throw new Error('missing portal');
    const keep = 900;
    const moved = clearOfPortals(hazards, { x: portal.x + 100, y: portal.y }, keep, (p) => insideField('oval', p.x, p.y, 500));
    expect(Math.hypot(moved.x - portal.x, moved.y - portal.y)).toBeGreaterThanOrEqual(portal.r + keep - 1);
    expect(clearOfPortals(hazards, { x: 0, y: 0 }, keep, () => true)).toEqual({ x: 0, y: 0 });
  });
});

describe('ice and wind', () => {
  it('come on the open fields from rounds 31 and 37, never on the narrow ones', () => {
    const kinds = (round: number, shape: Parameters<typeof hazardsFor>[1]): string[] => hazardsFor(round, shape).map((h) => h.kind);
    expect(kinds(30, 'oval')).not.toContain('ice');
    expect(kinds(31, 'oval')).toContain('ice');
    expect(kinds(36, 'oval')).not.toContain('wind');
    expect(kinds(37, 'oval')).toContain('wind');
    for (const shape of ['snake', 'serpentine', 'cross'] as const) {
      expect(kinds(45, shape).filter((k) => k === 'ice' || k === 'wind')).toEqual([]);
    }
  });

  it('slide: ice keeps 3/4 of the last move, and a still player slows to a stop', () => {
    expect(iceMove({ x: 140, y: 0 }, { x: 0, y: 0 })).toEqual({ x: 105, y: 0 });
    expect(iceMove({ x: 140, y: 0 }, { x: -140, y: 0 })).toEqual({ x: 70, y: 0 });
    let slide = { x: 140, y: 0 };
    let travelled = 0;
    for (let i = 0; i < 60; i++) {
      slide = iceMove(slide, { x: 0, y: 0 });
      travelled += slide.x;
    }
    expect(slide).toEqual({ x: 0, y: 0 });
    expect(travelled).toBeLessThan(500);
  });

  it('wind pushes softly: against it you still walk, with it you go no faster than top speed', () => {
    const wind = hazardsFor(37, 'oval').find((h) => h.kind === 'wind');
    expect(wind?.kind).toBe('wind');
    if (wind?.kind !== 'wind') return;
    expect(Math.hypot(wind.push.x, wind.push.y)).toBeLessThanOrEqual(WIND_PUSH + 1);
    const against = hazardMove([wind], wind, { x: -wind.push.x * 3, y: -wind.push.y * 3 });
    expect(against.x * -wind.push.x + against.y * -wind.push.y).toBeGreaterThan(0);
    const along = hazardMove([wind], wind, { x: Math.trunc((wind.push.x * SPEED_CAP) / WIND_PUSH), y: Math.trunc((wind.push.y * SPEED_CAP) / WIND_PUSH) });
    expect(Math.hypot(along.x, along.y)).toBeLessThanOrEqual(SPEED_CAP + 1);
    expect(hazardMove([wind], wind, { x: 0, y: 0 })).toEqual(wind.push);
  });

  it('a run on ice drifts on after the player lets go, and replays the same', () => {
    const ice = { kind: 'ice', x: 2_000, y: 0, r: 1_500 } as const;
    const options = { hazards: [ice], sparkFor: () => ({ x: 15_000, y: 0 }) };
    const run = createRun(5, options);
    for (let i = 0; i < 14; i++) step(run, { x: SPEED_CAP, y: 0 });
    const letGo = run.dot.x;
    step(run, { x: 0, y: 0 });
    expect(run.dot.x).toBeGreaterThan(letGo);
    expect(simulate(5, run.inputLog, options)).toMatchObject({ valid: true, checksum: run.checksum() });
  });
});
