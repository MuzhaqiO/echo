// Rounds are levels: round N starts from 0 and is cleared by surviving a loop with N ghosts.

/** Ghosts to survive with in a round (from 1). */
export function goalFor(round: number): number {
  if (!Number.isInteger(round) || round < 1) throw new RangeError(`no round ${round}`);
  return round;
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
