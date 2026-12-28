// The player ghost as drawn: its body in the chosen colour and the hat it wears, kept together.
import Phaser from 'phaser';
import type { Look } from '../logic/progress';
import { GHOST_DOME_TOP_PX, GHOST_TEXTURE_PX, HAT_BASE_PX, HAT_TEXTURE_PX, hatTexture, playerTexture } from './textures';

/** Hat size as a share of the body's displayed size, how far it sinks into the dome, and its lean. */
const HAT_SIZE = 0.55;
const HAT_SINK = 0.1;
const HAT_LEAN = 0.04;
const HAT_TILT_DEG = 10;

export class PlayerLook {
  readonly body: Phaser.GameObjects.Image;
  private readonly hat: Phaser.GameObjects.Image;
  private hatOn = false;
  private shown = true;

  constructor(scene: Phaser.Scene, look: Look, depth: number) {
    this.body = scene.add.image(0, 0, playerTexture(look.colour)).setDepth(depth);
    // Any hat texture will do until setLook picks the worn one.
    this.hat = scene.add.image(0, 0, hatTexture('crown')).setDepth(depth);
    this.setLook(look);
  }

  setLook(look: Look): void {
    const body = playerTexture(look.colour);
    if (this.body.texture.key !== body) this.body.setTexture(body);
    this.hatOn = look.hat !== null;
    if (look.hat !== null) this.hat.setTexture(hatTexture(look.hat));
    this.hat.setVisible(this.shown && this.hatOn);
  }

  /** Its images, to destroy along with a panel. */
  get parts(): readonly Phaser.GameObjects.Image[] {
    return [this.body, this.hat];
  }

  setVisible(visible: boolean): void {
    this.shown = visible;
    this.body.setVisible(visible);
    this.hat.setVisible(visible && this.hatOn);
  }

  /** Puts the ghost at (x, y), `sizePx` square, facing left when `flipX`; the hat follows. */
  place(x: number, y: number, sizePx: number, flipX: boolean, alpha = 1): void {
    this.body.setPosition(x, y).setDisplaySize(sizePx, sizePx).setFlipX(flipX).setAlpha(alpha);
    if (!this.hatOn) return;
    const hatPx = sizePx * HAT_SIZE;
    const facing = flipX ? -1 : 1;
    // The hat's base rests a little inside the top of the dome.
    const domeTop = y + ((GHOST_DOME_TOP_PX - GHOST_TEXTURE_PX / 2) / GHOST_TEXTURE_PX) * sizePx;
    const hatY = domeTop + HAT_SINK * sizePx - ((HAT_BASE_PX - HAT_TEXTURE_PX / 2) / HAT_TEXTURE_PX) * hatPx;
    this.hat
      .setPosition(x + facing * HAT_LEAN * sizePx, hatY)
      .setDisplaySize(hatPx, hatPx)
      .setFlipX(flipX)
      .setAngle(facing * HAT_TILT_DEG)
      .setAlpha(alpha);
  }
}
