import { describe, expect, it } from 'vitest';
import { DOT_RADIUS } from '../../src/logic/config';
import { FIELD_ORDER, fieldStart, insideField } from '../../src/logic/fields';
import { clearOfPortals, hazardAt, hazardMove, hazardSpeed, hazardsFor } from '../../src/logic/hazards';

describe('hazardsFor', () => {
  it('has none before round 7, then pads, then mud from 13 and portals from 19', () => {
    const kinds = (round: number): string[] => [...new Set(hazardsFor(round, 'circle').map((h) => h.kind))];
    expect(kinds(6)).toEqual([]);
    expect(kinds(7)).toEqual(['pad']);
    expect(kinds(13)).toEqual(['pad', 'mud']);
    expect(kinds(19)).toEqual(['pad', 'mud', 'portal']);
  });
  it('fits every hazard inside every field, clear of the start and of each other', () => {
    for (const shape of FIELD_ORDER) {
      const hazards = hazardsFor(30, shape);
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
    const portals = hazardsFor(19, 'track').filter((h) => h.kind === 'portal');
    expect(portals).toHaveLength(2);
    const [a, b] = portals;
    expect(a?.kind === 'portal' && b?.kind === 'portal' && a.to.x === b.x && b.to.x === a.x).toBe(true);
  });
});

describe('hazard effects', () => {
  const hazards = hazardsFor(19, 'circle');
  const pad = hazards.find((h) => h.kind === 'pad');
  const mud = hazards.find((h) => h.kind === 'mud');
  it('speeds a move up on a pad and slows it in mud', () => {
    if (!pad || !mud) throw new Error('missing hazards');
    expect(hazardMove(hazards, pad, { x: 110, y: 0 })).toEqual({ x: 176, y: 0 });
    expect(hazardMove(hazards, mud, { x: -110, y: 55 })).toEqual({ x: -55, y: 27 });
    expect(hazardMove(hazards, { x: 0, y: 0 }, { x: 110, y: 0 })).toEqual({ x: 110, y: 0 });
    expect([hazardSpeed(hazards, pad, 77), hazardSpeed(hazards, mud, 77)]).toEqual([123, 38]);
    expect(hazardAt(hazards, { x: 0, y: 0 })).toBeNull();
  });
  it('pushes a star out of a portal, staying in the field', () => {
    const portal = hazards.find((h) => h.kind === 'portal');
    if (!portal) throw new Error('missing portal');
    const keep = 900;
    const moved = clearOfPortals(hazards, { x: portal.x + 100, y: portal.y }, keep, (p) => insideField('circle', p.x, p.y, 500));
    expect(Math.hypot(moved.x - portal.x, moved.y - portal.y)).toBeGreaterThanOrEqual(portal.r + keep - 1);
    expect(clearOfPortals(hazards, { x: 0, y: 0 }, keep, () => true)).toEqual({ x: 0, y: 0 });
  });
});
