import { describe, expect, it } from 'vitest';
import { DOT_RADIUS, FIELD_HALF_H, FIELD_HALF_W, SPARK_MAX_WALK, SPEED_CAP } from '../../src/logic/config';
import { BOSS_FIELDS, FIELD_ORDER, FIELDS, fieldFor, fieldStart, insideField, isWinding, moveInField, walkDistance, type FieldShape } from '../../src/logic/fields';
import { createRng } from '../../src/logic/rng';
import { reviveCandidates } from '../../src/logic/safeSpot';
import { createSparkSequence } from '../../src/logic/sparks';

const ALL = Object.keys(FIELDS) as FieldShape[];

describe('field shapes', () => {
  it('starts on the oval and cycles through every shape; boss rounds have their own', () => {
    expect(fieldFor(1)).toBe('oval');
    expect(FIELD_ORDER.map((_, i) => fieldFor(i + 1))).toEqual(FIELD_ORDER);
    expect([10, 20, 30, 40, 50, 60].map(fieldFor)).toEqual([...BOSS_FIELDS, BOSS_FIELDS[0]]);
    expect(new Set(FIELD_ORDER)).toEqual(new Set(ALL));
  });

  it('fits every shape inside the wide box, with its start inside', () => {
    for (const shape of ALL) {
      expect(insideField(shape, FIELD_HALF_W + 1, 0, 0)).toBe(false);
      expect(insideField(shape, 0, FIELD_HALF_H + 1, 0)).toBe(false);
      const start = fieldStart(shape);
      expect(insideField(shape, start.x, start.y, DOT_RADIUS), shape).toBe(true);
    }
  });

  it('is about 1.7 times as wide as tall', () => {
    expect(insideField('oval', 16_000, 0, DOT_RADIUS)).toBe(true);
    expect(insideField('oval', 0, 9_500, DOT_RADIUS)).toBe(true);
    expect(insideField('oval', 16_000, 9_000, DOT_RADIUS)).toBe(false);
    expect(insideField('rect', 16_000, 8_800, DOT_RADIUS)).toBe(true);
  });

  it('measures insets from the nearest edge, also outside it', () => {
    // The rect's right wall is at 16 400.
    expect(insideField('rect', 16_000, 0, 400)).toBe(true);
    expect(insideField('rect', 16_001, 0, 400)).toBe(false);
    expect(insideField('rect', 16_600, 0, -200)).toBe(true);
    expect(insideField('rect', 16_601, 0, -200)).toBe(false);
    // The cross's inside corner.
    expect(insideField('cross', 5_000, 5_000, 0)).toBe(false);
    expect(insideField('cross', 3_000, 5_000, DOT_RADIUS)).toBe(true);
  });

  it('slides along a wall instead of stopping', () => {
    const wall = 16_400 - DOT_RADIUS;
    expect(moveInField('rect', { x: wall, y: 0 }, { x: 98, y: 98 })).toEqual({ x: wall, y: 98 });
  });

  it('never leaves any field on a long random walk', () => {
    for (const shape of ALL) {
      const rng = createRng(7);
      let p = fieldStart(shape);
      for (let i = 0; i < 4_000; i++) {
        p = moveInField(shape, p, { x: rng.int(-SPEED_CAP, SPEED_CAP), y: rng.int(-SPEED_CAP, SPEED_CAP) });
        expect(insideField(shape, p.x, p.y, DOT_RADIUS)).toBe(true);
      }
    }
  });

  it('places sparks and revive spots inside the field', () => {
    for (const shape of ALL) {
      const sparkFor = createSparkSequence(99, shape);
      for (let loop = 1; loop <= 30; loop++) {
        const spark = sparkFor(loop);
        expect(insideField(shape, spark.x, spark.y, DOT_RADIUS)).toBe(true);
      }
      const spots = reviveCandidates(shape);
      expect(spots.length).toBeGreaterThan(40);
      for (const p of spots) expect(insideField(shape, p.x, p.y, DOT_RADIUS)).toBe(true);
    }
  });

  it('keeps each spark on a winding corridor a walk of at most SPARK_MAX_WALK from the last', () => {
    for (const shape of ['snake', 'serpentine'] as const) {
      for (let seed = 0; seed < 40; seed++) {
        const sparkFor = createSparkSequence(seed, shape);
        let previous = fieldStart(shape);
        for (let loop = 1; loop <= 20; loop++) {
          const spark = sparkFor(loop);
          expect(walkDistance(shape, previous, spark)).toBeLessThanOrEqual(SPARK_MAX_WALK);
          previous = spark;
        }
      }
    }
    // Along the corridor, not across its walls: the top and middle lanes' right ends are 6 400 apart but a bend apart to walk.
    expect(walkDistance('serpentine', { x: 11_000, y: -6_400 }, { x: 11_000, y: 0 })).toBeGreaterThan(10_000);
  });
  it('calls the bending paths winding', () => {
    expect(FIELD_ORDER.filter(isWinding)).toEqual(['snake', 'serpentine']);
  });
});
