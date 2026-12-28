// Play: runs the simulation at a fixed tick rate and draws it between ticks.
import Phaser from 'phaser';
import { dailySeed } from '../logic/seed';
import { createRun, step, type Run } from '../logic/sim';
import { Ticker } from '../logic/ticker';
import type { MutableVec, Vec } from '../logic/vec';
import { Arena } from '../objects/Arena';
import { Controls } from '../objects/Controls';

export class PlayScene extends Phaser.Scene {
  private seed = 0;
  private run!: Run; // set in create(), before the first update()
  private previousDot!: Vec; // set with `run`
  private ticker!: Ticker;
  private arena!: Arena;
  private controls!: Controls;
  // Reused by every draw(), so that drawing allocates nothing.
  private readonly view = {
    dot: { x: 0, y: 0 },
    spark: null as Vec | null,
    nextSpark: { x: 0, y: 0 } as Vec,
    ghosts: [] as MutableVec[],
  };
  private readonly ghostFrom: MutableVec = { x: 0, y: 0 };

  constructor() {
    super('Play');
  }

  create(): void {
    this.seed = dailySeed(new Date());
    this.ticker = new Ticker();
    this.arena = new Arena(this);
    this.controls = new Controls(this);
    this.arena.layout(this.scale.width, this.scale.height);
    this.restart();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    });

    this.publishState();
    this.draw();
    window.__GAME_READY__ = true;
  }

  override update(): void {
    // The raw delta: Phaser's smoothed one would make ticks drift from real time.
    const ticks = this.ticker.advance(this.game.loop.rawDelta);
    for (const input of this.controls.take(ticks, this.arena.radiusPx)) {
      this.previousDot = this.run.dot;
      const result = step(this.run, input);
      this.publishState();
      if (result?.death) {
        // Placeholder until the game over panel: same seed, from round 1.
        this.restart();
        break;
      }
    }
    this.draw();
  }

  private restart(): void {
    this.run = createRun(this.seed);
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.arena.layout(size.width, size.height);
    this.draw();
  }

  private draw(): void {
    const { run, view } = this;
    const alpha = this.ticker.alpha;
    // The last simulated tick of this round, and the one before it (no blending across rounds).
    const last = Math.max(0, run.tick - 1);
    const before = Math.max(0, last - 1);

    this.blend(this.previousDot, run.dot, alpha, view.dot);
    view.spark = run.sparkCollected ? null : run.spark;
    view.nextSpark = run.nextSpark;
    while (view.ghosts.length < run.ghostCount) view.ghosts.push({ x: 0, y: 0 });
    for (let i = 0; i < view.ghosts.length; i++) {
      const ghost = view.ghosts[i]!; // i is below the length
      run.ghostPosition(i, before, this.ghostFrom);
      run.ghostPosition(i, last, ghost);
      this.blend(this.ghostFrom, ghost, alpha, ghost);
    }
    this.arena.draw(view);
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
      round: run.round,
      tick: run.tick,
      ghosts: run.ghostCount,
      sparkCollected: run.sparkCollected,
      alive: run.alive,
      score: run.roundsSurvived,
      dot: { x: run.dot.x, y: run.dot.y },
    };
  }
}
