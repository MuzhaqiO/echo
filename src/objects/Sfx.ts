// Sound effects made with WebAudio, no audio files. Every call is a no-op without audio.
import { SFX_VOLUME } from '../logic/config';
import { sparkPitch } from '../logic/sound';

type Wave = OscillatorType;

export class Sfx {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  /** No sound at all while true (the Menu's sound toggle). */
  muted = false;
  private noise: AudioBuffer | null = null;
  private readonly unlock = (): void => this.start();

  constructor() {
    // Browsers only let audio start from a user gesture: the first tap, click or key does it.
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
      window.addEventListener(type, this.unlock, { capture: true });
    }
  }

  /** The audio context once a gesture has started it (null before, or without WebAudio). */
  get audio(): AudioContext | null {
    return this.context;
  }

  /** White noise for the music's hats, made with the context. */
  get noiseBuffer(): AudioBuffer | null {
    return this.noise;
  }

  /** Star caught in loop `loop` (from 1): a two-note chime that climbs with each catch. */
  star(loop: number): void {
    const f = sparkPitch(loop);
    this.tone(f, 'sine', 0, 0.09, 0.9);
    this.tone(f * 1.5, 'sine', 0.06, 0.16, 0.7);
    this.tone(f * 3, 'triangle', 0.06, 0.12, 0.12);
  }

  /** The catch that clears the round: a quick rising arpeggio. */
  clear(loop: number): void {
    const f = sparkPitch(loop);
    for (const [i, ratio] of [1, 5 / 4, 3 / 2, 2].entries()) {
      this.tone(f * ratio, 'triangle', i * 0.075, i === 3 ? 0.35 : 0.1, 0.8);
      this.tone(f * ratio * 2, 'sine', i * 0.075, 0.08, 0.2);
    }
  }

  /** Caught by an echo: a noisy whoosh over a low thud. */
  caught(): void {
    const ctx = this.context;
    const out = this.master;
    if (!ctx || !out || !this.noise || this.muted) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3_000, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.3);
    const gain = envelope(ctx, now, 0.3, 0.9);
    source.connect(filter).connect(gain).connect(out);
    source.start(now);
    source.stop(now + 0.32);
    this.sweep(160, 50, 'sine', 0, 0.25, 1);
  }

  /** Ran out of time: a falling tone. */
  missed(): void {
    this.sweep(440, 220, 'triangle', 0, 0.4, 0.8);
  }

  /** A rising shimmer when a shield revives the player. */
  shield(): void {
    this.sweep(330, 990, 'triangle', 0, 0.35, 0.7);
    this.tone(1_320, 'sine', 0.25, 0.25, 0.4);
  }

  /** A short high beep while time runs out. */
  warn(): void {
    this.tone(1_040, 'square', 0, 0.06, 0.25);
  }

  /** A field coin: two bright blips, the second higher. */
  coin(): void {
    this.tone(988, 'square', 0, 0.06, 0.22);
    this.tone(1_319, 'square', 0.06, 0.16, 0.22);
  }

  /** Through a portal: a quick wobbling swoop down and back up. */
  portal(): void {
    this.sweep(880, 330, 'sine', 0, 0.12, 0.5);
    this.sweep(330, 1_100, 'sine', 0.12, 0.18, 0.5);
  }

  /** Dash: a short rushing whoosh up. */
  dash(): void {
    this.sweep(220, 1_320, 'sawtooth', 0, 0.16, 0.3);
    this.tone(1_760, 'sine', 0.12, 0.1, 0.25);
  }

  /** Decoy: two soft bubbly blips, as a copy pops out. */
  decoy(): void {
    this.sweep(520, 780, 'sine', 0, 0.08, 0.45);
    this.sweep(390, 620, 'sine', 0.09, 0.1, 0.4);
  }

  /** Onto a speed pad: a low springy boing. */
  pad(): void {
    this.sweep(180, 420, 'triangle', 0, 0.14, 0.45);
  }

  /** The hunter starts to move: a low two-note warning. */
  hunter(): void {
    this.tone(196, 'square', 0, 0.14, 0.28);
    this.tone(147, 'square', 0.16, 0.26, 0.28);
  }

  /** A soft pluck for "Quick!" and "Close!" pops. */
  pop(): void {
    this.tone(1_320, 'sine', 0, 0.07, 0.35);
  }

  private start(): void {
    if (!this.context) {
      const Context = window.AudioContext as typeof AudioContext | undefined;
      if (!Context) return this.stopListening();
      try {
        this.context = new Context();
      } catch {
        return this.stopListening();
      }
      this.master = this.context.createGain();
      this.master.gain.value = SFX_VOLUME;
      this.master.connect(this.context.destination);
      this.noise = makeNoise(this.context);
    }
    if (this.context.state === 'suspended') void this.context.resume();
    if (this.context.state !== 'suspended') this.stopListening();
  }

  private stopListening(): void {
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
      window.removeEventListener(type, this.unlock, { capture: true });
    }
  }

  /** A note `delay` s from now that lasts `length` s. */
  private tone(hz: number, wave: Wave, delay: number, length: number, level: number): void {
    this.sweep(hz, hz, wave, delay, length, level);
  }

  private sweep(fromHz: number, toHz: number, wave: Wave, delay: number, length: number, level: number): void {
    const ctx = this.context;
    const out = this.master;
    if (!ctx || !out || this.muted) return;
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(fromHz, at);
    if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(toHz, at + length);
    osc.connect(envelope(ctx, at, length, level)).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** Stops waiting for the unlock gesture and closes the audio. */
  destroy(): void {
    this.stopListening();
    void this.context?.close();
    this.context = null;
    this.master = null;
  }
}

/** A gain node that clicks in fast and fades out over `length` s. */
function envelope(ctx: AudioContext, at: number, length: number, level: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  return gain;
}

/** Half a second of white noise, made once. */
function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
