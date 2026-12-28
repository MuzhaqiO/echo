// Seeded mulberry32. The only source of randomness in the rules.

export interface Rng {
  /** Next unsigned 32-bit integer. */
  next(): number;
  /** Integer in [a, b], both ends included. a and b must be integers with a <= b. */
  int(a: number, b: number): number;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    next,
    int: (a, b) => a + Math.floor((next() / 0x1_0000_0000) * (b - a + 1)),
  };
}
