// The background music as numbers: which layers play for how many echoes, and the notes of each
// eighth-note step. Playing it is src/objects/Music.ts.
import { MUSIC_ARP_FROM, MUSIC_BASS_FROM, MUSIC_BPM, MUSIC_HATS_FROM } from './config';

export interface Layers {
  readonly pad: boolean;
  readonly arp: boolean;
  readonly bass: boolean;
  readonly hats: boolean;
  /** Beats per minute; a step is an eighth note. */
  readonly bpm: number;
}

/** Steps in a bar (eighth notes in 4/4), and bars before the chords repeat. */
export const STEPS_PER_BAR = 8;
export const BARS = 4;

/** A minor, F, C, G: MIDI notes of each bar's chord (root position, around A3). */
const CHORDS: readonly (readonly number[])[] = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 52, 55],
  [55, 59, 62],
];
/** Chord tone (0 to 2, +3 an octave up) for each step of the arpeggio. */
const ARP_PATTERN: readonly number[] = [0, 1, 2, 3, 2, 1, 2, 1];
/** Steps of a bar the bass plays on. */
const BASS_STEPS: readonly number[] = [0, 3, 4, 6];

/** The layers for `echoes` on the field: calm with none, fuller and faster as they pile up. */
export function layersFor(echoes: number): Layers {
  const [calm, busy, wild] = MUSIC_BPM;
  return {
    pad: true,
    arp: echoes >= MUSIC_ARP_FROM,
    bass: echoes >= MUSIC_BASS_FROM,
    hats: echoes >= MUSIC_HATS_FROM,
    bpm: echoes >= MUSIC_HATS_FROM ? wild : echoes >= MUSIC_BASS_FROM ? busy : calm,
  };
}

/** Seconds per step at `bpm`. */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 2;
}

function chord(bar: number): readonly number[] {
  // The index is always inside the table.
  return CHORDS[((bar % BARS) + BARS) % BARS]!;
}

/** The pad's notes for a bar. */
export function padNotes(bar: number): readonly number[] {
  return chord(bar);
}

/** The arpeggio's note at a step of a bar, an octave above the pad. */
export function arpNote(bar: number, step: number): number {
  const notes = chord(bar);
  const tone = ARP_PATTERN[step % STEPS_PER_BAR] ?? 0;
  return (notes[tone % 3] ?? 57) + 12 + (tone >= 3 ? 12 : 0);
}

/** The bass note at a step, or null on a rest: the chord's root two octaves down. */
export function bassNote(bar: number, step: number): number | null {
  if (!BASS_STEPS.includes(step % STEPS_PER_BAR)) return null;
  return (chord(bar)[0] ?? 57) - 24;
}

/** Hats tick on the off-beats. */
export function hatOn(step: number): boolean {
  return step % 2 === 1;
}

/** How a chapter changes the music: semitones up or down, and the tempo in percent. */
export interface Mood {
  readonly transpose: number;
  readonly tempoPercent: number;
}

/** One mood a chapter, in turn: a new key and a slightly different pace each time. */
const MOODS: readonly Mood[] = [
  { transpose: 0, tempoPercent: 100 },
  { transpose: 2, tempoPercent: 104 },
  { transpose: -3, tempoPercent: 96 },
  { transpose: 5, tempoPercent: 108 },
  { transpose: -2, tempoPercent: 100 },
  { transpose: 3, tempoPercent: 112 },
];

/** The mood of a chapter (from 1); it cycles after the last. */
export function moodFor(chapter: number): Mood {
  const index = (((Math.trunc(chapter) - 1) % MOODS.length) + MOODS.length) % MOODS.length;
  return MOODS[index] ?? { transpose: 0, tempoPercent: 100 };
}

export function midiToHz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}
