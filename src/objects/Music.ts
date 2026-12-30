// Background music made with WebAudio on the Sfx's context: a lookahead scheduler plays the
// steps of src/logic/music.ts. Silent until audio is unlocked, while off, paused or hidden.
import { MUSIC_DUCK, MUSIC_VOLUME } from '../logic/config';
import { arpNote, bassNote, hatOn, layersFor, midiToHz, moodFor, padNotes, stepSeconds, STEPS_PER_BAR, type Layers, type Mood } from '../logic/music';
import type { Sfx } from './Sfx';

/** How often the scheduler wakes, and how far ahead it schedules notes. */
const WAKE_MS = 25;
const AHEAD_S = 0.12;
const FADE_S = 0.25;

export class Music {
  private out: GainNode | null = null;
  private context: AudioContext | null = null;
  private timer: number | null = null;
  private layers: Layers = layersFor(0);
  /** The chapter's key and pace. */
  private mood: Mood = moodFor(1);
  /** The next step to schedule and when it starts, in context time. */
  private step = 0;
  private nextAt = 0;
  private enabled = true;
  /** Gain at full level: MUSIC_VOLUME scaled by the Settings volume. */
  private level = MUSIC_VOLUME;
  private playing = true;
  private hidden = document.hidden;
  /** Notes were being scheduled at the last apply(). */
  private sounding = false;
  private readonly onVisibility = (): void => {
    this.hidden = document.hidden;
    this.apply();
  };

  constructor(private readonly sfx: Sfx) {
    document.addEventListener('visibilitychange', this.onVisibility);
    this.timer = window.setInterval(() => this.wake(), WAKE_MS);
  }

  /** Notes are being made now: audio unlocked, music on, not paused, page shown. */
  get running(): boolean {
    return this.out !== null && this.audible();
  }

  get layerNames(): string {
    const { pad, arp, bass, hats } = this.layers;
    return (Object.entries({ pad, arp, bass, hats }) as [string, boolean][])
      .filter(([, on]) => on)
      .map(([name]) => name)
      .join(',');
  }

  /** The Settings toggle. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.apply();
  }

  /** The Settings volume, 0 to 100 %. */
  setVolume(percent: number): void {
    this.level = (MUSIC_VOLUME * Math.min(100, Math.max(0, percent))) / 100;
    this.apply();
  }

  /** False while the game is paused. */
  setPlaying(on: boolean): void {
    this.playing = on;
    this.apply();
  }

  /** Each chapter has its own key and pace (src/logic/music.ts moodFor). */
  setChapter(chapter: number): void {
    this.mood = moodFor(chapter);
  }

  /** The chapter's mood, for the test hooks. */
  get moodNow(): Mood {
    return this.mood;
  }

  /** Seconds a step lasts: the layers' tempo, times the chapter's pace. */
  private stepLength(): number {
    return stepSeconds((this.layers.bpm * this.mood.tempoPercent) / 100);
  }

  /** The number of echoes on the field picks the layers and the tempo. */
  setEchoes(echoes: number): void {
    this.layers = layersFor(echoes);
  }

  /** A short dip, under the death sound. */
  duck(): void {
    const ctx = this.context;
    const out = this.out;
    if (!ctx || !out || !this.audible()) return;
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(this.level * MUSIC_DUCK, now + 0.05);
    out.gain.linearRampToValueAtTime(this.level, now + 1.2);
  }

  destroy(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.out?.disconnect();
    this.out = null;
    this.context = null;
  }

  private audible(): boolean {
    return this.enabled && this.level > 0 && this.playing && !this.hidden;
  }

  /** Fades the output in or out to match the state; scheduling stops while silent. */
  private apply(): void {
    const ctx = this.context;
    const out = this.out;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    const was = this.sounding;
    this.sounding = this.audible();
    out.gain.linearRampToValueAtTime(this.sounding ? this.level : 0, now + FADE_S);
    // Start on a fresh bar after a silence (not when only the volume changed).
    if (this.sounding && !was) {
      this.step = 0;
      this.nextAt = now + 0.05;
    }
  }

  private wake(): void {
    const ctx = this.sfx.audio;
    if (!ctx || ctx.state !== 'running') return;
    if (ctx !== this.context) {
      this.context = ctx;
      this.out = ctx.createGain();
      this.out.gain.value = 0;
      this.out.connect(ctx.destination);
      this.apply();
    }
    if (!this.audible()) return;
    // Running late (a busy frame): skip ahead rather than play a burst of notes.
    if (this.nextAt < ctx.currentTime - 0.1) this.nextAt = ctx.currentTime + 0.02;
    while (this.nextAt < ctx.currentTime + AHEAD_S) {
      this.play(this.step, this.nextAt);
      this.nextAt += this.stepLength();
      this.step += 1;
    }
  }

  /** Schedules every layer's note of step `index` (counted from the start) at `at`. */
  private play(index: number, at: number): void {
    const bar = Math.floor(index / STEPS_PER_BAR);
    const step = index % STEPS_PER_BAR;
    const stepS = this.stepLength();
    const key = this.mood.transpose;
    if (this.layers.pad && step === 0) {
      for (const note of padNotes(bar)) this.note(midiToHz(note + key), 'triangle', at, stepS * STEPS_PER_BAR, 0.28, 0.3);
    }
    if (this.layers.arp) this.note(midiToHz(arpNote(bar, step) + key), 'sine', at, stepS * 0.9, 0.32, 0.005);
    const bass = this.layers.bass ? bassNote(bar, step) : null;
    if (bass !== null) this.note(midiToHz(bass + key), 'sawtooth', at, stepS * 0.8, 0.22, 0.005, 700);
    if (this.layers.hats && hatOn(step)) this.hat(at);
  }

  /** One note with a soft attack and release; an optional lowpass for the bass. */
  private note(hz: number, wave: OscillatorType, at: number, length: number, level: number, attack: number, lowpassHz = 0): void {
    const ctx = this.context;
    const out = this.out;
    if (!ctx || !out) return;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, at);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    let chain: AudioNode = osc;
    if (lowpassHz > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpassHz, at);
      chain = chain.connect(filter);
    }
    chain.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  private hat(at: number): void {
    const ctx = this.context;
    const out = this.out;
    const noise = this.sfx.noiseBuffer;
    if (!ctx || !out || !noise) return;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7_000, at);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
    source.connect(filter).connect(gain).connect(out);
    source.start(at);
    source.stop(at + 0.05);
  }
}
