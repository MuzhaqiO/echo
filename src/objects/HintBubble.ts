// A first-time hint: text in a dark bubble near a point, and an optional pulsing arrow.
import { access } from './access';
import Phaser from 'phaser';
import { FONT, STROKE } from './Hud';

const DEPTH = 11;
const PAD_PX = 10;
const ABOVE_PX = 58;
const EDGE_PX = 8;
const ARROW_COLOR = 0xffe36b;

export class HintBubble {
  private readonly text: Phaser.GameObjects.Text;
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly arrow: Phaser.GameObjects.Graphics;
  /** Real ms the hint has left; Infinity until it is hidden by hand. */
  private leftMs = 0;
  private shown = '';
  private wrapPx = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.box = scene.add.graphics().setDepth(DEPTH);
    this.text = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffffff', align: 'center', stroke: STROKE, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH);
    this.arrow = scene.add.graphics().setDepth(DEPTH);
    this.hide();
  }

  get visible(): boolean {
    return this.leftMs > 0;
  }

  /** Shows `text` for `ms` of real time (0: until hide()). */
  show(text: string, ms: number): void {
    this.leftMs = ms > 0 ? ms : Infinity;
    if (text !== this.shown) {
      this.shown = text;
      this.text.setText(text);
    }
  }

  hide(): void {
    this.leftMs = 0;
    this.text.setVisible(false);
    this.box.clear().setVisible(false);
    this.arrow.clear().setVisible(false);
  }

  /**
   * Places the bubble above (x, y), kept on screen, with an arrow from (x, y) toward `arrowTo`
   * when given. `delta` counts the hint's time down.
   */
  place(x: number, y: number, delta: number, timeMs: number, arrowTo: { x: number; y: number } | null = null): void {
    if (this.leftMs <= 0) return;
    if (Number.isFinite(delta) && delta > 0) this.leftMs -= delta;
    if (this.leftMs <= 0) {
      this.hide();
      return;
    }
    const { width } = this.scene.scale;
    const wrap = Math.min(440, width - 2 * (PAD_PX + EDGE_PX));
    if (wrap !== this.wrapPx) {
      this.wrapPx = wrap;
      this.text.setWordWrapWidth(wrap);
    }
    const w = this.text.width + PAD_PX * 2;
    const h = this.text.height + PAD_PX * 2;
    const cx = Phaser.Math.Clamp(x, w / 2 + EDGE_PX, width - w / 2 - EDGE_PX);
    const bottom = Math.max(h + EDGE_PX, y - ABOVE_PX);
    this.text.setPosition(cx, bottom - PAD_PX).setVisible(true);
    this.box
      .clear()
      .setVisible(true)
      .fillStyle(0x1b1530, 0.78)
      .fillRoundedRect(cx - w / 2, bottom - h, w, h, 12);
    this.arrow.clear().setVisible(arrowTo !== null);
    if (!arrowTo) return;
    const dx = arrowTo.x - x;
    const dy = arrowTo.y - y;
    const length = Math.hypot(dx, dy);
    if (length < 40) return;
    const ux = dx / length;
    const uy = dy / length;
    // From just off the player to just short of the target, pulsing.
    const pulse = access.reducedMotion ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(timeMs * 0.006));
    const from = { x: x + ux * 24, y: y + uy * 24 };
    const to = { x: arrowTo.x - ux * 22, y: arrowTo.y - uy * 22 };
    this.arrow.lineStyle(5, ARROW_COLOR, pulse).lineBetween(from.x, from.y, to.x, to.y);
    const head = 14;
    this.arrow
      .fillStyle(ARROW_COLOR, pulse)
      .fillTriangle(to.x + ux * 4, to.y + uy * 4, to.x - ux * head - uy * head * 0.6, to.y - uy * head + ux * head * 0.6, to.x - ux * head + uy * head * 0.6, to.y - uy * head - ux * head * 0.6);
  }
}
