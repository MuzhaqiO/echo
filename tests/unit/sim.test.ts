import { describe, expect, it } from 'vitest';
import { createRun, simulate, step, type Run, type RunOptions } from '../../src/logic/sim';
import type { Vec } from '../../src/logic/vec';

const ORIGIN: Vec = { x: 0, y: 0 };
const STILL: Vec = { x: 0, y: 0 };

/** Spark of round N is positions[N - 1]; later rounds reuse the last one. */
function sparks(...positions: Vec[]): RunOptions {
  return { sparkFor: (round) => positions[Math.min(round, positions.length) - 1] ?? ORIGIN };
}

/** `count` copies of `move`. */
function repeat(move: Vec, count: number): Vec[] {
  return Array.from({ length: count }, () => move);
}

/** A full round: the given moves, then standing still. */
function round(...moves: Vec[]): Vec[] {
  return [...moves, ...repeat(STILL, 480 - moves.length)];
}

function play(run: Run, log: readonly Vec[]): void {
  for (const input of log) step(run, input);
}

describe('rounds and ghosts', () => {
  it('turns a completed round into a ghost that replays it tick for tick', () => {
    const run = createRun(1, sparks(ORIGIN, { x: 4_400, y: 4_400 }));
    const recorded: Vec[] = [];
    for (const input of round(...repeat({ x: 110, y: 0 }, 40))) {
      step(run, input);
      recorded.push(run.dot);
    }
    expect([run.round, run.tick, run.ghostCount, run.roundsSurvived]).toEqual([2, 0, 1, 1]);
    expect(run.dot).toEqual({ x: 4_400, y: 0 });

    const second = round(...repeat({ x: 0, y: 110 }, 40));
    for (const [t, input] of second.entries()) {
      if ([0, 19, 20, 479].includes(t)) {
        expect(run.tick).toBe(t);
        expect(run.ghostPosition(0, t)).toEqual(recorded[t]);
      }
      step(run, input);
    }
    expect([run.alive, run.round, run.ghostCount]).toEqual([true, 3, 2]);
  });

  it('adds the pickup tick to the tiebreak only when the round completes', () => {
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
  /** Round 2 with a ghost standing at the origin. */
  function withGhostAtOrigin(): Run {
    const run = createRun(1, sparks(ORIGIN));
    play(run, round());
    return run;
  }

  it('ignores an overlap at tick 19 and kills at tick 20', () => {
    const run = withGhostAtOrigin();
    play(run, repeat(STILL, 20)); // ticks 0 to 19
    expect([run.alive, run.tick]).toEqual([true, 20]);
    const result = step(run, STILL);
    expect(result?.death).toEqual({ cause: 'ghost', round: 2, tick: 20 });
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
    // The round 2 spark is in reach only from tick 20, the tick the ghost turns solid.
    const run = createRun(1, sparks(ORIGIN, { x: 850, y: 0 }));
    play(run, round());
    play(run, [...repeat(STILL, 20), { x: 110, y: 0 }]);
    expect(run.death?.cause).toBe('ghost');
    expect(run.sparkCollected).toBe(false);
  });

  it('kills with missed-spark at the end of tick 479', () => {
    const run = createRun(1, sparks({ x: 8_000, y: 0 }));
    play(run, repeat(STILL, 479));
    expect(run.alive).toBe(true);
    step(run, STILL);
    expect(run.death).toEqual({ cause: 'missed-spark', round: 1, tick: 479 });
    expect([run.roundsSurvived, run.ghostCount]).toEqual([0, 0]);
  });

  it('picks up the spark at distance 740 but not 741', () => {
    for (const [x, collected] of [[740, true], [741, false]] as const) {
      const run = createRun(1, sparks({ x, y: 0 }));
      step(run, STILL);
      expect(run.sparkCollected).toBe(collected);
    }
  });
});

describe('simulate', () => {
  const options = sparks({ x: 4_400, y: 0 }, { x: 4_400, y: 4_400 }, { x: -4_400, y: 4_400 });
  const log = [
    ...round(...repeat({ x: 110, y: 0 }, 40)),
    ...round(...repeat({ x: 0, y: 110 }, 40)),
    ...round(...repeat({ x: -110, y: 0 }, 80)),
    ...repeat({ x: 33, y: -77 }, 100),
  ];

  it('is deterministic and matches the golden checksum', () => {
    const first = simulate(12345, log, options);
    expect(simulate(12345, log, options)).toEqual(first);
    expect(first).toMatchObject({ valid: true, round: 4, tick: 100, roundsSurvived: 3, death: null });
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
