import { describe, expect, it } from 'vitest';
import { SPEED_CAP } from '../../src/logic/config';
import { capInput } from '../../src/logic/vec';

describe('capInput', () => {
  it('leaves vectors within the cap unchanged', () => {
    for (const v of [{ x: 0, y: 0 }, { x: 140, y: 0 }, { x: -84, y: 112 }, { x: 98, y: -98 }]) {
      expect(capInput(v)).toEqual(v);
    }
  });

  it('shrinks longer vectors toward zero', () => {
    expect(capInput({ x: 200, y: 0 })).toEqual({ x: 140, y: 0 });
    expect(capInput({ x: -200, y: 0 })).toEqual({ x: -140, y: 0 });
    expect(capInput({ x: 140, y: 140 })).toEqual({ x: 98, y: 98 });
  });

  it('always returns integers within the cap', () => {
    for (let x = -300; x <= 300; x += 7) {
      for (let y = -300; y <= 300; y += 11) {
        const c = capInput({ x, y });
        expect(Number.isInteger(c.x) && Number.isInteger(c.y)).toBe(true);
        expect(c.x * c.x + c.y * c.y).toBeLessThanOrEqual(SPEED_CAP * SPEED_CAP);
      }
    }
  });
});
