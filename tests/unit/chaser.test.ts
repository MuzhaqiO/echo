import { describe, expect, it } from 'vitest';
import { DOT_RADIUS, GHOST_PHASE_IN_TICKS, SPEED_CAP } from '../../src/logic/config';
import { chaseStep, chaseTarget, chaserSpeed, inSight, pickChaser } from '../../src/logic/chaser';
import { reviveCandidates } from '../../src/logic/safeSpot';
import { FIELD_ORDER, fieldStart, insideField } from '../../src/logic/fields';
import { pickPower } from '../../src/logic/powers';
import { createRun, step, type Run, type RunOptions } from '../../src/logic/sim';

const play = (run: Run, log: readonly Vec[]): void => {
  for (const input of log) step(run, input);
};
import { distanceSq, type Vec } from '../../src/logic/vec';

describe('chaser rules', () => {
  it('picks one of the first 5 ghosts from the seed, the same every time', () => {
    const picks = Array.from({ length: 200 }, (_, seed) => pickChaser(seed, 5));
    expect(new Set(picks)).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(pickChaser(42, 5)).toBe(pickChaser(42, 5));
  });

  it('moves at 60% of the player speed, 70% from 10 ghosts, 80% from 15', () => {
    expect([5, 9, 10, 14, 15, 30].map(chaserSpeed)).toEqual([66, 66, 77, 77, 88, 88].map((v) => (v * SPEED_CAP) / 110));
  });

  it('reaches the farthest spot of every field, round the bends of the winding ones', () => {
    for (const shape of FIELD_ORDER) {
      let p = fieldStart(shape);
      // The revive spot farthest from the start: on the serpentine, the far end of another lane.
      const target = reviveCandidates(shape).reduce((best, q) => (distanceSq(q, p) > distanceSq(best, p) ? q : best));
      let steps = 0;
      while (distanceSq(p, target) > 200 * 200 && steps < 2_000) {
        p = chaseStep(shape, p, target, 84);
        expect(insideField(shape, p.x, p.y, DOT_RADIUS)).toBe(true);
        steps += 1;
      }
      expect(steps, shape).toBeLessThan(2_000);
    }
  });

  it('follows the serpentine round its bend instead of pressing on the wall', () => {
    // From the middle lane's right end to the top lane's: blocked straight up, so it heads round the bend.
    const aim = chaseTarget('serpentine', { x: 9_000, y: 0 }, { x: 9_000, y: -6_400 });
    expect(aim.x).toBeGreaterThan(9_000);
  });

  it("sees across the field but not round the cross's corners", () => {
    expect(inSight('cross', { x: -10_000, y: 0 }, { x: 0, y: -8_000 })).toBe(false);
    expect(inSight('cross', { x: -10_000, y: 0 }, { x: 12_000, y: 0 })).toBe(true);
    expect(inSight('oval', { x: 0, y: -8_000 }, { x: 0, y: 8_000 })).toBe(true);
  });
});

/** Steps straight toward the spark until it is picked up (at most 400 ticks). */
function toSpark(run: Run): void {
  for (let i = 0; i < 400; i++) {
    const dx = run.spark.x - run.dot.x;
    const dy = run.spark.y - run.dot.y;
    const len = Math.hypot(dx, dy);
    const move = len === 0 ? { x: 0, y: 0 } : { x: Math.trunc((dx * 77) / len), y: Math.trunc((dy * 77) / len) };
    if (step(run, move)?.pickedSpark) return;
    if (!run.alive) throw new Error(`died on the way: ${JSON.stringify(run.death)}`);
  }
  throw new Error('no pickup');
}

/**
 * Sparks in a zigzag down the left of the field, 1 000 apart in y: every echo walks its own row,
 * and none comes near the dot's next row.
 */
const ZIGZAG: RunOptions = { sparkFor: (loop) => ({ x: loop % 2 === 1 ? 1_900 : 0, y: (loop - 1) * 1_000 }) };

function withGhosts(count: number, seed = 77, options: RunOptions = ZIGZAG): Run {
  const run = createRun(seed, options);
  for (let loop = 1; loop <= count; loop++) toSpark(run);
  return run;
}

/** `count` copies of `move`. */
const times = (move: Vec, count: number): Vec[] => Array<Vec>(count).fill(move);
const RIGHT = { x: SPEED_CAP, y: 0 };

describe('a run with a chaser', () => {
  it('has no chaser before 5 ghosts, then the seed picks one and keeps it', () => {
    expect(withGhosts(4).chaser).toBeNull();
    const run = withGhosts(5);
    expect(run.chaser).toBe(pickChaser(77, 5));
    toSpark(run);
    expect(run.ghostCount).toBe(6);
    expect(run.chaser).toBe(pickChaser(77, 5));
  });

  it('marks where the next echo will appear, unless it will be the chaser', () => {
    const seeds = Array.from({ length: 60 }, (_, seed) => seed);
    const hunter = seeds.find((seed) => pickChaser(seed, 5) === 4) ?? -1;
    const other = seeds.find((seed) => pickChaser(seed, 5) !== 4) ?? -1;
    const run = withGhosts(4, other);
    step(run, { x: 0, y: 0 });
    expect(run.nextEchoSpot()).toEqual(run.dot);
    expect(withGhosts(4, hunter).nextEchoSpot()).toBeNull();
    expect(withGhosts(2, other, { ...ZIGZAG, goal: 2 }).nextEchoSpot()).toBeNull();
  });

  it('waits where it stands through the phase-in, then hunts a still player down', () => {
    const run = withGhosts(5);
    const chaser = run.chaser ?? -1;
    // Far right of every replaying ghost's row, then stand still.
    let death = null;
    for (const move of [...times(RIGHT, 50), ...times({ x: 0, y: 0 }, 400)]) death ??= step(run, move)?.death ?? null;
    expect(death?.cause).toBe('ghost');
    expect(death?.ghost).toBe(chaser);
    const start = run.ghostPosition(chaser, 0);
    expect(run.ghostPosition(chaser, GHOST_PHASE_IN_TICKS - 1)).toEqual(start);
    for (let t = GHOST_PHASE_IN_TICKS; t <= (death?.tick ?? 0); t++) {
      const moved = distanceSq(run.ghostPosition(chaser, t - 1), run.ghostPosition(chaser, t));
      expect(moved).toBeLessThanOrEqual(chaserSpeed(5) ** 2);
    }
  });

  it('goes for the decoy while it lasts, then for the player again', () => {
    const seed = Array.from({ length: 400 }, (_, k) => k).find((k) => pickPower(k, 0) === 'decoy') ?? -1;
    const run = withGhosts(5, seed);
    expect(run.heldPower).toBe('decoy');
    const decoy = run.dot;
    expect(run.usePower()).toBe(true);
    expect(run.decoy).toEqual(decoy);
    const chaser = run.chaser ?? -1;
    play(run, times(RIGHT, 50));
    play(run, times({ x: 0, y: 0 }, 100));
    expect(run.alive).toBe(true);
    const hunter = run.ghostPosition(chaser, run.tick - 1);
    // Closer to the decoy than to the player, who ran off.
    expect(distanceSq(hunter, decoy)).toBeLessThan(distanceSq(hunter, run.dot));
    play(run, times({ x: 0, y: 0 }, 40));
    expect(run.decoy).toBeNull();
  });

  it('carries on from where it is through a catch', () => {
    const run = withGhosts(5);
    const chaser = run.chaser ?? -1;
    toSpark(run);
    const atCatch = run.ghostPosition(chaser, 0);
    step(run, { x: 0, y: 0 });
    expect(distanceSq(atCatch, run.ghostPosition(chaser, 0))).toBeLessThanOrEqual(chaserSpeed(6) ** 2);
  });

  it('cannot catch a player who keeps running', () => {
    const run = withGhosts(5);
    let death = null;
    const moves = [...times(RIGHT, 50), ...times({ x: 0, y: -SPEED_CAP }, 80), ...times({ x: -SPEED_CAP, y: 0 }, 100), ...times({ x: 0, y: SPEED_CAP }, 80)];
    for (const move of moves) death ??= step(run, move)?.death ?? null;
    expect(death).toBeNull();
  });

  it('replays the same with the same inputs, and the switch turns it off', () => {
    const a = withGhosts(6);
    const b = withGhosts(6);
    expect(a.checksum()).toBe(b.checksum());
    expect(withGhosts(6, 77, { ...ZIGZAG, noChaser: true }).chaser).toBeNull();
  });
});
