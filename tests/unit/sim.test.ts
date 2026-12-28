import { describe, expect, it } from 'vitest';
import { createRun, ghostsSolidAt, simulate, step, type Run, type RunOptions } from '../../src/logic/sim';
import type { Vec } from '../../src/logic/vec';

const ORIGIN: Vec = { x: 0, y: 0 };
const STILL: Vec = { x: 0, y: 0 };

/** Spark of loop N is positions[N - 1]; later loops reuse the last one. */
function sparks(...positions: Vec[]): RunOptions {
  return { sparkFor: (loop) => positions[Math.min(loop, positions.length) - 1] ?? ORIGIN };
}

/** `count` copies of `move`. */
function repeat(move: Vec, count: number): Vec[] {
  return Array.from({ length: count }, () => move);
}

/** A full loop: the given moves, then standing still. */
function loop(...moves: Vec[]): Vec[] {
  return [...moves, ...repeat(STILL, 480 - moves.length)];
}

function play(run: Run, log: readonly Vec[]): void {
  for (const input of log) step(run, input);
}

describe('loops and ghosts', () => {
  it('turns a completed loop into a ghost that replays it tick for tick', () => {
    const run = createRun(1, sparks(ORIGIN, { x: 4_400, y: 4_400 }));
    const recorded: Vec[] = [];
    for (const input of loop(...repeat({ x: 110, y: 0 }, 40))) {
      step(run, input);
      recorded.push(run.dot);
    }
    expect([run.loop, run.tick, run.ghostCount, run.loopsSurvived]).toEqual([2, 0, 1, 1]);
    expect(run.dot).toEqual({ x: 4_400, y: 0 });

    const second = loop(...repeat({ x: 0, y: 110 }, 40));
    for (const [t, input] of second.entries()) {
      if ([0, 19, 20, 479].includes(t)) {
        expect(run.tick).toBe(t);
        expect(run.ghostPosition(0, t)).toEqual(recorded[t]);
      }
      step(run, input);
    }
    expect([run.alive, run.loop, run.ghostCount]).toEqual([true, 3, 2]);
  });

  it('adds the pickup tick to the tiebreak only when the loop completes', () => {
    const run = createRun(1, sparks({ x: 1_000, y: 0 }));
    play(run, repeat({ x: 110, y: 0 }, 3)); // at tick 2 the dot is at 330, 670 from the spark
    expect([run.sparkCollected, run.sparkTicks]).toEqual([true, 0]);
    play(run, repeat(STILL, 477));
    expect([run.sparkCollected, run.sparkTicks]).toEqual([false, 2]);
  });

  it('records the capped input and clamps the dot to the arena', () => {
    const run = createRun(1, sparks(ORIGIN));
    step(run, { x: 500.7, y: Number.NaN });
    expect(run.inputLog).toEqual([{ x: 110, y: 0 }]);
    play(run, repeat({ x: 110, y: 0 }, 100));
    expect(run.dot).toEqual({ x: 9_680, y: 0 });
  });
});

describe('death and pickup', () => {
  /** Loop 2 with a ghost standing at the origin. */
  function withGhostAtOrigin(): Run {
    const run = createRun(1, sparks(ORIGIN));
    play(run, loop());
    return run;
  }

  it('ignores an overlap at tick 19 and kills at tick 20', () => {
    const run = withGhostAtOrigin();
    play(run, repeat(STILL, 20)); // ticks 0 to 19
    expect([run.alive, run.tick]).toEqual([true, 20]);
    const result = step(run, STILL);
    expect(result?.death).toEqual({ cause: 'ghost', loop: 2, tick: 20 });
    expect(run.alive).toBe(false);
    expect(step(run, STILL)).toBeNull();
    expect(run.inputLog).toHaveLength(480 + 21);
  });

  it('uses a strict 640 radius for ghosts', () => {
    const at = (x: number): boolean => {
      const run = withGhostAtOrigin();
      play(run, [...repeat({ x: 110, y: 0 }, 5), { x: x - 550, y: 0 }, ...repeat(STILL, 20)]);
      return run.alive;
    };
    expect(at(640)).toBe(true);
    expect(at(639)).toBe(false);
  });

  it('checks ghosts before the spark', () => {
    // The loop 2 spark is in reach only from tick 20, the tick the ghost turns solid.
    const run = createRun(1, sparks(ORIGIN, { x: 850, y: 0 }));
    play(run, loop());
    play(run, [...repeat(STILL, 20), { x: 110, y: 0 }]);
    expect(run.death?.cause).toBe('ghost');
    expect(run.sparkCollected).toBe(false);
  });

  it('kills with missed-spark at the end of tick 479', () => {
    const run = createRun(1, sparks({ x: 8_000, y: 0 }));
    play(run, repeat(STILL, 479));
    expect(run.alive).toBe(true);
    step(run, STILL);
    expect(run.death).toEqual({ cause: 'missed-spark', loop: 1, tick: 479 });
    expect([run.loopsSurvived, run.ghostCount]).toEqual([0, 0]);
  });

  it('picks up the spark at distance 740 but not 741', () => {
    for (const [x, collected] of [[740, true], [741, false]] as const) {
      const run = createRun(1, sparks({ x, y: 0 }));
      step(run, STILL);
      expect(run.sparkCollected).toBe(collected);
    }
  });
});

describe('goal', () => {
  /** Sparks on the start point, so loop 1 can stand still and collect. */
  const goal = (n: number): RunOptions => ({ ...sparks(ORIGIN), goal: n });
  /** From the origin, step aside before the ghost there turns solid; the spark is taken on tick 0. */
  const aside = loop(...repeat({ x: 0, y: 110 }, 10));
  /** From (0, 1100): dip to the origin spark, then step aside from both ghosts. */
  const dipAndAside = loop(...repeat({ x: 0, y: -110 }, 4), ...repeat({ x: 110, y: 0 }, 12));

  it('clears goal 1 at the end of loop 2, not loop 1', () => {
    const run = createRun(1, goal(1));
    play(run, loop());
    expect([run.cleared, run.over, run.loop, run.ghostCount]).toEqual([false, false, 2, 1]);
    const results = aside.map((input) => step(run, input));
    expect(results.at(-1)).toMatchObject({ loop: 2, tick: 479, loopEnded: true, cleared: true, death: null });
    expect(results.slice(0, -1).some((r) => r?.cleared)).toBe(false);
    expect([run.cleared, run.over, run.alive, run.loopsSurvived]).toEqual([true, true, true, 2]);
    expect(step(run, STILL)).toBeNull();
  });

  it('needs N ghosts for goal N', () => {
    const run = createRun(1, goal(2));
    play(run, [...loop(), ...aside]);
    expect([run.cleared, run.loop, run.ghostCount]).toEqual([false, 3, 2]);
    play(run, dipAndAside);
    expect([run.cleared, run.alive, run.loopsSurvived]).toEqual([true, true, 3]);
  });

  it('is not a clear when the goal loop ends in a death', () => {
    const run = createRun(1, goal(1));
    play(run, [...loop(), ...repeat(STILL, 21)]);
    expect([run.alive, run.cleared, run.over]).toEqual([false, false, true]);
  });

  it('replays a clear, and rejects inputs after it', () => {
    const log = [...loop(), ...aside];
    expect(simulate(1, log, goal(1))).toMatchObject({ valid: true, cleared: true, loopsSurvived: 2 });
    expect(simulate(1, [...log, STILL], goal(1))).toMatchObject({ valid: false, index: 960 });
  });
});

describe('simulate', () => {
  const options = sparks({ x: 4_400, y: 0 }, { x: 4_400, y: 4_400 }, { x: -4_400, y: 4_400 });
  const log = [
    ...loop(...repeat({ x: 110, y: 0 }, 40)),
    ...loop(...repeat({ x: 0, y: 110 }, 40)),
    ...loop(...repeat({ x: -110, y: 0 }, 80)),
    ...repeat({ x: 33, y: -77 }, 100),
  ];

  it('is deterministic and matches the golden checksum', () => {
    const first = simulate(12345, log, options);
    expect(simulate(12345, log, options)).toEqual(first);
    expect(first).toMatchObject({ valid: true, loop: 4, tick: 100, loopsSurvived: 3, cleared: false, death: null });
    expect(first.valid && first.checksum).toBe(3_724_400_692);
  });

  it('matches live stepping, and the state checksum sees one changed input', () => {
    const run = createRun(12345, options);
    play(run, log);
    const result = simulate(12345, run.inputLog, options);
    expect(result.valid && result.checksum).toBe(run.checksum());
    const changed = simulate(12345, [...log.slice(0, -1), STILL], options);
    expect(changed.valid && changed.checksum).not.toBe(run.checksum());
  });

  it('rejects a vector longer than the cap, or not an integer', () => {
    for (const bad of [{ x: 111, y: 0 }, { x: 110, y: 110 }, { x: 0.5, y: 0 }]) {
      expect(simulate(1, [STILL, bad], options)).toMatchObject({ valid: false, index: 1 });
    }
  });

  it('rejects inputs after death', () => {
    const dead = sparks({ x: 8_000, y: 0 });
    expect(simulate(1, repeat(STILL, 481), dead)).toMatchObject({ valid: false, index: 480 });
  });
});

describe('ghostsSolidAt', () => {
  it('is false for ticks 0 to 19 and true from 20', () => {
    expect([0, 19, 20, 479].map(ghostsSolidAt)).toEqual([false, false, true, true]);
  });
});
