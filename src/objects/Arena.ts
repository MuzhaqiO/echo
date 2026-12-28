// Draws the arena, sparks, ghosts and dot. Takes arena units and places them on screen.
import Phaser from 'phaser';
import {
  ARENA_RADIUS,
  ARENA_SCREEN_FRACTION,
  DOT_DRAW_SCALE,
  DOT_RADIUS,
  GHOST_RADIUS,
  HUD_BAND_PX,
  NEXT_SPARK_ALPHA,
  SPARK_RADIUS,
} from '../logic/config';
import type { Vec } from '../logic/vec';

const RING_COLOR = 0x2a2f4a;
const DOT_COLOR = 0xffffff;
const SPARK_COLOR = 0xffd23f;
const GHOST_COLOR = 0x3fd8ff;
const LINE_PX = 2;

export interface ArenaView {
  readonly dot: Vec;
  /** null once collected. */
  readonly spark: Vec | null;
  readonly nextSpark: Vec;
  readonly ghosts: readonly Vec[];
}

export class Arena {
  private centerX = 0;
  private centerY = 0;
  private radius = 0;
  private readonly ring: Phaser.GameObjects.Arc;
  private readonly nextSpark: Phaser.GameObjects.Arc;
  private readonly spark: Phaser.GameObjects.Arc;
  private readonly dot: Phaser.GameObjects.Arc;
  /** Pooled: one circle per ghost, reused across restarts. */
  private readonly ghosts: Phaser.GameObjects.Arc[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    this.ring = scene.add.circle(0, 0, 1).setStrokeStyle(LINE_PX, RING_COLOR);
    this.nextSpark = scene.add.circle(0, 0, 1).setStrokeStyle(LINE_PX, SPARK_COLOR, NEXT_SPARK_ALPHA);
    this.spark = scene.add.circle(0, 0, 1, SPARK_COLOR);
    // Above everything, including ghosts added later.
    this.dot = scene.add.circle(0, 0, 1, DOT_COLOR).setDepth(1);
  }

  /** Arena radius on screen, in px. */
  get radiusPx(): number {
    return this.radius;
  }

  /** Fits the arena into the screen below the HUD band. */
  layout(width: number, height: number): void {
    const free = Math.max(0, height - HUD_BAND_PX);
    this.radius = (Math.min(width, free) * ARENA_SCREEN_FRACTION) / 2;
    this.centerX = width / 2;
    this.centerY = HUD_BAND_PX + free / 2;
    this.ring.setPosition(this.centerX, this.centerY).setRadius(this.radius);
    this.nextSpark.setRadius(this.toPx(SPARK_RADIUS));
    this.spark.setRadius(this.toPx(SPARK_RADIUS));
    this.dot.setRadius(this.toPx(DOT_RADIUS * DOT_DRAW_SCALE));
    for (const ghost of this.ghosts) ghost.setRadius(this.toPx(GHOST_RADIUS));
  }

  draw(view: ArenaView): void {
    this.place(this.dot, view.dot);
    this.place(this.nextSpark, view.nextSpark);
    this.spark.setVisible(view.spark !== null);
    if (view.spark) this.place(this.spark, view.spark);

    while (this.ghosts.length < view.ghosts.length) {
      this.ghosts.push(this.scene.add.circle(0, 0, this.toPx(GHOST_RADIUS), GHOST_COLOR));
    }
    for (let i = 0; i < this.ghosts.length; i++) {
      const circle = this.ghosts[i]!; // i is below the length
      const position = view.ghosts[i];
      circle.setVisible(position !== undefined);
      if (position) this.place(circle, position);
    }
  }

  private toPx(units: number): number {
    return (units * this.radius) / ARENA_RADIUS;
  }

  private place(circle: Phaser.GameObjects.Arc, at: Vec): void {
    circle.setPosition(this.centerX + this.toPx(at.x), this.centerY + this.toPx(at.y));
  }
}
