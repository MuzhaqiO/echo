import { describe, expect, it } from 'vitest';
import { ARENA_RADIUS, DOT_RADIUS, SPEED_CAP } from '../../src/logic/config';
import { FIELD_ORDER, fieldFor, fieldStart, insideField, moveInField } from '../../src/logic/fields';
import { createRng } from '../../src/logic/rng';
import { reviveCandidates } from '../../src/logic/safeSpot';
import { createSparkSequence } from '../../src/logic/sparks';
import { clampToArena } from '../../src/logic/vec';

describe('field shapes', () => {
  it('starts on the circle and cycles through every shape, the track at round 3 and every 6th after', () => {
    expect(fieldFor(1)).toBe('circle');
    expect(FIELD_ORDER.map((_, i) => fieldFor(i + 1))).toEqual(FIELD_ORDER);
    expect(fieldFor(7)).toBe('circle');
    expect([3, 9, 15].map(fieldFor)).toEqual(['track', 'track', 'track']);
  });

  it('fits every shape inside the arena square, with its start inside', () => {
    for (const shape of FIELD_ORDER) {
      expect(insideField(shape, ARENA_RADIUS + 1, 0, 0)).toBe(false);
      const start = fieldStart(shape);
      expect(insideField(shape, start.x, start.y, DOT_RADIUS)).toBe(true);
    }
  });

  it('has a hole in the middle of the track', () => {
    expect(insideField('track', 0, 0, 0)).toBe(false);
    expect(insideField('track', 0, -4_300, DOT_RADIUS)).toBe(true);
    expect(insideField('track', 9_000, 0, DOT_RADIUS)).toBe(true);
    expect(insideField('track', 9_900, 0, DOT_RADIUS)).toBe(false);
  });

  it('keeps the circle on its old projection rule', () => {
    const from = { x: 9_600, y: 0 };
    expect(moveInField('circle', from, { x: 110, y: 30 })).toEqual(clampToArena({ x: 9_710, y: 30 }));
  });

  it('slides along a wall instead of stopping', () => {
    // The square's right wall: a diagonal move keeps its downward part.
    const wall = 8_600 - DOT_RADIUS;
    expect(moveInField('square', { x: wall, y: 0 }, { x: 77, y: 77 })).toEqual({ x: wall, y: 77 });
  });

  it('never leaves any field on a long random walk', () => {
    for (const shape of FIELD_ORDER) {
      const rng = createRng(7);
      let p = fieldStart(shape);
      for (let i = 0; i < 4_000; i++) {
        p = moveInField(shape, p, { x: rng.int(-SPEED_CAP, SPEED_CAP), y: rng.int(-SPEED_CAP, SPEED_CAP) });
        expect(insideField(shape, p.x, p.y, DOT_RADIUS)).toBe(true);
      }
    }
  });

  it('places sparks and revive spots inside the field', () => {
    for (const shape of FIELD_ORDER) {
      const sparkFor = createSparkSequence(99, shape);
      for (let loop = 1; loop <= 30; loop++) {
        const spark = sparkFor(loop);
        expect(insideField(shape, spark.x, spark.y, DOT_RADIUS)).toBe(true);
      }
      const spots = reviveCandidates(shape);
      expect(spots.length).toBeGreaterThan(10);
      for (const p of spots) expect(insideField(shape, p.x, p.y, DOT_RADIUS)).toBe(true);
    }
  });

  it('keeps the circle sparks of a seed unchanged', () => {
    const a = createSparkSequence(1234);
    const b = createSparkSequence(1234, 'circle');
    for (let loop = 1; loop <= 10; loop++) expect(b(loop)).toEqual(a(loop));
  });
});
