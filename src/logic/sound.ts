// Sound numbers the game derives from the run. Playing them is src/objects/Sfx.ts.
import { SPARK_PITCH_HZ, SPARK_PITCH_MAX_SEMITONES } from './config';

/** Pitch of the star pickup in loop `loop` (from 1): one semitone higher per loop, capped. */
export function sparkPitch(loop: number): number {
  const semitones = Math.min(Math.max(0, loop - 1), SPARK_PITCH_MAX_SEMITONES);
  return SPARK_PITCH_HZ * 2 ** (semitones / 12);
}
