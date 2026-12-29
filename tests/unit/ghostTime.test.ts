import { describe, expect, it } from 'vitest';
import { pingPongFrame } from '../../src/logic/ghostTime';

describe('pingPongFrame', () => {
  it('walks forward, then back, then forward again', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((age) => pingPongFrame(age, 4))).toEqual([0, 1, 2, 3, 2, 1, 0, 1, 2]);
  });

  it('never moves more than one frame a tick', () => {
    for (const length of [2, 3, 34, 480]) {
      for (let age = 1; age < 3 * length; age++) {
        expect(Math.abs(pingPongFrame(age, length) - pingPongFrame(age - 1, length))).toBe(1);
      }
    }
  });

  it('stands still on a one-frame path and before it appears', () => {
    expect([0, 1, 50].map((age) => pingPongFrame(age, 1))).toEqual([0, 0, 0]);
    expect(pingPongFrame(-3, 10)).toBe(0);
  });
});
