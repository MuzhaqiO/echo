// A rounded, labelled button: tap or click it to run its action. Presses swell it a little.
import Phaser from 'phaser';
import { textPx } from './access';
import { FONT, STROKE } from './Hud';

export interface ButtonStyle {
  readonly width: number;
  readonly height: number;
  readonly color: number;
  /** Label size in px. */
  readonly fontPx?: number;
  /** Moves the label up (negative) or down from the middle, in px. */
  readonly labelY?: number;
}

const RADIUS_PX = 14;
const SHADOW_PX = 5;
/** Room kept free on each side of a label. */
const LABEL_MARGIN_PX = 8;

export class Button extends Phaser.GameObjects.Container {
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private style: ButtonStyle;
  private enabled = true;
  /** The pointer that pressed this button; only its release on the button counts as a click. */
  private pressedBy: number | null = null;
  /** The size it is shown at (fitted to a short screen); a press shrinks it a little from this. */
  private baseScale = 1;

  constructor(scene: Phaser.Scene, text: string, style: ButtonStyle, private readonly action: () => void) {
    super(scene, 0, 0);
    this.style = style;
    this.face = scene.add.graphics();
    this.label = scene.add
      .text(0, (style.labelY ?? 0) - 2, text, {
        fontFamily: FONT,
        fontSize: `${textPx(style.fontPx ?? 24)}px`,
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: STROKE,
        strokeThickness: 5,
        align: 'center',
      })
      .setOrigin(0.5);
    this.add([this.face, this.label]);
    this.fitLabel();
    this.paint();
    this.setSize(style.width, style.height).setInteractive({ useHandCursor: true });
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (!this.enabled) return;
      this.pressedBy = pointer.id;
      this.setScale(this.baseScale * 0.96);
    });
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      this.pressedBy = null;
      this.setScale(this.baseScale);
    });
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      // A drag that started elsewhere and ends here is not a click.
      const pressed = this.pressedBy === pointer.id;
      this.pressedBy = null;
      this.setScale(this.baseScale);
      if (pressed && this.enabled && this.visible) this.action();
    });
    scene.add.existing(this);
  }

  /** Shows it at this size (1: as styled), e.g. to fit a short screen. */
  fitScale(scale: number): this {
    this.baseScale = scale;
    return this.setScale(scale);
  }

  setLabel(text: string): this {
    if (this.label.text !== text) {
      this.label.setText(text);
      this.fitLabel();
    }
    return this;
  }

  /** How much the label is shrunk to fit (1: not at all). */
  get labelScale(): number {
    return this.label.scaleX;
  }

  /** Shrinks the label further, to match a row of buttons. */
  matchLabelScale(scale: number): this {
    this.label.setScale(Math.min(this.label.scaleX, scale));
    return this;
  }

  /** A label wider than the button (long text, or Bigger text) shrinks to fit inside it. */
  private fitLabel(): void {
    this.label.setScale(1);
    const room = this.style.width - LABEL_MARGIN_PX * 2;
    if (this.label.width > room) this.label.setScale(room / this.label.width);
  }

  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    this.setAlpha(enabled ? 1 : 0.5);
    return this;
  }

  /** New size or colour; the hit area follows. */
  restyle(style: Partial<ButtonStyle>): this {
    this.style = { ...this.style, ...style };
    this.fitLabel();
    this.paint();
    this.setSize(this.style.width, this.style.height);
    this.input?.hitArea.setTo(0, 0, this.style.width, this.style.height);
    return this;
  }

  private paint(): void {
    const { width, height, color } = this.style;
    const x = -width / 2;
    const y = -height / 2;
    this.face
      .clear()
      .fillStyle(0x1b1530, 0.35)
      .fillRoundedRect(x, y + SHADOW_PX, width, height, RADIUS_PX)
      .fillStyle(color, 1)
      .fillRoundedRect(x, y, width, height, RADIUS_PX)
      .lineStyle(3, 0xffffff, 0.9)
      .strokeRoundedRect(x, y, width, height, RADIUS_PX)
      .fillStyle(0xffffff, 0.18)
      .fillRoundedRect(x + 6, y + 4, width - 12, height * 0.4, RADIUS_PX - 4);
  }
}
