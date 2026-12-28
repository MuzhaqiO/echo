// Pure game rule example: an immutable score. No Phaser import, so Vitest can test it.
export interface Score {
  readonly points: number;
  readonly best: number;
}

export function newScore(best = 0): Score {
  return { points: 0, best };
}

export function addPoints(score: Score, amount: number): Score {
  if (!Number.isInteger(amount) || amount < 0) throw new Error(`invalid amount ${amount}`);
  const points = score.points + amount;
  return { points, best: Math.max(score.best, points) };
}
