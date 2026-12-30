import { describe, expect, it } from 'vitest';
import { ROUND_TICKS, SPEED_CAP } from '../../src/logic/config';
import { endlessCoins, endlessHazards, endlessRound, FRESH_ENDLESS, parseEndless, recordEndless, toggleModifier, TUNES } from '../../src/logic/endless';
import { bossFor } from '../../src/logic/boss';
import { fieldFor } from '../../src/logic/fields';
import { hazardsFor } from '../../src/logic/hazards';
import { createRun, simulate, step, type Run, type RunOptions } from '../../src/logic/sim';
import type { Vec } from '../../src/logic/vec';

const STILL: Vec = { x: 0, y: 0 };
const play = (run: Run, moves: number, move: Vec = STILL): void => {
  for (let i = 0; i < moves && !run.over; i++) step(run, move);
};
/** Sparks one row apart, close to the start, so each loop is a short walk. */
const NEAR: RunOptions = { sparkFor: (loop) => ({ x: loop % 2 === 1 ? 1_400 : 0, y: 0 }) };
const toSpark = (run: Run): void => {
  for (let i = 0; i < 200 && !run.over; i++) {
    const loop = run.loop;
    const target = loop % 2 === 1 ? 1_400 : 0;
    const dx = Math.max(-SPEED_CAP, Math.min(SPEED_CAP, target - run.dot.x));
    step(run, { x: dx, y: 0 });
    if (run.loop !== loop) return;
  }
};

describe('endless difficulty', () => {
  it('sets the loop length: 600 easy, 480 normal, 420 hard', () => {
    for (const [difficulty, ticks] of [['easy', 600], ['normal', ROUND_TICKS], ['hard', 420]] as const) {
      const run = createRun(5, { ...NEAR, difficulty, noChaser: true });
      expect(run.loopTicks).toBe(ticks);
      play(run, ticks + 5);
      expect(run.death).toMatchObject({ cause: 'missed-spark', tick: ticks - 1 });
    }
    expect(createRun(5).loopTicks).toBe(ROUND_TICKS);
  });

  it('replays echoes at 3/4 speed on easy and 5/4 on hard', () => {
    for (const [difficulty, age] of [['easy', 75], ['normal', 100], ['hard', 125]] as const) {
      const run = createRun(5, { ...NEAR, difficulty, noChaser: true });
      toSpark(run);
      expect(run.ghostAge(0, 100)).toBe(age);
    }
  });

  it('sends the hunter from 3 echoes on hard, 8 on easy', () => {
    const hard = createRun(5, { ...NEAR, difficulty: 'hard' });
    for (let i = 0; i < 2; i++) toSpark(hard);
    expect(hard.chaser).toBeNull();
    toSpark(hard);
    expect(hard.ghostCount).toBe(3);
    expect(hard.chaser).not.toBeNull();
    const easy = createRun(5, { ...NEAR, difficulty: 'easy' });
    for (let i = 0; i < 7; i++) toSpark(easy);
    expect(easy.ghostCount).toBe(7);
    expect(easy.chaser).toBeNull();
  });

  it('replays to the same checksum, which differs by difficulty', () => {
    const run = createRun(9, { ...NEAR, difficulty: 'hard' });
    for (let i = 0; i < 3; i++) toSpark(run);
    play(run, 30, { x: 0, y: SPEED_CAP });
    expect(simulate(9, run.inputLog, { ...NEAR, difficulty: 'hard' })).toMatchObject({ valid: true, checksum: run.checksum() });
    const normal = simulate(9, run.inputLog, { ...NEAR, difficulty: 'normal' });
    expect(normal.valid && normal.checksum).not.toBe(run.checksum());
  });
});

describe('endless records', () => {
  it('pays by catches and difficulty', () => {
    expect(endlessCoins(10, 'normal')).toBe(20);
    expect(endlessCoins(10, 'easy')).toBe(10);
    expect(endlessCoins(10, 'hard')).toBe(30);
    expect(endlessCoins(-3, 'hard')).toBe(0);
  });

  it('keeps the best per difficulty and the last difficulty', () => {
    let state = recordEndless(FRESH_ENDLESS, 'hard', 7);
    state = recordEndless(state, 'hard', 4);
    state = recordEndless(state, 'easy', 12);
    expect(state).toEqual({ difficulty: 'easy', best: { easy: 12, normal: 0, hard: 7 }, modifiers: [] });
  });

  it('repairs a broken save', () => {
    expect(parseEndless(undefined)).toEqual(FRESH_ENDLESS);
    expect(parseEndless({ difficulty: 'insane', best: { easy: 3.7, normal: -1, hard: 'x' } })).toEqual({ difficulty: 'normal', best: { easy: 3, normal: 0, hard: 0 }, modifiers: [] });
    expect(parseEndless({ modifiers: ['rush', 'x', 'mirror', 'rush'] }).modifiers).toEqual(['mirror', 'rush']);
    expect(parseEndless({ modifiers: 'rush' }).modifiers).toEqual([]);
  });

  it('switches modifiers, keeps them across records and pays 25 % more coins for each', () => {
    let modifiers = toggleModifier([], 'rush');
    modifiers = toggleModifier(modifiers, 'mirror');
    expect(modifiers).toEqual(['mirror', 'rush']);
    expect(toggleModifier(modifiers, 'rush')).toEqual(['mirror']);
    expect(recordEndless({ ...FRESH_ENDLESS, modifiers }, 'easy', 3).modifiers).toEqual(['mirror', 'rush']);
    expect(endlessCoins(10, 'normal')).toBe(20);
    expect(endlessCoins(10, 'normal', ['dark'])).toBe(25);
    expect(endlessCoins(10, 'normal', ['mirror', 'dark', 'rush'])).toBe(35);
    expect(endlessCoins(10, 'easy', ['mirror', 'dark', 'rush'])).toBe(25);
  });

  it('mirrors the controls and rushes the echoes, and replays both the same', () => {
    const options = { sparkFor: () => ({ x: 12_000, y: 0 }) } as const;
    const plain = createRun(2, options);
    const mirror = createRun(2, { ...options, mirror: true });
    for (const run of [plain, mirror]) for (let i = 0; i < 10; i++) step(run, { x: 140, y: 30 });
    expect(mirror.dot).toEqual({ x: -plain.dot.x, y: plain.dot.y });
    expect(simulate(2, mirror.inputLog, { ...options, mirror: true })).toMatchObject({ valid: true, checksum: mirror.checksum() });
    expect(mirror.checksum()).not.toBe(plain.checksum());
    const rush = createRun(2, { ...options, rush: true });
    const boss = createRun(2, { ...options, boss: 'rush' });
    expect(rush.ghostAge(0, 100)).toBe(boss.ghostAge(0, 100));
    expect(rush.ghostAge(0, 100)).toBeGreaterThan(plain.ghostAge(0, 100));
    const hardRush = createRun(2, { ...options, rush: true, difficulty: 'hard' });
    expect(hardRush.ghostAge(0, 100)).toBe(Math.floor((100 * 15) / 8));
  });

  it('borrows rounds 21 to 29, one of each field and no boss, and keeps hazards by difficulty', () => {
    const rounds = Array.from({ length: 9 }, (_, i) => endlessRound(i));
    expect(rounds).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29]);
    expect(endlessRound(-1)).toBe(29);
    expect(new Set(rounds.map(fieldFor)).size).toBe(9);
    expect(rounds.every((r) => bossFor(r) === null)).toBe(true);
    const all = hazardsFor(26, fieldFor(26));
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const kinds = new Set(endlessHazards(difficulty, all, fieldFor(26)).map((h) => h.kind));
      expect([...kinds].sort()).toEqual([...TUNES[difficulty].hazards].sort());
    }
    // A winding field keeps its portals on every difficulty.
    const serpentine = endlessHazards('easy', hazardsFor(27, 'serpentine'), 'serpentine');
    expect(serpentine.filter((h) => h.kind === 'portal')).toHaveLength(6);
  });
});
