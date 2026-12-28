import { describe, expect, it } from 'vitest';
import { sparkPitch } from '../../src/logic/sound';

describe('sparkPitch', () => {
  it('starts at 660 Hz and rises a semitone per loop, up to an octave', () => {
    expect(sparkPitch(1)).toBe(660);
    expect(sparkPitch(2)).toBeCloseTo(660 * 2 ** (1 / 12), 6);
    expect(sparkPitch(13)).toBeCloseTo(1_320, 6);
    expect(sparkPitch(40)).toBeCloseTo(1_320, 6);
    expect(sparkPitch(0)).toBe(660);
  });
});
