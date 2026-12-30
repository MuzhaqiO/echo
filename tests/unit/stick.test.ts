import { describe, expect, it } from 'vitest';
import { SPEED_CAP } from '../../src/logic/config';
import { followBase, onStickSide, stickBase, stickVector, touchMode } from '../../src/logic/stick';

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

describe('stick side', () => {
  it('sits in the bottom corner of its side', () => {
    expect(stickBase(800, 400, 62, false)).toEqual({ x: 88, y: 312 });
    expect(stickBase(800, 400, 62, true)).toEqual({ x: 712, y: 312 });
    // A tiny screen keeps it whole.
    expect(stickBase(100, 100, 62, true)).toEqual({ x: 88, y: 88 });
  });
  it('is steered from its half of the screen only', () => {
    expect(onStickSide(10, 800, false)).toBe(true);
    expect(onStickSide(399, 800, false)).toBe(true);
    expect(onStickSide(400, 800, false)).toBe(false);
    expect(onStickSide(400, 800, true)).toBe(true);
    expect(onStickSide(10, 800, true)).toBe(false);
  });
});

describe('touchMode', () => {
  const ghost = { x: 600, y: 200 };
  it('drags the ghost from on or near it, on either half', () => {
    expect(touchMode({ x: 610, y: 210 }, 800, false, ghost, 20)).toBe('drag');
    expect(touchMode({ x: 600 + 55, y: 200 }, 800, false, ghost, 20)).toBe('drag');
    expect(touchMode({ x: 100, y: 200 }, 800, true, { x: 110, y: 190 }, 20)).toBe('drag');
    // A big ghost can be grabbed from further away.
    expect(touchMode({ x: 600 + 80, y: 200 }, 800, false, ghost, 60)).toBe('drag');
  });
  it('starts the stick elsewhere on its half, nothing on the other', () => {
    expect(touchMode({ x: 100, y: 300 }, 800, false, ghost, 20)).toBe('stick');
    expect(touchMode({ x: 700, y: 350 }, 800, false, ghost, 20)).toBeNull();
    expect(touchMode({ x: 700, y: 350 }, 800, true, ghost, 20)).toBe('stick');
    expect(touchMode({ x: 100, y: 300 }, 800, false, null, 20)).toBe('stick');
  });
});
