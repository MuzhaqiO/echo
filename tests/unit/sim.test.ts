import { describe, expect, it } from 'vitest';
import { DASH_SPEED, DOT_RADIUS, POWER_STREAK, REVIVE_GRACE_TICKS, SPARK_RADIUS, STAR_DRIFT_SPEED } from '../../src/logic/config';
import { pickPower, powerTicks, type Power } from '../../src/logic/powers';
import { REVIVE_CANDIDATES } from '../../src/logic/safeSpot';
import { createRun, simulate, step, type Run, type RunOptions } from '../../src/logic/sim';
import { insideField } from '../../src/logic/fields';
import { hazardsFor, type Hazard } from '../../src/logic/hazards';
import type { Vec } from '../../src/logic/vec';

const ORIGIN: Vec = { x: 0, y: 0 };
const STILL: Vec = { x: 0, y: 0 };
const RIGHT: Vec = { x: 110, y: 0 };
const LEFT: Vec = { x: -110, y: 0 };
const DOWN: Vec = { x: 0, y: 110 };

/** Spark of loop N is positions[N - 1]; later loops reuse the last one. */
function sparks(...positions: Vec[]): RunOptions {
  return { sparkFor: (loop) => positions[Math.min(loop, positions.length) - 1] ?? ORIGIN };
}

/** `count` copies of `move`. */
function repeat(move: Vec, count: number): Vec[] {
  return Array.from({ length: count }, () => move);
}

function play(run: Run, log: readonly Vec[]): void {
  for (const input of log) step(run, input);
}

/**
 * Three sparks the dot reaches in a straight line each: loop 1 right along y = 0 (34 ticks,
 * caught at (3740, 0)), loop 2 down along x = 3740 (37 ticks), loop 3 left along y = 4070 (68 ticks).
 */
const THREE = sparks({ x: 4_450, y: 0 }, { x: 4_400, y: 4_400 }, { x: -4_400, y: 4_400 }, { x: 6_000, y: -6_000 });
const TO_FIRST = repeat(RIGHT, 34);
const TO_SECOND = repeat(DOWN, 37);
const TO_THIRD = repeat(LEFT, 68);

describe('loops and ghosts', () => {
  it('ends the loop the moment the spark is picked up, and the path so far becomes a ghost', () => {
    const run = createRun(1, THREE);
    play(run, TO_FIRST.slice(0, -1));
    expect([run.loop, run.tick, run.ghostCount]).toEqual([1, 33, 0]);
    const result = step(run, RIGHT);
    expect(result).toEqual({ loop: 1, tick: 33, pickedSpark: true, cleared: false, death: null, nearMiss: false, earned: null, teleported: false, coin: false, onPad: false });
    expect([run.loop, run.tick, run.ghostCount, run.loopsSurvived, run.sparkTicks]).toEqual([2, 0, 1, 1, 33]);
    expect(run.dot).toEqual({ x: 3_740, y: 0 });
    expect(run.spark).toEqual({ x: 4_400, y: 4_400 });
    expect(run.ghostLength(0)).toBe(34);
    expect(run.ghostPosition(0, 0)).toEqual({ x: 110, y: 0 });
    expect(run.ghostPosition(0, 33)).toEqual({ x: 3_740, y: 0 });
  });

  it('walks a shorter ghost back along its path, harmless only for 20 ticks after it appears', () => {
    const run = createRun(1, THREE);
    play(run, TO_FIRST);
    expect(run.ghostPosition(0, 34)).toEqual({ x: 3_630, y: 0 });
    expect(run.ghostPosition(0, 66 + 2)).toEqual(run.ghostPosition(0, 2));
    expect([0, 19, 20, 33, 34, 35, 66, 67].map((t) => run.ghostFrame(0, t))).toEqual([0, 19, 20, 33, 32, 31, 0, 1]);
    expect([0, 19, 20, 33, 34, 66, 67].map((t) => run.ghostSolid(0, t))).toEqual([false, false, true, true, true, true, true]);
    expect(() => run.ghostLength(1)).toThrow(RangeError);
  });

  it('keeps every ghost moving through a catch, never jumping', () => {
    const run = createRun(1, THREE);
    const seen: Vec[][] = [];
    for (const input of [...TO_FIRST, ...TO_SECOND, ...TO_THIRD, ...repeat(STILL, 200)]) {
      step(run, input);
      if (!run.alive) break;
      // Positions at the next tick to simulate: one tick later each step, across catches too.
      seen.push(Array.from({ length: run.ghostCount }, (_, i) => run.ghostPosition(i, run.tick)));
    }
    for (let t = 1; t < seen.length; t++) {
      const now = seen[t] ?? [];
      const before = seen[t - 1] ?? [];
      now.forEach((p, i) => {
        const q = before[i];
        if (q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThanOrEqual(110 * Math.SQRT2);
      });
    }
    expect(seen.at(-1)).toHaveLength(3);
  });

  it('writes the ghost position into the given object', () => {
    const run = createRun(1, THREE);
    play(run, TO_FIRST);
    const out = { x: 0, y: 0 };
    expect(run.ghostPosition(0, 5, out)).toBe(out);
    expect(out).toEqual({ x: 660, y: 0 });
  });

  it('records the capped input and keeps the dot in the field', () => {
    const run = createRun(1, sparks({ x: 0, y: 8_000 }));
    step(run, { x: 500.7, y: Number.NaN });
    expect(run.inputLog).toEqual([{ x: 140, y: 0 }]);
    play(run, repeat(RIGHT, 160));
    // At the oval's round right end, sliding along it.
    expect(run.dot.x).toBeGreaterThan(16_500);
    expect(insideField('oval', run.dot.x, run.dot.y, DOT_RADIUS)).toBe(true);
  });
});

describe('death and pickup', () => {
  /**
   * Loop 2 with the dot at (770, 0) and a ghost that stands at the origin for its
   * first 40 ticks (solid from tick 20), then walks right to the loop 1 spark.
   */
  function withGhostAtOrigin(options: RunOptions = sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 0 })): Run {
    const run = createRun(1, options);
    play(run, [...repeat(STILL, 40), ...repeat(RIGHT, 7)]);
    expect([run.loop, run.dot.x]).toEqual([2, 770]);
    return run;
  }

  it('ignores an overlap before tick 20 and kills at tick 20', () => {
    const run = withGhostAtOrigin();
    play(run, [...repeat(LEFT, 7), ...repeat(STILL, 13)]); // ticks 0 to 19, on the ghost from tick 6
    expect([run.alive, run.tick]).toEqual([true, 20]);
    const result = step(run, STILL);
    expect(result?.death).toEqual({ cause: 'ghost', loop: 2, tick: 20, ghost: 0 });
    expect(run.alive).toBe(false);
    expect(step(run, STILL)).toBeNull();
    expect(run.inputLog).toHaveLength(47 + 21);
  });

  it('gives one near miss per ghost per pass, never on a hit', () => {
    const run = withGhostAtOrigin();
    const near = (log: Vec[]): number[] =>
      log.flatMap((input) => {
        const result = step(run, input);
        return result?.nearMiss ? [result.tick] : [];
      });
    // 770 from the ghost: within 1 139 (a hit at 629, plus the near-miss margin) from tick 20 on, when it turns solid; once only.
    expect(near(repeat(STILL, 21))).toEqual([20]);
    // Away while it walks right to its path end (tick 46: a new pass), then back with it as it
    // walks home: 1 320 apart until it stands at the origin (tick 53), within 1 139 at tick 55.
    expect(near([...repeat(RIGHT, 12), ...repeat(STILL, 14), ...repeat(LEFT, 10), ...repeat(STILL, 11)])).toEqual([55]);
    expect(run.alive).toBe(true);
    // Walking into it is a hit, not a near miss.
    const hit = withGhostAtOrigin();
    play(hit, [LEFT, ...repeat(STILL, 19)]); // 660 from the ghost while it phases in
    const result = step(hit, LEFT); // 550 on the tick it turns solid
    expect([result?.death?.cause, result?.nearMiss]).toEqual(['ghost', false]);
  });

  it('revives after a ghost death at the next tick, keeping the ghosts, far from them', () => {
    const run = withGhostAtOrigin();
    play(run, [...repeat(LEFT, 7), ...repeat(STILL, 14)]);
    expect(run.death).toEqual({ cause: 'ghost', loop: 2, tick: 20, ghost: 0 });
    run.revive();
    expect([run.alive, run.loop, run.tick, run.ghostCount, run.graceLeft]).toEqual([true, 2, 21, 1, REVIVE_GRACE_TICKS]);
    expect(run.revives).toEqual([{ loop: 2, tick: 20, input: 68 }]);
    // On a candidate point, at least as far from the ghost as every other candidate.
    expect(REVIVE_CANDIDATES).toContainEqual(run.dot);
    expect(run.dot.x ** 2 + run.dot.y ** 2).toBeGreaterThan(6_000 ** 2);
    expect(() => run.revive()).toThrow('live');
  });

  it('lets no ghost kill during the grace ticks, and kills after them', () => {
    const run = withGhostAtOrigin(sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 8_000 }));
    play(run, [...repeat(LEFT, 7), ...repeat(STILL, 14)]);
    run.revive();
    // Walk back onto the standing ghost (frames 20 to 39 at the origin) and wait there.
    const toward = (d: number): number => Math.max(-90, Math.min(90, d));
    const ticks: number[] = [];
    while (run.alive && ticks.length < 600) {
      step(run, { x: toward(-run.dot.x), y: toward(-run.dot.y) });
      ticks.push(run.graceLeft);
    }
    expect(run.death?.cause).toBe('ghost');
    // The killing tick came after grace ran out.
    expect(ticks.length).toBeGreaterThan(REVIVE_GRACE_TICKS);
    expect(run.graceLeft).toBe(0);
  });

  it('revives after a missed spark with the loop clock at tick 0', () => {
    const run = createRun(1, sparks({ x: 4_400, y: 0 }, { x: 8_000, y: 0 }));
    play(run, [...TO_FIRST, ...repeat(DOWN, 10), ...repeat(STILL, 470)]); // off the ghost's line
    expect(run.death).toEqual({ cause: 'missed-spark', loop: 2, tick: 479, ghost: null });
    run.revive();
    expect([run.alive, run.loop, run.tick, run.ghostCount]).toEqual([true, 2, 0, 1]);
    play(run, repeat(STILL, 479));
    expect(run.alive).toBe(true);
    step(run, STILL);
    expect(run.death?.cause).toBe('missed-spark');
  });

  it('makes a ghost harmless for 20 ticks on both sides of a revive teleport it replays', () => {
    const run = withGhostAtOrigin(sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 0 }, { x: 8_000, y: 8_000 }));
    play(run, [...repeat(LEFT, 7), ...repeat(STILL, 14)]);
    run.revive();
    const jump = run.tick; // first path frame after the teleport: 21
    // Walk to the loop 2 spark, wherever the revive put the dot, so loop 2 becomes ghost 1.
    while (run.loop === 2 && run.alive) {
      const dx = -8_000 - run.dot.x;
      const dy = 0 - run.dot.y;
      step(run, { x: Math.max(-110, Math.min(110, dx)), y: Math.max(-110, Math.min(110, dy)) });
    }
    expect([run.loop, run.ghostCount]).toEqual([3, 2]);
    // Loop 3 started when ghost 1 appeared, so its frame is the tick on the way out
    // (frame 0 is still its phase-in).
    expect([jump - 21, jump - 20, jump, jump + 19, jump + 20].map((t) => run.ghostSolid(1, t))).toEqual([false, false, false, false, true]);
    // And on the way back: frame f again at tick 2 (L - 1) - f.
    const back = (frame: number): number => 2 * (run.ghostLength(1) - 1) - frame;
    expect([jump + 20, jump + 19, jump - 20, jump - 21].map((f) => run.ghostSolid(1, back(f)))).toEqual([true, false, false, true]);
  });

  it('refuses to revive a live or cleared run, and replays revives', () => {
    expect(() => createRun(1).revive()).toThrow('live');
    const cleared = createRun(1, { ...THREE, goal: 1 });
    play(cleared, [...TO_FIRST, ...TO_SECOND]);
    expect(cleared.cleared).toBe(true);
    expect(() => cleared.revive()).toThrow('cleared');

    const run = withGhostAtOrigin();
    play(run, [...repeat(LEFT, 7), ...repeat(STILL, 14)]);
    run.revive();
    play(run, repeat(STILL, 30));
    const replay = simulate(1, run.inputLog, sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 0 }), run.revives.map((r) => r.input));
    expect(replay.valid && replay.checksum).toBe(run.checksum());
    expect(simulate(1, run.inputLog, sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 0 }))).toMatchObject({ valid: false });
    expect(simulate(1, [STILL, STILL], undefined, [1])).toMatchObject({ valid: false, reason: 'revive while alive' });
  });

  it('hits at 85 % of the two 370 radii: closer than 629', () => {
    const at = (x: number): boolean => {
      const run = withGhostAtOrigin();
      play(run, [LEFT, { x: x - 660, y: 0 }, ...repeat(STILL, 20)]);
      return run.alive;
    };
    expect(at(629)).toBe(true);
    expect(at(628)).toBe(false);
  });

  it("scales the hit with the run's radius, and counts it in the checksum", () => {
    const at = (x: number): Run => {
      const run = createRun(1, { ...sparks({ x: 2_500, y: 0 }, { x: -8_000, y: 0 }), radius: 700 });
      play(run, [...repeat(STILL, 40), ...repeat(RIGHT, 13)]);
      expect([run.loop, run.dot.x, run.radius]).toEqual([2, 1_430, 700]);
      play(run, [LEFT, { x: x - 1_320, y: 0 }, ...repeat(STILL, 20)]);
      return run;
    };
    // 85 % of 700 + 700.
    expect(at(1_190).alive).toBe(true);
    expect(at(1_189).alive).toBe(false);
    const plain = createRun(1);
    const sized = createRun(1, { radius: DOT_RADIUS });
    expect(sized.checksum()).not.toBe(plain.checksum());
  });

  it('checks ghosts before the spark', () => {
    // The loop 2 spark sits by the ghost: in reach (900 to 760) only on tick 20, when the ghost turns solid (560 away).
    const run = withGhostAtOrigin(sparks({ x: 1_500, y: 0 }, { x: -200, y: 0 }));
    play(run, [{ x: -100, y: 0 }, ...repeat(STILL, 19), LEFT]);
    expect(run.death).toEqual({ cause: 'ghost', loop: 2, tick: 20, ghost: 0 });
    expect(run.ghostCount).toBe(1);
  });

  it('kills with missed-spark at the end of tick 479', () => {
    const run = createRun(1, sparks({ x: 8_000, y: 0 }));
    play(run, repeat(STILL, 479));
    expect(run.alive).toBe(true);
    step(run, STILL);
    expect(run.death).toEqual({ cause: 'missed-spark', loop: 1, tick: 479, ghost: null });
    expect([run.loopsSurvived, run.ghostCount]).toEqual([0, 0]);
  });

  it('picks up the spark at distance 790 but not 791', () => {
    for (const [x, loop] of [[790, 2], [791, 1]] as const) {
      const run = createRun(1, sparks({ x, y: 0 }, { x: 8_000, y: 0 }));
      step(run, STILL);
      expect(run.loop).toBe(loop);
    }
  });

  it('picks up the spark on tick 479', () => {
    const run = createRun(1, sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 0 }));
    play(run, [...repeat(STILL, 473), ...repeat(RIGHT, 7)]); // 730 from the spark on tick 479
    expect([run.alive, run.loop, run.sparkTicks, run.ghostLength(0)]).toEqual([true, 2, 479, 480]);
  });
});

describe('goal', () => {
  const goal = (n: number): RunOptions => ({ ...THREE, goal: n });

  it('clears goal 1 when the spark is picked up with 1 ghost', () => {
    const run = createRun(1, goal(1));
    play(run, TO_FIRST);
    expect([run.cleared, run.over, run.loop, run.ghostCount]).toEqual([false, false, 2, 1]);
    const results = TO_SECOND.map((input) => step(run, input));
    expect(results.at(-1)).toEqual({ loop: 2, tick: 36, pickedSpark: true, cleared: true, death: null, nearMiss: false, earned: null, teleported: false, coin: false, onPad: false });
    expect(results.slice(0, -1).some((r) => r?.cleared)).toBe(false);
    expect([run.cleared, run.over, run.alive, run.loopsSurvived, run.ghostCount]).toEqual([true, true, true, 2, 1]);
    expect(run.spark).toEqual({ x: 4_400, y: 4_400 });
    expect(step(run, STILL)).toBeNull();
  });

  it('needs N ghosts for goal N', () => {
    const run = createRun(1, goal(2));
    play(run, [...TO_FIRST, ...TO_SECOND]);
    expect([run.cleared, run.loop, run.ghostCount]).toEqual([false, 3, 2]);
    play(run, TO_THIRD);
    expect([run.cleared, run.alive, run.loopsSurvived]).toEqual([true, true, 3]);
  });

  it('is not a clear when the goal loop ends in a death', () => {
    const run = createRun(1, { ...sparks({ x: 1_500, y: 0 }, { x: -8_000, y: 0 }), goal: 1 });
    play(run, [...repeat(STILL, 40), ...repeat(RIGHT, 7), ...repeat(LEFT, 7), ...repeat(STILL, 14)]);
    expect([run.alive, run.cleared, run.over]).toEqual([false, false, true]);
  });

  it('replays a clear, and rejects inputs after it', () => {
    const log = [...TO_FIRST, ...TO_SECOND];
    expect(simulate(1, log, goal(1))).toMatchObject({ valid: true, cleared: true, loopsSurvived: 2 });
    expect(simulate(1, [...log, STILL], goal(1))).toMatchObject({ valid: false, index: 71 });
  });
});

describe('simulate', () => {
  const log = [...TO_FIRST, ...TO_SECOND, ...TO_THIRD, ...repeat({ x: 33, y: -77 }, 100)];

  it('is deterministic and matches the golden checksum', () => {
    const first = simulate(12345, log, THREE);
    expect(simulate(12345, log, THREE)).toEqual(first);
    expect(first).toMatchObject({ valid: true, loop: 4, tick: 100, loopsSurvived: 3, cleared: false, death: null });
    // 2026-12-30: three catches no longer earn a power (POWER_STREAK 5), so no power joins the checksum
    // and it is the ghosts-only value again (recorded 2026-12-29 when ghosts started walking their paths back and forth).
    expect(first.valid && first.checksum).toBe(2_561_011_256);
  });

  it('matches live stepping, and the state checksum sees one changed input', () => {
    const run = createRun(12345, THREE);
    play(run, log);
    const result = simulate(12345, run.inputLog, THREE);
    expect(result.valid && result.checksum).toBe(run.checksum());
    const changed = simulate(12345, [...log.slice(0, -1), STILL], THREE);
    expect(changed.valid && changed.checksum).not.toBe(run.checksum());
  });

  it('rejects a vector longer than the cap, or not an integer', () => {
    for (const bad of [{ x: 141, y: 0 }, { x: 140, y: 140 }, { x: 0.5, y: 0 }]) {
      expect(simulate(1, [STILL, bad], THREE)).toMatchObject({ valid: false, index: 1 });
    }
  });

  it('rejects inputs after death', () => {
    const dead = sparks({ x: 8_000, y: 0 });
    expect(simulate(1, repeat(STILL, 481), dead)).toMatchObject({ valid: false, index: 480 });
  });
});

describe('ghost paths', () => {
  it('gives a ghost its whole path, frame by frame', () => {
    const run = createRun(1, THREE);
    play(run, TO_FIRST);
    const path = run.ghostPath(0);
    expect(path).toHaveLength(34);
    expect(path[0]).toEqual({ x: 110, y: 0 });
    expect(path[33]).toEqual({ x: 3_740, y: 0 });
    expect(() => run.ghostPath(1)).toThrow(RangeError);
  });
});

/** A seed whose first earned power is `power`. */
function seedFor(power: Power): number {
  let seed = 1;
  while (pickPower(seed, 0) !== power) seed += 1;
  return seed;
}

/** THREE's catches earn a power in these tests: the streak is 3 long. */
const STREAK_3: RunOptions = { ...THREE, powerStreak: 3 };

/** A run that has just earned its first power with THREE's three catches: at loop 4 tick 0, dot at (-3740, 4070). */
function earned(power: Power, options: RunOptions = STREAK_3): Run {
  const run = createRun(seedFor(power), { powerStreak: 3, ...options });
  play(run, [...TO_FIRST, ...TO_SECOND, ...TO_THIRD]);
  return run;
}

describe('superpowers', () => {
  it('catches in a row earn one power, slow ones too; a death ends the streak', () => {
    expect(POWER_STREAK).toBe(5);
    const run = createRun(seedFor('slow'), STREAK_3);
    play(run, [...TO_FIRST, ...TO_SECOND]);
    expect([run.streak, run.heldPower]).toEqual([2, null]);
    const last = TO_THIRD.map((input) => step(run, input)).at(-1);
    expect(last?.earned).toBe('slow');
    expect([run.streak, run.heldPower, run.loop]).toEqual([0, 'slow', 4]);

    const slow = createRun(seedFor('slow'), STREAK_3);
    play(slow, [...repeat(STILL, 300), ...TO_FIRST, ...TO_SECOND, ...TO_THIRD]);
    expect([slow.loop, slow.heldPower]).toEqual([4, 'slow']);

    const dies = createRun(1, STREAK_3);
    play(dies, TO_FIRST);
    expect(dies.streak).toBe(1);
    while (dies.alive) step(dies, STILL);
    dies.revive();
    expect(dies.streak).toBe(0);
  });

  it('is used once, only while held, and lasts its ticks', () => {
    const run = earned('magnet');
    expect(run.usePower()).toBe(true);
    expect(run.usePower()).toBe(false);
    expect(run.heldPower).toBeNull();
    expect(run.activePower).toEqual({ power: 'magnet', left: powerTicks('magnet'), ticks: powerTicks('magnet') });
    play(run, repeat(STILL, 10));
    expect(run.activePower?.left).toBe(powerTicks('magnet') - 10);
    expect(createRun(1, THREE).usePower()).toBe(false);
  });

  it('freeze holds every ghost where it is, then they carry on', () => {
    const run = earned('freeze');
    const at = (): Vec[] => Array.from({ length: run.ghostCount }, (_, i) => run.ghostPosition(i, run.tick));
    play(run, repeat(STILL, 5));
    run.usePower();
    const frozen = at();
    for (let k = 0; k < powerTicks('freeze'); k++) {
      step(run, STILL);
      expect(at()).toEqual(frozen);
    }
    expect(run.alive).toBe(true);
    play(run, repeat(STILL, 10));
    expect(at()).not.toEqual(frozen);
  });

  it('slow-mo moves ghosts half as far', () => {
    const plain = earned('slow');
    const slowed = earned('slow');
    slowed.usePower();
    play(plain, repeat(STILL, 40));
    play(slowed, repeat(STILL, 40));
    expect(slowed.ghostAge(0, slowed.tick)).toBe(plain.ghostAge(0, plain.tick) - 20);
  });

  it('ghost walk lets the dot pass through a ghost', () => {
    // Ghost 2 walks right to left along y = 4070 as the dot runs left to right: they meet.
    const control = earned('phase');
    play(control, repeat(RIGHT, 50));
    expect(control.death).toMatchObject({ cause: 'ghost', ghost: 2 });
    const walker = earned('phase');
    walker.usePower();
    play(walker, repeat(RIGHT, 50));
    expect(walker.alive).toBe(true);
  });

  it('magnet catches the star from three times as far', () => {
    const reach = DOT_RADIUS + SPARK_RADIUS;
    const near = sparks({ x: 4_450, y: 0 }, { x: 4_400, y: 4_400 }, { x: -4_400, y: 4_400 }, { x: -3_740 + 2 * reach, y: 4_070 });
    const without = earned('magnet', near);
    expect(step(without, STILL)?.pickedSpark).toBe(false);
    const withIt = earned('magnet', near);
    withIt.usePower();
    expect(step(withIt, STILL)?.pickedSpark).toBe(true);
  });

  it('dash moves the dot at DASH_SPEED, the way it is steered or last went', () => {
    const plain = earned('dash');
    const dashing = earned('dash');
    dashing.usePower();
    const from = dashing.dot.x;
    play(plain, repeat(RIGHT, 10));
    play(dashing, repeat(RIGHT, 10));
    expect(plain.dot.x - from).toBe(1_100);
    expect(dashing.dot.x - from).toBeGreaterThanOrEqual(DASH_SPEED * 10 - 10);
    // Not steered: on the way it last went (left, from THREE's third catch).
    const coasting = earned('dash');
    coasting.usePower();
    play(coasting, repeat(STILL, 5));
    expect(coasting.dot.x - from).toBeLessThanOrEqual(-DASH_SPEED * 5 + 10);
    expect(simulate(coasting.seed, coasting.inputLog, STREAK_3, [], coasting.powerUses)).toMatchObject({ valid: true, checksum: coasting.checksum() });
  });

  it('lasts longer with upgrade levels', () => {
    const run = earned('freeze', { ...STREAK_3, powerLevels: { freeze: 2, phase: 0, slow: 0, magnet: 0, dash: 0, decoy: 0 } });
    run.usePower();
    expect(run.activePower?.ticks).toBe(powerTicks('freeze', 2));
    expect(powerTicks('freeze', 2)).toBeGreaterThan(powerTicks('freeze'));
  });

  it('can start holding a power (a power charge), and replays it', () => {
    const run = createRun(1, { ...THREE, startPower: 'slow' });
    expect([run.heldPower, run.heldFromStart]).toEqual(['slow', true]);
    play(run, repeat(RIGHT, 3));
    expect(run.usePower()).toBe(true);
    expect([run.heldPower, run.heldFromStart, run.activePower?.power]).toEqual([null, false, 'slow']);
    play(run, repeat(RIGHT, 20));
    const options = { ...THREE, startPower: 'slow' as const };
    expect(simulate(1, run.inputLog, options, [], run.powerUses)).toMatchObject({ valid: true, checksum: run.checksum() });
    // The streak earns nothing while the start power is still held.
    const holding = createRun(1, { ...STREAK_3, startPower: 'magnet' });
    play(holding, [...TO_FIRST, ...TO_SECOND, ...TO_THIRD]);
    expect([holding.heldPower, holding.streak]).toEqual(['magnet', 0]);
  });

  it('replays the power uses of a recorded run', () => {
    const run = earned('freeze');
    run.usePower();
    play(run, repeat(STILL, 30));
    const replay = simulate(run.seed, run.inputLog, STREAK_3, [], run.powerUses);
    expect(replay).toMatchObject({ valid: true, checksum: run.checksum() });
    expect(simulate(run.seed, run.inputLog, STREAK_3)).not.toMatchObject({ checksum: run.checksum() });
    expect(simulate(1, [STILL, STILL], THREE, [], [1])).toMatchObject({ valid: false, reason: 'power not available' });
  });
});

describe('hazards', () => {
  const portalPair = (): Hazard[] => [
    { kind: 'portal', x: 2_000, y: 0, r: 800, to: { x: -5_000, y: 0 }, pair: 0 },
    { kind: 'portal', x: -5_000, y: 0, r: 800, to: { x: 2_000, y: 0 }, pair: 0 },
  ];

  it('pushes the dot its way on a pad, back against it, and slows it in mud', () => {
    const pad = { kind: 'pad', x: 0, y: 0, r: 1_000, push: { x: 130, y: 0 } } as const;
    const run = createRun(1, { ...sparks({ x: 9_000, y: 0 }), hazards: [pad] });
    step(run, RIGHT);
    expect(run.dot).toEqual({ x: 240, y: 0 });
    const back = createRun(1, { ...sparks({ x: 9_000, y: 0 }), hazards: [pad] });
    step(back, { x: -110, y: 0 });
    expect(back.dot).toEqual({ x: 20, y: 0 });
    const still = createRun(1, { ...sparks({ x: 9_000, y: 0 }), hazards: [pad] });
    step(still, { x: 0, y: 0 });
    expect(still.dot).toEqual({ x: 130, y: 0 });
    const slow = createRun(1, { ...sparks({ x: 9_000, y: 0 }), hazards: [{ kind: 'mud', x: 0, y: 0, r: 1_000 }] });
    step(slow, RIGHT);
    expect(slow.dot).toEqual({ x: 55, y: 0 });
  });

  it('sends the dot through a portal once, then it walks off the far end', () => {
    const run = createRun(1, { ...sparks({ x: 0, y: 8_000 }), hazards: portalPair() });
    const results = repeat(RIGHT, 30).map((input) => step(run, input));
    const jumps = results.filter((r) => r?.teleported).length;
    expect(jumps).toBe(1);
    expect(run.dot.x).toBeLessThan(-2_000);
  });

  it('keeps the replaying echo harmless around the portal jump', () => {
    const run = createRun(1, { ...sparks({ x: -3_000, y: 0 }, { x: 0, y: 8_000 }), hazards: portalPair() });
    let jumpTick = -1;
    for (let t = 0; t < 60 && run.loop === 1; t++) if (step(run, RIGHT)?.teleported) jumpTick = t;
    expect([run.loop, jumpTick > 0]).toEqual([2, true]);
    // Loop 2's ghost walks the same path: not solid in the frames around the jump.
    play(run, repeat(STILL, jumpTick));
    expect(run.ghostFrame(0, run.tick)).toBe(jumpTick);
    expect(run.ghostSolid(0, run.tick)).toBe(false);
  });

  it('keeps stars clear of portals and replays exactly', () => {
    const hazards = hazardsFor(19, 'oval');
    const run = createRun(5, { field: 'oval', hazards, goal: 30 });
    for (let loop = 1; loop <= 8; loop++) {
      for (const h of hazards) if (h.kind === 'portal') expect(Math.hypot(run.spark.x - h.x, run.spark.y - h.y)).toBeGreaterThan(h.r);
      const s = run.spark;
      while (run.loop === loop && run.alive) step(run, { x: Math.sign(s.x - run.dot.x) * 70, y: Math.sign(s.y - run.dot.y) * 70 });
      if (!run.alive) break;
    }
    const replay = simulate(5, run.inputLog, { field: 'oval', hazards, goal: 30 });
    expect(replay).toMatchObject({ valid: true, checksum: run.checksum() });
  });
});

describe('boss rounds', () => {
  it('drift: the star moves every tick and the run replays exactly', () => {
    const run = createRun(9, { field: 'oval', boss: 'drift', goal: 10 });
    const start = run.spark;
    play(run, repeat(STILL, 10));
    expect(run.spark).not.toEqual(start);
    expect(Math.hypot(run.spark.x - start.x, run.spark.y - start.y)).toBeLessThanOrEqual((STAR_DRIFT_SPEED + 1) * 10);
    play(run, repeat(RIGHT, 60));
    expect(simulate(9, run.inputLog, { field: 'oval', boss: 'drift', goal: 10 })).toMatchObject({ valid: true, checksum: run.checksum() });
  });

  it('shrink: the closing edge catches a dot that stays by the wall', () => {
    const edge = createRun(9, { field: 'rect', boss: 'shrink', goal: 10, sparkFor: () => ({ x: 0, y: -6_000 }) });
    play(edge, repeat(RIGHT, 200));
    expect(edge.death).toMatchObject({ cause: 'edge' });
    const middle = createRun(9, { field: 'rect', boss: 'shrink', goal: 10, sparkFor: () => ({ x: 0, y: -6_000 }) });
    play(middle, repeat(STILL, 300));
    expect(middle.alive).toBe(true);
    expect(middle.edgeInset).toBeGreaterThan(0);
  });

  it('shrink: stars stay inside the walls at their closest', () => {
    const run = createRun(4, { field: 'rect', boss: 'shrink', sparkFor: () => ({ x: 15_000, y: 8_000 }) });
    expect(Math.abs(run.spark.y)).toBeLessThan(9_200 - 2_600);
  });

  it('rush: echoes replay one and a half times as fast', () => {
    const rush = createRun(1, { ...THREE, boss: 'rush' });
    const plain = createRun(1, THREE);
    for (const run of [rush, plain]) play(run, TO_FIRST);
    expect([rush.ghostAge(0, 20), plain.ghostAge(0, 20)]).toEqual([30, 20]);
  });
});
