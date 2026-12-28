import { describe, expect, it } from 'vitest';
import { DOT_RADIUS, GHOST_PHASE_IN_TICKS, SPEED_CAP } from '../../src/logic/config';
import { chaseStep, chaserSpeed, inSight, pickChaser } from '../../src/logic/chaser';
import { FIELD_ORDER, fieldStart, insideField } from '../../src/logic/fields';
import { createRun, step, type Run, type RunOptions } from '../../src/logic/sim';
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

  it('reaches a still target on every field, round the infield on the track', () => {
    const far: Record<string, Vec> = { track: { x: 0, y: 4_300 } };
    for (const shape of FIELD_ORDER) {
      let p = fieldStart(shape);
      const target = far[shape] ?? { x: -p.x + 1_000, y: 5_000 };
      if (!insideField(shape, target.x, target.y, DOT_RADIUS)) throw new Error(`bad target on ${shape}`);
      let steps = 0;
      while (distanceSq(p, target) > 200 * 200 && steps < 1_000) {
        p = chaseStep(shape, p, target, 66);
        expect(insideField(shape, p.x, p.y, DOT_RADIUS)).toBe(true);
        steps += 1;
      }
      expect(steps, shape).toBeLessThan(1_000);
    }
  });

  it('sees across the field but not through the track infield', () => {
    expect(inSight('track', { x: 0, y: -4_300 }, { x: 0, y: 4_300 })).toBe(false);
    expect(inSight('track', { x: -3_000, y: -4_300 }, { x: 3_000, y: -4_300 })).toBe(true);
    expect(inSight('circle', { x: 0, y: -8_000 }, { x: 0, y: 8_000 })).toBe(true);
  });
});

/** Steps with `move` until a spark is picked up (at most 400 ticks). */
function toSpark(run: Run, move: Vec): void {
  for (let i = 0; i < 400; i++) if (step(run, move)?.pickedSpark) return;
  throw new Error('no pickup');
}

/** Sparks alternate between x = 1 900 and the middle: each loop's path is under the phase-in, so replaying ghosts never kill. */
const SHUTTLE: RunOptions = { sparkFor: (loop) => (loop % 2 === 1 ? { x: 1_900, y: 0 } : { x: 0, y: 0 }) };
const RIGHT = { x: SPEED_CAP, y: 0 };
const LEFT = { x: -SPEED_CAP, y: 0 };

function withGhosts(count: number, options: RunOptions = SHUTTLE): Run {
  const run = createRun(77, options);
  for (let loop = 1; loop <= count; loop++) toSpark(run, loop % 2 === 1 ? RIGHT : LEFT);
  return run;
}

describe('a run with a chaser', () => {
  it('has no chaser before 5 ghosts, then the seed picks one and keeps it', () => {
    expect(withGhosts(4).chaser).toBeNull();
    const run = withGhosts(5);
    expect(run.chaser).toBe(pickChaser(77, 5));
    toSpark(run, LEFT);
    expect(run.ghostCount).toBe(6);
    expect(run.chaser).toBe(pickChaser(77, 5));
  });

  it('hides only the chaser spawn mark', () => {
    expect(withGhosts(4).spawnPoints()).toHaveLength(4);
    expect(withGhosts(5).spawnPoints()).toHaveLength(4);
  });

  it('waits at its spawn through the phase-in, then hunts a still player down', () => {
    const run = withGhosts(5);
    const chaser = run.chaser ?? -1;
    let death = null;
    for (let i = 0; i < 480 && !death; i++) death = step(run, { x: 0, y: 0 })?.death ?? null;
    const spawn = run.ghostPosition(chaser, 0);
    expect(death?.cause).toBe('ghost');
    expect(death?.tick ?? 0).toBeGreaterThanOrEqual(GHOST_PHASE_IN_TICKS);
    expect(run.ghostPosition(chaser, GHOST_PHASE_IN_TICKS - 1)).toEqual(spawn);
    for (let t = GHOST_PHASE_IN_TICKS; t <= (death?.tick ?? 0); t++) {
      const step = distanceSq(run.ghostPosition(chaser, t - 1), run.ghostPosition(chaser, t));
      expect(step).toBeLessThanOrEqual(chaserSpeed(5) ** 2);
    }
  });

  it('cannot catch a player who keeps running', () => {
    const run = withGhosts(5);
    // Away from the shuttle line, then round a big square; the spark (at the middle) is never reached.
    let death = null;
    const moves = [
      ...Array<Vec>(40).fill({ x: 0, y: -SPEED_CAP }),
      ...Array<Vec>(60).fill(RIGHT),
      ...Array<Vec>(110).fill({ x: 0, y: SPEED_CAP }),
      ...Array<Vec>(110).fill(LEFT),
      ...Array<Vec>(110).fill({ x: 0, y: -SPEED_CAP }),
    ];
    for (const move of moves) death ??= step(run, move)?.death ?? null;
    expect(death === null || death.cause === 'missed-spark').toBe(true);
  });

  it('replays the same with the same inputs, and the switch turns it off', () => {
    const a = withGhosts(6);
    const b = withGhosts(6);
    expect(a.checksum()).toBe(b.checksum());
    expect(withGhosts(6, { ...SHUTTLE, noChaser: true }).chaser).toBeNull();
  });
});
