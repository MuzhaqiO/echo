// Play: runs rounds (levels) of the simulation at a fixed tick rate and draws them between ticks.
import Phaser from 'phaser';
import {
  BANNER_SKIP_AFTER_MS,
  CAMPAIGN_SEED,
  DEATH_PAUSE_MS,
  HIT_STOP_MS,
  POP_COINS,
  ROUND_CLEAR_MS,
  ROUND_INTRO_MS,
  SPARK_RADIUS,
  VIBRATE_CATCH_MS,
  VIBRATE_DEATH_MS,
} from '../logic/config';
import { inWarning, isQuickCatch, timeLeft, warnBeep } from '../logic/feel';
import { addCoins, applyClear, nextUnplayedRound } from '../logic/progress';
import { goalFor, nextRound, roundSeed } from '../logic/rounds';
import { createRun, step, type Run, type StepResult } from '../logic/sim';
import { Ticker } from '../logic/ticker';
import type { MutableVec, Vec } from '../logic/vec';
import { Arena, type GhostView } from '../objects/Arena';
import { Backdrop, themeFor } from '../objects/Backdrop';
import { Controls } from '../objects/Controls';
import { Effects } from '../objects/Effects';
import { Hud } from '../objects/Hud';
import { Sfx } from '../objects/Sfx';
import { SPARK_STAR_RADIUS_PX } from '../objects/textures';
import { storage, type SaveStore } from '../storage';

/** intro: round banner; playing: ticks run; cleared and dead: result banner, then the next round. */
type Phase = 'intro' | 'playing' | 'cleared' | 'dead';

const QUICK_COLOR = '#ffe36b';
const CLOSE_COLOR = '#9ff0ff';

export class PlayScene extends Phaser.Scene {
  private round = 1;
  private store!: SaveStore; // set in create()
  private phase: Phase = 'intro';
  /** Real time left in the current banner, and spent in it, in ms. */
  private phaseLeftMs = 0;
  private phaseSpentMs = 0;
  /** A tap or Space/Enter asked to skip the banner. */
  private skipAsked = false;
  /** Death banner waiting for the hit-stop to end. */
  private deathBanner: readonly [string, string] | null = null;
  /** Coins from "Quick!" and "Close!" pops in this attempt, paid when it ends. */
  private bonusCoins = 0;
  private run!: Run; // set in create(), before the first update()
  private previousDot!: Vec; // set with `run`
  private ticker!: Ticker;
  private backdrop!: Backdrop;
  private arena!: Arena;
  private controls!: Controls;
  private hud!: Hud;
  private sfx!: Sfx;
  private effects!: Effects;
  // Reused by every draw(), so that drawing allocates nothing.
  private readonly view = {
    dot: { x: 0, y: 0 },
    spark: null as Vec | null,
    ghosts: [] as GhostView[],
    timeLeft: null as number | null,
    warning: false,
  };
  private readonly ghostFrom: MutableVec = { x: 0, y: 0 };

  constructor() {
    super('Play');
  }

  create(): void {
    this.store = storage();
    this.round = startRoundFromUrl() ?? nextUnplayedRound(this.store.save.progress);
    this.ticker = new Ticker();
    this.backdrop = new Backdrop(this);
    this.arena = new Arena(this);
    this.controls = new Controls(this);
    this.hud = new Hud(this);
    this.sfx = new Sfx();
    this.effects = new Effects(this);
    this.layout(this.scale.width, this.scale.height);
    this.startRound();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.askSkip, this);
    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.onKey, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.sfx.destroy();
    });

    this.draw();
    window.__GAME_READY__ = true;
  }

  override update(): void {
    // The raw delta: Phaser's smoothed one would make ticks drift from real time.
    const delta = this.game.loop.rawDelta;
    if (this.phase === 'playing') this.tick(delta);
    else this.wait(delta);
    this.draw();
  }

  private tick(delta: number): void {
    const ticks = this.ticker.advance(delta);
    for (const input of this.controls.take(ticks, this.arena.radiusPx)) {
      this.previousDot = this.run.dot;
      // A pickup moves the run on to the next spark: keep the one that may be caught.
      const spark = this.run.spark;
      const result = step(this.run, input);
      if (result) this.react(result, spark);
      this.publishState();
      if (this.phase !== 'playing') break;
    }
  }

  /** Sound, effects, rewards and phase changes for one simulated tick. */
  private react(result: StepResult, spark: Vec): void {
    const { settings } = this.store.save;
    if (result.nearMiss && !result.death) {
      this.bonusCoins += POP_COINS;
      this.sfx.pop();
      this.popAtPlayer(`Close! +${POP_COINS}`, CLOSE_COLOR);
    }
    if (result.pickedSpark) {
      this.effects.starBurst(this.arena.screenX(spark), this.arena.screenY(spark), this.burstScale());
      this.arena.popPlayer(this.time.now);
      this.effects.vibrate(VIBRATE_CATCH_MS, settings.vibration);
      if (isQuickCatch(result.tick)) {
        this.bonusCoins += POP_COINS;
        this.popAtPlayer(`Quick! +${POP_COINS}`, QUICK_COLOR);
      }
    }

    if (result.cleared) {
      this.sfx.clear(result.loop);
      const reward = applyClear(this.store.save.progress, {
        round: this.round,
        sparkTicks: this.run.sparkTicks,
        shieldsUsed: 0,
        bonusCoins: this.bonusCoins,
      });
      this.bonusCoins = 0;
      this.store.update((save) => ({ ...save, progress: reward.progress }));
      this.enter('cleared', ROUND_CLEAR_MS);
      this.backdrop.show(this.round + 1, ROUND_CLEAR_MS);
      const shield = reward.shieldAwarded ? '  +1 shield' : '';
      this.hud.banner(`Round ${this.round} cleared!`, `${coinText(reward.coins)}${shield}`);
      this.hud.showStars(reward.stars);
    } else if (result.death) {
      const caught = result.death.cause === 'ghost';
      if (caught) this.sfx.caught();
      else this.sfx.missed();
      this.effects.vibrate(VIBRATE_DEATH_MS, settings.vibration);
      const coins = this.bonusCoins;
      this.bonusCoins = 0;
      if (coins > 0) this.store.update((save) => ({ ...save, progress: addCoins(save.progress, coins) }));
      // Frozen for the hit-stop first; the shake and the banner follow.
      this.enter('dead', HIT_STOP_MS + DEATH_PAUSE_MS);
      this.deathBanner = [
        caught ? 'Caught by your echo' : 'Missed the spark',
        `Retry round ${this.round}${coins > 0 ? `  ${coinText(coins)}` : ''}`,
      ];
    } else if (result.pickedSpark) {
      this.sfx.star(result.loop);
    } else if (warnBeep(result.tick)) {
      this.sfx.warn();
    }
  }

  /** Counts down the banner, then moves on. No ticks run and finger motion is dropped. */
  private wait(delta: number): void {
    this.controls.discard();
    if (Number.isFinite(delta) && delta > 0) {
      this.phaseLeftMs -= delta;
      this.phaseSpentMs += delta;
    }
    if (this.deathBanner && this.phaseSpentMs >= HIT_STOP_MS) {
      this.effects.shake();
      this.hud.banner(...this.deathBanner);
      this.deathBanner = null;
    }
    const skippable = this.phase === 'cleared' || this.phase === 'dead';
    if (skippable && this.skipAsked && this.phaseSpentMs >= BANNER_SKIP_AFTER_MS) this.phaseLeftMs = 0;
    this.skipAsked = false;
    if (this.phaseLeftMs > 0) return;
    if (this.phase === 'intro') {
      this.ticker = new Ticker();
      this.hud.hideBanner();
      this.enter('playing', 0);
    } else {
      this.round = nextRound(this.round, this.phase === 'cleared' ? 'cleared' : 'died');
      this.startRound();
    }
    this.publishState();
  }

  /** A fresh run for the current round: dot at the start, no ghosts, intro banner. */
  private startRound(): void {
    const goal = goalFor(this.round);
    this.run = createRun(roundSeed(CAMPAIGN_SEED, this.round), { goal });
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
    this.bonusCoins = 0;
    this.deathBanner = null;
    // Already showing after a clear, which crossfades it in; at once on the first round.
    this.backdrop.show(this.round, 0);
    this.arena.setGhostTint(themeFor(this.round).ghostTint);
    this.enter('intro', ROUND_INTRO_MS);
    this.hud.banner(`Round ${this.round}`, `Catch a star with ${goal} ${goal === 1 ? 'echo' : 'echoes'} chasing you`);
    this.publishState();
  }

  private enter(phase: Phase, ms: number): void {
    this.phase = phase;
    this.phaseLeftMs = ms;
    this.phaseSpentMs = 0;
    this.skipAsked = false;
    // Frozen until ticks run again: draw the last tick as it is.
    this.previousDot = this.run.dot;
  }

  private askSkip(): void {
    this.skipAsked = true;
  }

  private onKey(event: KeyboardEvent): void {
    if (!event.repeat && (event.code === 'Space' || event.code === 'Enter')) this.askSkip();
  }

  private popAtPlayer(text: string, color: string): void {
    const { dot } = this.view;
    this.effects.pop(text, this.arena.screenX(dot), this.arena.screenY(dot) - this.arena.unitsToPx(900), color);
  }

  /** Burst stars start at 80 % of the spark's size (the star is SPARK_STAR_RADIUS_PX in its texture). */
  private burstScale(): number {
    return (0.8 * this.arena.unitsToPx(SPARK_RADIUS)) / SPARK_STAR_RADIUS_PX;
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.layout(size.width, size.height);
    this.draw();
  }

  private layout(width: number, height: number): void {
    const { arena } = this;
    arena.layout(width, height);
    this.backdrop.layout({ width, height, cx: arena.centerXPx, cy: arena.centerYPx, r: arena.radiusPx });
    this.hud.layout(width, height);
  }

  private draw(): void {
    const { run, view } = this;
    const alpha = this.phase === 'playing' ? this.ticker.alpha : 1;
    // The last simulated tick of this loop, and the one before it (no blending across loops).
    // A finished run stays at its last tick.
    const last = run.over ? run.tick : Math.max(0, run.tick - 1);
    const before = Math.max(0, last - 1);

    this.blend(this.previousDot, run.dot, alpha, view.dot);
    view.spark = run.cleared ? null : run.spark;
    view.timeLeft = run.cleared ? null : timeLeft(run.over ? run.tick + 1 : run.tick);
    view.warning = !run.cleared && inWarning(run.tick);
    while (view.ghosts.length < run.ghostCount) view.ghosts.push({ x: 0, y: 0, solid: false });
    for (let i = 0; i < view.ghosts.length; i++) {
      const ghost = view.ghosts[i]!; // i is below the length
      run.ghostPosition(i, last, ghost);
      ghost.solid = run.ghostSolid(i, last);
      // A ghost that just started its path again jumps there: no blending across the jump.
      if (run.ghostFrame(i, last) === 0) continue;
      run.ghostPosition(i, before, this.ghostFrom);
      this.blend(this.ghostFrom, ghost, alpha, ghost);
    }
    this.arena.draw(view, this.time.now);
    const goal = goalFor(this.round);
    this.hud.show(`Round ${this.round}`, `Echoes ${run.ghostCount} / ${goal}`);
    const { progress } = this.store.save;
    // Pop coins count at once, though they are saved when the attempt ends.
    this.hud.wallet(progress.coins + this.bonusCoins, progress.shields);
  }

  /** Writes the point `alpha` of the way from `from` to `to` into `out`, which may be `to`. */
  private blend(from: Vec, to: Vec, alpha: number, out: MutableVec): void {
    out.x = Phaser.Math.Linear(from.x, to.x, alpha);
    out.y = Phaser.Math.Linear(from.y, to.y, alpha);
  }

  private publishState(): void {
    const { run } = this;
    const { progress } = this.store.save;
    window.__GAME_STATE__ = {
      scene: this.scene.key,
      mode: 'rounds',
      seed: run.seed,
      round: this.round,
      loop: run.loop,
      goal: goalFor(this.round),
      phase: this.phase,
      tick: run.tick,
      ghosts: run.ghostCount,
      alive: run.alive,
      // Highest round cleared: the star list only grows on a clear.
      score: progress.stars.length,
      coins: progress.coins,
      shields: progress.shields,
      spark: run.cleared ? null : { x: run.spark.x, y: run.spark.y },
      dot: { x: run.dot.x, y: run.dot.y },
    };
  }
}

/** `?round=N` starts at round N, for testing; otherwise null (continue the saved progress). */
function startRoundFromUrl(): number | null {
  const round = Number(new URLSearchParams(window.location.search).get('round'));
  return Number.isInteger(round) && round >= 1 ? round : null;
}

function coinText(coins: number): string {
  return `+${coins} ${coins === 1 ? 'coin' : 'coins'}`;
}
