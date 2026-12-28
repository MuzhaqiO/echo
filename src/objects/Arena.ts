// Draws the arena, sparks, ghosts and the player. Takes arena units and places them on screen.
import Phaser from 'phaser';
import {
  ARENA_RADIUS,
  ARENA_SCREEN_FRACTION,
  DOT_DRAW_SCALE,
  DOT_RADIUS,
  GHOST_BOB_FRACTION,
  GHOST_PHASE_IN_ALPHA,
  GHOST_RADIUS,
  GHOST_SOLID_ALPHA,
  HUD_BAND_PX,
  NEXT_SPARK_ALPHA,
  SPARK_RADIUS,
} from '../logic/config';
import type { Vec } from '../logic/vec';
import {
  GHOST_FIT_RADIUS_PX,
  GHOST_TEXTURE,
  GHOST_TEXTURE_PX,
  PLAYER_TEXTURE,
  SPARK_STAR_RADIUS_PX,
  SPARK_TEXTURE,
  SPARK_TEXTURE_PX,
} from './textures';

const RING_COLOR = 0x2a2f4a;
const LINE_PX = 2;
/** Bob and pulse speeds, in radians per ms. */
const BOB_SPEED = 0.004;
const PULSE_SPEED = 0.006;
const PULSE_FRACTION = 0.08;
/** Horizontal screen motion, in px, below which a ghost keeps facing the same way. */
const TURN_PX = 0.05;

export interface ArenaView {
  readonly dot: Vec;
  /** null once collected. */
  readonly spark: Vec | null;
  readonly nextSpark: Vec;
  readonly ghosts: readonly Vec[];
  /** Ghosts are solid (can kill) this tick; otherwise they are phasing in. */
  readonly ghostsSolid: boolean;
}

export class Arena {
  private centerX = 0;
  private centerY = 0;
  private radius = 0;
  private readonly ring: Phaser.GameObjects.Arc;
  private readonly nextSpark: Phaser.GameObjects.Image;
  private readonly spark: Phaser.GameObjects.Image;
  private readonly player: Phaser.GameObjects.Image;
  /** Pooled: one image per ghost, reused across rounds. */
  private readonly ghosts: Phaser.GameObjects.Image[] = [];
  private ghostTint = 0xffffff;

  constructor(private readonly scene: Phaser.Scene) {
    this.ring = scene.add.circle(0, 0, 1).setStrokeStyle(LINE_PX, RING_COLOR);
    this.nextSpark = scene.add.image(0, 0, SPARK_TEXTURE).setAlpha(NEXT_SPARK_ALPHA);
    this.spark = scene.add.image(0, 0, SPARK_TEXTURE);
    // Above everything, including ghosts added later.
    this.player = scene.add.image(0, 0, PLAYER_TEXTURE).setDepth(1);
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
    this.player.setDisplaySize(this.ghostSizePx(DOT_RADIUS * DOT_DRAW_SCALE), this.ghostSizePx(DOT_RADIUS * DOT_DRAW_SCALE));
    for (const ghost of this.ghosts) ghost.setDisplaySize(this.ghostSizePx(GHOST_RADIUS), this.ghostSizePx(GHOST_RADIUS));
  }

  /** Colour multiplied into every ghost (white ghosts by default). */
  setGhostTint(tint: number): void {
    this.ghostTint = tint;
    for (const ghost of this.ghosts) ghost.setTint(tint);
  }

  /** `timeMs` drives the bob and pulse only; it never changes where anything is in the rules. */
  draw(view: ArenaView, timeMs: number): void {
    this.face(this.player, this.placeX(view.dot));
    this.player.setPosition(this.placeX(view.dot), this.placeY(view.dot));

    const pulse = 1 + PULSE_FRACTION * Math.sin(timeMs * PULSE_SPEED);
    const sparkPx = this.sparkSizePx();
    this.nextSpark.setPosition(this.placeX(view.nextSpark), this.placeY(view.nextSpark)).setDisplaySize(sparkPx, sparkPx);
    this.spark.setVisible(view.spark !== null);
    if (view.spark) {
      this.spark
        .setPosition(this.placeX(view.spark), this.placeY(view.spark))
        .setDisplaySize(sparkPx * pulse, sparkPx * pulse);
    }

    while (this.ghosts.length < view.ghosts.length) {
      const size = this.ghostSizePx(GHOST_RADIUS);
      this.ghosts.push(this.scene.add.image(0, 0, GHOST_TEXTURE).setDisplaySize(size, size).setTint(this.ghostTint));
    }
    const alpha = view.ghostsSolid ? GHOST_SOLID_ALPHA : GHOST_PHASE_IN_ALPHA;
    const bobPx = this.toPx(GHOST_RADIUS) * GHOST_BOB_FRACTION;
    for (let i = 0; i < this.ghosts.length; i++) {
      const image = this.ghosts[i]!; // i is below the length
      const position = view.ghosts[i];
      image.setVisible(position !== undefined);
      if (!position) continue;
      const x = this.placeX(position);
      this.face(image, x);
      // Each ghost bobs on its own beat, so a crowd doesn't move in step.
      image.setPosition(x, this.placeY(position) + bobPx * Math.sin(timeMs * BOB_SPEED + i * 1.7)).setAlpha(alpha);
    }
  }

  /** Turns an image to face its horizontal motion; it keeps its facing while moving straight up or down. */
  private face(image: Phaser.GameObjects.Image, x: number): void {
    const dx = x - image.x;
    if (Math.abs(dx) > TURN_PX) image.setFlipX(dx < 0);
  }

  private toPx(units: number): number {
    return (units * this.radius) / ARENA_RADIUS;
  }

  /** Displayed texture size for a ghost whose body fits a circle of `radiusUnits`. */
  private ghostSizePx(radiusUnits: number): number {
    return (this.toPx(radiusUnits) * GHOST_TEXTURE_PX) / GHOST_FIT_RADIUS_PX;
  }

  private sparkSizePx(): number {
    return (this.toPx(SPARK_RADIUS) * SPARK_TEXTURE_PX) / SPARK_STAR_RADIUS_PX;
  }

  private placeX(at: Vec): number {
    return this.centerX + this.toPx(at.x);
  }

  private placeY(at: Vec): number {
    return this.centerY + this.toPx(at.y);
  }
}
