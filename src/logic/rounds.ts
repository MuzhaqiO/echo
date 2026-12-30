// Rounds are levels: round N starts from 0 and is cleared by surviving a loop with its goal of ghosts.
import { GOAL_EASY_ROUNDS, GOAL_MAX, GOAL_MAX_ROUND, GOAL_RADII } from './config';

/**
 * Ghosts to survive with in a round (from 1): 1 to 5 in rounds 1 to 5, then rising slowly to
 * GOAL_MAX at round GOAL_MAX_ROUND (6 in round 9, 10 in round 17, 15 in round 28), and no higher.
 */
export function goalFor(round: number): number {
  if (!Number.isInteger(round) || round < 1) throw new RangeError(`no round ${round}`);
  if (round <= GOAL_EASY_ROUNDS) return round;
  if (round >= GOAL_MAX_ROUND) return GOAL_MAX;
  return GOAL_EASY_ROUNDS + Math.floor(((round - GOAL_EASY_ROUNDS) * (GOAL_MAX - GOAL_EASY_ROUNDS)) / (GOAL_MAX_ROUND - GOAL_EASY_ROUNDS));
}

/** The dot's and the ghosts' radius in a round: very big with few echoes, smaller as the goal grows. */
export function radiusFor(round: number): number {
  const goal = goalFor(round);
  return GOAL_RADII[Math.min(goal, GOAL_RADII.length) - 1] ?? GOAL_RADII[GOAL_RADII.length - 1] ?? 370;
}

/** Seed of one round's sparks: 32-bit FNV-1a over the run seed and the round, byte by byte. */
export function roundSeed(seed: number, round: number): number {
  let hash = 0x811c9dc5;
  for (const value of [seed, round]) {
    for (let shift = 0; shift < 32; shift += 8) {
      hash = Math.imul(hash ^ ((value >>> shift) & 0xff), 0x01000193) >>> 0;
    }
  }
  return hash;
}

export type RoundOutcome = 'cleared' | 'died';

/** Round to play after one ends: the next after a clear, the same one after a death. */
export function nextRound(round: number, outcome: RoundOutcome): number {
  return outcome === 'cleared' ? round + 1 : round;
}

/** Index of a round's theme among `count`, cycling from 0 for round 1. */
export function themeIndex(round: number, count: number): number {
  return (((round - 1) % count) + count) % count;
}
