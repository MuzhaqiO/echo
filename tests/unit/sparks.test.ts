import { describe, expect, it } from 'vitest';
import type { Rng } from '../../src/logic/rng';
import { createRun, simulate, step } from '../../src/logic/sim';
import { SPARK_EDGE_MARGIN, SPARK_MIN_DISTANCE } from '../../src/logic/config';
import { insideField } from '../../src/logic/fields';
import { reviveCandidates } from '../../src/logic/safeSpot';
import { createSparkSequence, placeSparkIn } from '../../src/logic/sparks';
import { distanceSq, type Vec } from '../../src/logic/vec';

const ORIGIN: Vec = { x: 0, y: 0 };

/** Always draws the top of the range: the corner of the box, outside the oval. */
function cornerRng(): { rng: Rng; draws: () => number } {
  let calls = 0;
  const int = (_a: number, b: number): number => {
    calls += 1;
    return b;
  };
  return { rng: { next: () => 0, int }, draws: () => calls / 2 };
}

describe('spark sequence', () => {
  it('keeps 500 seeds x 50 rounds inside the field and SPARK_MIN_DISTANCE apart', () => {
    const bad: string[] = [];
    for (let seed = 0; seed < 500; seed++) {
      const sparkFor = createSparkSequence(seed);
      let previous = ORIGIN;
      for (let round = 1; round <= 50; round++) {
        const spark = sparkFor(round);
        const inside = insideField('oval', spark.x, spark.y, SPARK_EDGE_MARGIN);
        const integers = Number.isInteger(spark.x) && Number.isInteger(spark.y);
        if (!inside || !integers || distanceSq(spark, previous) < SPARK_MIN_DISTANCE ** 2) bad.push(`${seed}:${round}`);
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
  it.each([ORIGIN, { x: 6_000, y: 0 }, { x: 0, y: -5_000 }, { x: -9_000, y: 4_000 }])('places the spark at the revive spot farthest from %o', (previous) => {
    const stub = cornerRng();
    const spark = placeSparkIn('oval', previous, stub.rng);
    expect(stub.draws()).toBe(64);
    expect(reviveCandidates('oval')).toContainEqual(spark);
    for (const p of reviveCandidates('oval')) expect(distanceSq(p, previous)).toBeLessThanOrEqual(distanceSq(spark, previous));
  });
});

describe('seeded runs', () => {
  it('see the same sparks whatever the input log', () => {
    const sparkFor = createSparkSequence(12345);
    const runs = [createRun(12345), createRun(12345)] as const;
    step(runs[0], { x: 110, y: 0 });
    step(runs[1], { x: 0, y: -110 });
    for (const run of runs) {
      expect(run.spark).toEqual(sparkFor(1));
    }
  });

  it('keep the sequence across a loop end', () => {
    const sparkFor = createSparkSequence(12345);
    const run = createRun(12345);
    const target = sparkFor(1);
    const clamp = (d: number): number => Math.max(-70, Math.min(70, d));
    while (run.loop === 1 && run.alive) step(run, { x: clamp(target.x - run.dot.x), y: clamp(target.y - run.dot.y) });
    expect([run.loop, run.spark]).toEqual([2, sparkFor(2)]);
    const replay = simulate(12345, run.inputLog);
    expect(replay.valid && replay.checksum).toBe(run.checksum());
  });
});
