import { describe, expect, it } from 'vitest';
import { SPARK_EDGE_MARGIN } from '../../src/logic/config';
import { insideField } from '../../src/logic/fields';
import { clearance, REVIVE_CANDIDATES, safeSpot } from '../../src/logic/safeSpot';

/** A path that stands at (x, y) for `length` ticks. */
function standing(x: number, y: number, length: number): Int32Array {
  const path = new Int32Array(length * 2);
  for (let t = 0; t < length; t++) path.set([x, y], t * 2);
  return path;
}

/** A path from (x, 0) moving right by `speed` per tick. */
function moving(x: number, speed: number, length: number): Int32Array {
  const path = new Int32Array(length * 2);
  for (let t = 0; t < length; t++) path.set([x + speed * t, 0], t * 2);
  return path;
}

describe('safe spot', () => {
  it('has candidates on a grid, SPARK_EDGE_MARGIN inside the oval', () => {
    expect(REVIVE_CANDIDATES.length).toBeGreaterThan(300);
    for (const p of REVIVE_CANDIDATES) {
      expect(insideField('oval', p.x, p.y, SPARK_EDGE_MARGIN)).toBe(true);
      expect([p.x % 1_100 === 0, p.y % 1_100 === 0]).toEqual([true, true]);
    }
  });

  it('keeps the dot where it is without ghosts', () => {
    expect(safeSpot([], 0, 60, { x: 123, y: -45 })).toEqual({ x: 123, y: -45 });
  });

  it('picks the candidate with the most clearance, the same every time', () => {
    const paths = [standing(0, 0, 50), moving(-6_000, 110, 80), standing(5_000, 5_000, 30)];
    const spot = safeSpot(paths, 40, 60, { x: 0, y: 0 });
    expect(safeSpot(paths, 40, 60, { x: 0, y: 0 })).toEqual(spot);
    const best = clearance(paths, spot, 40, 60);
    // Brute force: no candidate is farther from the ghosts.
    for (const p of REVIVE_CANDIDATES) expect(clearance(paths, p, 40, 60)).toBeLessThanOrEqual(best);
    expect(best).toBeGreaterThan(5_000 ** 2);
  });

  it('replays short paths from the start when measuring clearance', () => {
    const path = moving(0, 1_000, 3); // x = 0, 1 000, 2 000, then 0 again
    expect(clearance([path], { x: 0, y: 0 }, 1, 1)).toBe(1_000 ** 2);
    expect(clearance([path], { x: 0, y: 0 }, 2, 2)).toBe(0); // tick 3 is frame 0
  });
});
