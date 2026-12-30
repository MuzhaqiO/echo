// The superpower button: streak pips while earning, the held power ready to tap, and the time left while it runs.
import Phaser from 'phaser';
import { POWER_STREAK, STICK_RADIUS_PX } from '../logic/config';
import type { Power } from '../logic/powers';
import { FONT, STROKE } from './Hud';

const DEPTH = 30;
const RADIUS = 34;
const PIP_GAP = 12;
/** The resting joystick's top above the bottom edge: its diameter plus its gap (Joystick.ts). */
const CORNER_CLEARANCE = STICK_RADIUS_PX * 2 + 26 + 8;

export const POWER_NAMES: Record<Power, string> = { freeze: 'Freeze', phase: 'Ghost walk', slow: 'Slow-mo', magnet: 'Magnet', dash: 'Dash', decoy: 'Decoy' };
export const POWER_COLORS: Record<Power, number> = { freeze: 0x5fd4ff, phase: 0xb98cff, slow: 0x7c8cff, magnet: 0xffc93c, dash: 0xff8a3d, decoy: 0x7dff9a };

export interface PowerState {
  readonly held: Power | null;
  readonly streak: number;
  readonly active: { readonly power: Power; readonly left: number; readonly ticks: number } | null;
}

export class PowerButton {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly hit: Phaser.GameObjects.Zone;
  private x = 0;
  private y = 0;
  private shownLabel = '';
  private shown = true;

  constructor(
    scene: Phaser.Scene,
    /** On touch screens the label says nothing about keys. */
    private readonly touch: boolean,
    onPress: () => void,
  ) {
    this.g = scene.add.graphics().setDepth(DEPTH);
    this.label = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff', stroke: STROKE, strokeThickness: 4, align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH);
    // A press here is a button press, so the joystick ignores it (Controls skips pointers over objects).
    this.hit = scene.add.zone(0, 0, RADIUS * 2 + 16, RADIUS * 2 + 16).setDepth(DEPTH);
    this.hit.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onPress);
  }

  /** Bottom middle in portrait, right side in landscape (left with `leftHanded`): clear of the arena and the thumb corners. */
  layout(width: number, height: number, fieldHalfWidthPx: number, leftHanded = false): void {
    const landscape = width > height;
    const side = (width - fieldHalfWidthPx * 2) / 2;
    // Beside the field when it fits there; else in the bottom right corner, where fields curve away.
    const beside = side >= RADIUS * 2 + 24;
    const fromEdge = beside ? side / 2 : RADIUS + 14;
    this.x = !landscape ? width / 2 : leftHanded ? fromEdge : width - fromEdge;
    // In landscape, above the resting stick in the corner (its top is CORNER_CLEARANCE up), label included.
    this.y = !landscape ? height - RADIUS - 46 : beside ? Math.min(height / 2 + 40, height - CORNER_CLEARANCE - RADIUS - 30) : height - RADIUS - 28;
    this.hit.setPosition(this.x, this.y);
    this.label.setPosition(this.x, this.y + RADIUS + 6);
  }

  setVisible(visible: boolean): void {
    if (visible === this.shown) return;
    this.shown = visible;
    this.g.setVisible(visible);
    this.label.setVisible(visible);
    if (visible) this.hit.setInteractive();
    else this.hit.disableInteractive();
  }

  draw(state: PowerState, timeMs: number): void {
    const g = this.g.clear();
    const { x, y } = this;
    const { active, held } = state;
    if (active) {
      const share = active.left / active.ticks;
      const color = POWER_COLORS[active.power];
      g.fillStyle(0x1b1530, 0.55).fillCircle(x, y, RADIUS);
      g.lineStyle(6, color, 1).beginPath();
      g.arc(x, y, RADIUS - 3, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2, false).strokePath();
      this.icon(active.power, color, 0.9);
      this.setLabel(POWER_NAMES[active.power]);
      return;
    }
    if (held) {
      const color = POWER_COLORS[held];
      const pulse = 1 + 0.06 * Math.sin(timeMs * 0.008);
      g.fillStyle(color, 0.3).fillCircle(x, y, RADIUS * 1.22 * pulse);
      g.fillStyle(color, 1).fillCircle(x, y, RADIUS);
      g.lineStyle(3, 0xffffff, 1).strokeCircle(x, y, RADIUS);
      this.icon(held, 0x1b1530, 1);
      this.setLabel(this.touch ? POWER_NAMES[held] : `${POWER_NAMES[held]} · Space`);
      return;
    }
    // Earning: a dim button with one pip per catch in a row so far.
    g.fillStyle(0x1b1530, 0.35).fillCircle(x, y, RADIUS);
    g.lineStyle(2, 0xffffff, 0.35).strokeCircle(x, y, RADIUS);
    for (let i = 0; i < POWER_STREAK; i++) {
      const px = x + (i - (POWER_STREAK - 1) / 2) * PIP_GAP;
      const on = i < state.streak;
      g.fillStyle(on ? 0xffe36b : 0xffffff, on ? 1 : 0.3).fillCircle(px, y, 4);
    }
    this.setLabel(`★ ${state.streak}/${POWER_STREAK}`);
  }

  private setLabel(text: string): void {
    if (text === this.shownLabel) return;
    this.shownLabel = text;
    this.label.setText(text);
  }

  /** A simple drawn icon per power. */
  private icon(power: Power, color: number, alpha: number): void {
    const g = this.g;
    const { x, y } = this;
    const r = RADIUS * 0.52;
    g.lineStyle(4, color, alpha);
    if (power === 'freeze') {
      // A snowflake: three crossing strokes with small arms.
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 2;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        g.lineBetween(x - dx, y - dy, x + dx, y + dy);
        for (const end of [-1, 1]) {
          const ex = x + dx * end * 0.62;
          const ey = y + dy * end * 0.62;
          for (const turn of [-0.7, 0.7]) {
            const b = a + (end < 0 ? Math.PI : 0) + turn;
            g.lineBetween(ex, ey, ex + Math.cos(b) * r * 0.36, ey + Math.sin(b) * r * 0.36);
          }
        }
      }
    } else if (power === 'phase') {
      // A ghost outline drawn in dashes: you pass through.
      for (let k = 0; k < 10; k++) {
        const a0 = Math.PI + (k / 10) * Math.PI;
        g.beginPath();
        g.arc(x, y - r * 0.1, r * 0.8, a0, a0 + Math.PI / 18, false).strokePath();
      }
      g.lineBetween(x - r * 0.8, y - r * 0.1, x - r * 0.8, y + r * 0.6);
      g.lineBetween(x + r * 0.8, y - r * 0.1, x + r * 0.8, y + r * 0.6);
      g.fillStyle(color, alpha).fillCircle(x - r * 0.3, y - r * 0.15, 3).fillCircle(x + r * 0.3, y - r * 0.15, 3);
    } else if (power === 'slow') {
      // An hourglass.
      g.lineBetween(x - r * 0.65, y - r, x + r * 0.65, y - r);
      g.lineBetween(x - r * 0.65, y + r, x + r * 0.65, y + r);
      g.lineBetween(x - r * 0.55, y - r, x + r * 0.55, y + r);
      g.lineBetween(x + r * 0.55, y - r, x - r * 0.55, y + r);
    } else if (power === 'dash') {
      // An arrow with speed lines.
      g.lineBetween(x - r * 0.2, y, x + r * 0.9, y);
      g.lineBetween(x + r * 0.9, y, x + r * 0.4, y - r * 0.5);
      g.lineBetween(x + r * 0.9, y, x + r * 0.4, y + r * 0.5);
      g.lineStyle(3, color, alpha * 0.7);
      g.lineBetween(x - r, y - r * 0.4, x - r * 0.45, y - r * 0.4);
      g.lineBetween(x - r * 1.1, y, x - r * 0.5, y);
      g.lineBetween(x - r, y + r * 0.4, x - r * 0.45, y + r * 0.4);
    } else if (power === 'decoy') {
      // Two ghosts: one real, one dashed.
      g.strokeCircle(x + r * 0.35, y - r * 0.05, r * 0.5);
      g.lineStyle(3, color, alpha * 0.6);
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * Math.PI * 2;
        g.beginPath();
        g.arc(x - r * 0.45, y + r * 0.1, r * 0.45, a0, a0 + Math.PI / 8, false).strokePath();
      }
    } else {
      // A horseshoe magnet.
      g.lineStyle(7, color, alpha).beginPath();
      g.arc(x, y + r * 0.05, r * 0.62, 0, Math.PI, false).strokePath();
      g.lineBetween(x - r * 0.62, y + r * 0.05, x - r * 0.62, y - r * 0.75);
      g.lineBetween(x + r * 0.62, y + r * 0.05, x + r * 0.62, y - r * 0.75);
    }
  }
}
