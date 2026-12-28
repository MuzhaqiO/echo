import { describe, expect, it } from 'vitest';
import type { Rng } from '../../src/logic/rng';
import { createRun, simulate, step } from '../../src/logic/sim';
import { createSparkSequence, placeSpark } from '../../src/logic/sparks';
import { distanceSq, type Vec } from '../../src/logic/vec';

const ORIGIN: Vec = { x: 0, y: 0 };

/** Always draws the top of the range: the corner of the square, outside the disk. */
function cornerRng(): { rng: Rng; draws: () => number } {
  let calls = 0;
  const int = (_a: number, b: number): number => {
    calls += 1;
    return b;
  };
  return { rng: { next: () => 0, int }, draws: () => calls / 2 };
}

describe('spark sequence', () => {
  it('keeps 1000 seeds x 50 rounds inside 8800 and at least 5000 apart', () => {
    const bad: string[] = [];
    for (let seed = 0; seed < 1_000; seed++) {
      const sparkFor = createSparkSequence(seed);
      let previous = ORIGIN;
      for (let round = 1; round <= 50; round++) {
        const spark = sparkFor(round);
        const inside = distanceSq(spark, ORIGIN) <= 8_800 ** 2;
        const integers = Number.isInteger(spark.x) && Number.isInteger(spark.y);
        if (!inside || !integers || distanceSq(spark, previous) < 5_000 ** 2) bad.push(`${seed}:${round}`);
        previous = spark;
      }
    }
    expect(bad).toEqual([]);
  });

  it('gives the same spark whatever order rounds are read in', () => {
    const inOrder = createSparkSequence(7);
    const expected = [1, 2, 3].map(inOrder);
    const jumped = createSparkSequence(7);
    expect([jumped(3), jumped(1), jumped(2)]).toEqual([expected[2], expected[0], expected[1]]);
  });
});

describe('fallback after 64 rejected draws', () => {
  it.each([
    [ORIGIN, { x: 8_800, y: 0 }],
    [{ x: 6_000, y: 0 }, { x: -8_800, y: 0 }],
    [{ x: 0, y: -5_000 }, { x: 0, y: 8_800 }],
    [{ x: 3_000, y: 4_000 }, { x: -5_280, y: -7_040 }],
  ])('places the spark opposite %o', (previous, expected) => {
    const stub = cornerRng();
    expect(placeSpark(previous, stub.rng)).toEqual(expected);
    expect(stub.draws()).toBe(64);
  });

  it('stays within 8800 when the length is not a whole number', () => {
    const spark = placeSpark({ x: 1, y: 1 }, cornerRng().rng);
    expect(distanceSq(spark, ORIGIN)).toBeLessThanOrEqual(8_800 ** 2);
    expect(spark.x).toBeLessThan(0);
    expect(spark.y).toBeLessThan(0);
  });
});

describe('seeded runs', () => {
  it('see the same sparks whatever the input log', () => {
    const sparkFor = createSparkSequence(12345);
    const runs = [createRun(12345), createRun(12345)] as const;
    step(runs[0], { x: 110, y: 0 });
    step(runs[1], { x: 0, y: -110 });
    for (const run of runs) {
      expect([run.spark, run.nextSpark]).toEqual([sparkFor(1), sparkFor(2)]);
    }
  });

  it('keep the sequence across a round end', () => {
    const sparkFor = createSparkSequence(12345);
    const run = createRun(12345);
    const target = sparkFor(1);
    for (let tick = 0; tick < 480; tick++) {
      const clamp = (d: number): number => Math.max(-70, Math.min(70, d));
      step(run, { x: clamp(target.x - run.dot.x), y: clamp(target.y - run.dot.y) });
    }
    expect([run.round, run.spark, run.nextSpark]).toEqual([2, sparkFor(2), sparkFor(3)]);
    const replay = simulate(12345, run.inputLog);
    expect(replay.valid && replay.checksum).toBe(run.checksum());
  });
});
