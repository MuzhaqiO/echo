import { describe, expect, it } from 'vitest';
import { capInput, clampToArena } from '../../src/logic/vec';

describe('capInput', () => {
  it('leaves vectors within the cap unchanged', () => {
    for (const v of [{ x: 0, y: 0 }, { x: 110, y: 0 }, { x: -66, y: 88 }, { x: 77, y: -77 }]) {
      expect(capInput(v)).toEqual(v);
    }
  });

  it('shrinks longer vectors toward zero', () => {
    expect(capInput({ x: 200, y: 0 })).toEqual({ x: 110, y: 0 });
    expect(capInput({ x: -200, y: 0 })).toEqual({ x: -110, y: 0 });
    expect(capInput({ x: 110, y: 110 })).toEqual({ x: 77, y: 77 });
  });

  it('always returns integers within the cap', () => {
    for (let x = -300; x <= 300; x += 7) {
      for (let y = -300; y <= 300; y += 11) {
        const c = capInput({ x, y });
        expect(Number.isInteger(c.x) && Number.isInteger(c.y)).toBe(true);
        expect(c.x * c.x + c.y * c.y).toBeLessThanOrEqual(110 * 110);
      }
    }
  });
});

describe('clampToArena', () => {
  it('pulls the dot center back to radius 9680', () => {
    expect(clampToArena({ x: 20_000, y: 0 })).toEqual({ x: 9_680, y: 0 });
    const c = clampToArena({ x: -9_000, y: 9_000 });
    expect(Number.isInteger(c.x) && Number.isInteger(c.y)).toBe(true);
    expect(c.x * c.x + c.y * c.y).toBeLessThanOrEqual(9_680 ** 2);
  });

  it('leaves a point inside unchanged', () => {
    expect(clampToArena({ x: 1_234, y: -5_678 })).toEqual({ x: 1_234, y: -5_678 });
    expect(clampToArena({ x: 0, y: -9_680 })).toEqual({ x: 0, y: -9_680 });
  });
});
