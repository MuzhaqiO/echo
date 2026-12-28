// Play: runs rounds (levels) of the simulation at a fixed tick rate and draws them between ticks.
import Phaser from 'phaser';
import { DEATH_PAUSE_MS, ROUND_CLEAR_MS, ROUND_INTRO_MS } from '../logic/config';
import { applyClear, nextUnplayedRound } from '../logic/progress';
import { goalFor, nextRound, roundSeed } from '../logic/rounds';
import { dailySeed } from '../logic/seed';
import { createRun, step, type Run } from '../logic/sim';
import { Ticker } from '../logic/ticker';
import type { MutableVec, Vec } from '../logic/vec';
import { Arena, type GhostView } from '../objects/Arena';
import { Backdrop, themeFor } from '../objects/Backdrop';
import { Controls } from '../objects/Controls';
import { Hud } from '../objects/Hud';
import { Sfx } from '../objects/Sfx';
import { storage, type SaveStore } from '../storage';

/** intro: round banner; playing: ticks run; cleared and dead: result banner, then the next round. */
type Phase = 'intro' | 'playing' | 'cleared' | 'dead';

export class PlayScene extends Phaser.Scene {
  private seed = 0;
  private round = 1;
  private store!: SaveStore; // set in create()
  private phase: Phase = 'intro';
  /** Real time left in the current banner, in ms. */
  private phaseLeftMs = 0;
  private run!: Run; // set in create(), before the first update()
  private previousDot!: Vec; // set with `run`
  private ticker!: Ticker;
  private backdrop!: Backdrop;
  private arena!: Arena;
  private controls!: Controls;
  private hud!: Hud;
  private sfx!: Sfx;
  // Reused by every draw(), so that drawing allocates nothing.
  private readonly view = {
    dot: { x: 0, y: 0 },
    spark: null as Vec | null,
    ghosts: [] as GhostView[],
  };
  private readonly ghostFrom: MutableVec = { x: 0, y: 0 };

  constructor() {
    super('Play');
  }

  create(): void {
    this.seed = dailySeed(new Date());
    this.store = storage();
    this.round = startRoundFromUrl() ?? nextUnplayedRound(this.store.save.progress);
    this.ticker = new Ticker();
    this.backdrop = new Backdrop(this);
    this.arena = new Arena(this);
    this.controls = new Controls(this);
    this.hud = new Hud(this);
    this.sfx = new Sfx();
    this.layout(this.scale.width, this.scale.height);
    this.startRound();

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
      const result = step(this.run, input);
      if (result?.cleared) {
        this.sfx.clear(result.loop);
        const reward = applyClear(this.store.save.progress, {
          round: this.round,
          sparkTicks: this.run.sparkTicks,
          shieldsUsed: 0,
        });
        this.store.update((save) => ({ ...save, progress: reward.progress }));
        this.enter('cleared', ROUND_CLEAR_MS);
        this.backdrop.show(this.round + 1, ROUND_CLEAR_MS);
        const shield = reward.shieldAwarded ? '  +1 shield' : '';
        this.hud.banner(`Round ${this.round} cleared!`, `+${reward.coins} coins${shield}`);
        this.hud.showStars(reward.stars);
      } else if (result?.death) {
        const caught = result.death.cause === 'ghost';
        if (caught) this.sfx.caught();
        else this.sfx.missed();
        const cause = caught ? 'Caught by your echo' : 'Missed the spark';
        this.enter('dead', DEATH_PAUSE_MS);
        this.hud.banner(cause, `Retry round ${this.round}`);
      } else if (result?.pickedSpark) {
        this.sfx.star(result.loop);
      }
      this.publishState();
      if (this.phase !== 'playing') break;
    }
  }

  /** Counts down the banner, then moves on. No ticks run and finger motion is dropped. */
  private wait(delta: number): void {
    this.controls.discard();
    if (Number.isFinite(delta) && delta > 0) this.phaseLeftMs -= delta;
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
    this.run = createRun(roundSeed(this.seed, this.round), { goal });
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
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
    // Frozen until ticks run again: draw the last tick as it is.
    this.previousDot = this.run.dot;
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
    this.hud.wallet(progress.coins, progress.shields);
  }

  /** Writes the point `alpha` of the way from `from` to `to` into `out`, which may be `to`. */
  private blend(from: Vec, to: Vec, alpha: number, out: MutableVec): void {
    out.x = Phaser.Math.Linear(from.x, to.x, alpha);
    out.y = Phaser.Math.Linear(from.y, to.y, alpha);
  }

  private publishState(): void {
    const { run } = this;
    window.__GAME_STATE__ = {
      scene: this.scene.key,
      mode: 'daily',
      seed: this.seed,
      round: this.round,
      loop: run.loop,
      goal: goalFor(this.round),
      phase: this.phase,
      tick: run.tick,
      ghosts: run.ghostCount,
      alive: run.alive,
      // Highest round cleared: the star list only grows on a clear.
      score: this.store.save.progress.stars.length,
      coins: this.store.save.progress.coins,
      shields: this.store.save.progress.shields,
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
