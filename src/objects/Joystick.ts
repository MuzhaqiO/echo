// Draws the floating touch joystick, and faint resting sticks in both bottom corners on touch screens.
import Phaser from 'phaser';
import { STICK_RADIUS_PX } from '../logic/config';
import type { StickView } from './Controls';

const DEPTH = 40;
const KNOB_RADIUS = 26;
const CORNER_GAP = 26;

export class Joystick {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(DEPTH).setScrollFactor(0);
  }

  /** `resting`: show where a thumb can go (touch screens, while playing, no stick held). */
  draw(stick: StickView, resting: boolean, width: number, height: number): void {
    const g = this.g;
    g.clear();
    if (stick.active) {
      const dx = stick.knob.x - stick.base.x;
      const dy = stick.knob.y - stick.base.y;
      const reach = Math.hypot(dx, dy);
      const k = reach > STICK_RADIUS_PX ? STICK_RADIUS_PX / reach : 1;
      this.ring(stick.base.x, stick.base.y, 0.55);
      this.knob(stick.base.x + dx * k, stick.base.y + dy * k, 0.85);
      return;
    }
    if (!resting) return;
    const y = height - STICK_RADIUS_PX - CORNER_GAP;
    for (const x of [STICK_RADIUS_PX + CORNER_GAP, width - STICK_RADIUS_PX - CORNER_GAP]) {
      this.ring(x, y, 0.2);
      this.knob(x, y, 0.22);
    }
  }

  private ring(x: number, y: number, alpha: number): void {
    this.g.fillStyle(0x1b1530, alpha * 0.5).fillCircle(x, y, STICK_RADIUS_PX);
    this.g.lineStyle(3, 0xffffff, alpha).strokeCircle(x, y, STICK_RADIUS_PX);
  }

  private knob(x: number, y: number, alpha: number): void {
    this.g.fillStyle(0xffffff, alpha).fillCircle(x, y, KNOB_RADIUS);
  }

  hide(): void {
    this.g.clear();
  }

  destroy(): void {
    this.g.destroy();
  }
}
