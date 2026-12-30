import { describe, expect, it } from 'vitest';
import { arpNote, bassNote, hatOn, layersFor, midiToHz, moodFor, padNotes, stepSeconds } from '../../src/logic/music';

describe('music', () => {
  it('adds layers and tempo as echoes pile up', () => {
    expect(layersFor(0)).toEqual({ pad: true, arp: false, bass: false, hats: false, bpm: 92 });
    expect(layersFor(2)).toMatchObject({ arp: true, bass: false, bpm: 92 });
    expect(layersFor(5)).toMatchObject({ arp: true, bass: true, hats: false, bpm: 100 });
    expect(layersFor(10)).toMatchObject({ hats: true, bpm: 108 });
  });

  it('plays A minor, F, C, G and repeats', () => {
    expect(padNotes(0)).toEqual([57, 60, 64]);
    expect(padNotes(1)).toEqual([53, 57, 60]);
    expect(padNotes(4)).toEqual(padNotes(0));
  });

  it('arpeggiates the chord above the pad, with the bass two octaves down', () => {
    expect([0, 1, 2, 3].map((step) => arpNote(0, step))).toEqual([69, 72, 76, 81]);
    expect(bassNote(0, 0)).toBe(33);
    expect(bassNote(0, 1)).toBeNull();
    expect([0, 1, 2, 3].map(hatOn)).toEqual([false, true, false, true]);
  });

  it('converts notes and tempo', () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(57)).toBeCloseTo(220);
    expect(stepSeconds(120)).toBe(0.25);
  });
});

describe('chapter moods', () => {
  it('gives each chapter its own key and pace, cycling, and leaves chapter 1 as it was', () => {
    expect(moodFor(1)).toEqual({ transpose: 0, tempoPercent: 100 });
    const six = [1, 2, 3, 4, 5, 6].map(moodFor);
    expect(new Set(six.map((m) => m.transpose)).size).toBe(6);
    expect(moodFor(7)).toEqual(moodFor(1));
    expect(moodFor(0)).toEqual(moodFor(6));
    for (const mood of six) {
      expect(Math.abs(mood.transpose)).toBeLessThanOrEqual(5);
      expect(mood.tempoPercent).toBeGreaterThanOrEqual(95);
      expect(mood.tempoPercent).toBeLessThanOrEqual(115);
    }
  });
});
