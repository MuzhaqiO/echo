import { describe, expect, it } from 'vitest';
import { SPEED_CAP } from '../../src/logic/config';
import { followBase, stickVector } from '../../src/logic/stick';

describe('stickVector', () => {
  it('is still inside the dead zone', () => {
    expect(stickVector({ x: 5, y: -4 }, 64)).toEqual({ x: 0, y: 0 });
    expect(stickVector({ x: 0, y: 0 }, 64)).toEqual({ x: 0, y: 0 });
  });
  it('goes full speed at the rim and beyond, in the pushed direction', () => {
    expect(stickVector({ x: 64, y: 0 }, 64)).toEqual({ x: SPEED_CAP, y: 0 });
    expect(stickVector({ x: 0, y: -300 }, 64)).toEqual({ x: 0, y: -SPEED_CAP });
    const diagonal = stickVector({ x: 100, y: 100 }, 64);
    expect(diagonal.x).toBe(diagonal.y);
    expect(diagonal.x * diagonal.x * 2).toBeLessThanOrEqual(SPEED_CAP * SPEED_CAP);
  });
  it('grows with the push between the dead zone and the rim', () => {
    const half = stickVector({ x: 0, y: 37 }, 64);
    expect(half.x).toBe(0);
    expect(half.y).toBeGreaterThan(SPEED_CAP * 0.35);
    expect(half.y).toBeLessThan(SPEED_CAP * 0.65);
  });
});

describe('followBase', () => {
  it('stays while the finger is inside the rim', () => {
    expect(followBase({ x: 100, y: 100 }, { x: 140, y: 100 }, 64)).toEqual({ x: 100, y: 100 });
  });
  it('is pulled so the finger sits on the rim', () => {
    expect(followBase({ x: 100, y: 100 }, { x: 300, y: 100 }, 64)).toEqual({ x: 236, y: 100 });
  });
});
