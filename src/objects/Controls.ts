// Reads the first finger (or mouse) drag and the arrows/WASD, one input vector per tick.
import Phaser from 'phaser';
import { keyVector, splitDrag } from '../logic/ticker';
import type { Vec } from '../logic/vec';

type Direction = 'up' | 'down' | 'left' | 'right';
type Keys = Record<Direction, Phaser.Input.Keyboard.Key>;

export class Controls {
  private pointerId: number | null = null;
  private lastX = 0;
  private lastY = 0;
  /** Finger motion in px that no tick has used yet. */
  private motionX = 0;
  private motionY = 0;
  /** The finger lifted, so the motion left over belongs to one last tick. */
  private released = false;
  private readonly keySets: Keys[] = [];

  // The input and keyboard plugins drop these listeners and keys when the scene shuts down.
  constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    if (keyboard) {
      this.keySets.push(
        keyboard.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' }) as Keys,
        keyboard.addKeys({ up: 'W', down: 'S', left: 'A', right: 'D' }) as Keys,
      );
    }
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }

  /** Input vectors for the ticks of this frame. Held keys win over a drag. */
  take(ticks: number, arenaRadiusPx: number): Vec[] {
    // No tick this frame: keep the motion for the next one.
    if (ticks === 0) return [];
    const dx = Number(this.held('right')) - Number(this.held('left'));
    const dy = Number(this.held('down')) - Number(this.held('up'));
    const inputs =
      dx !== 0 || dy !== 0
        ? Array<Vec>(ticks).fill(keyVector(dx, dy))
        : splitDrag({ x: this.motionX, y: this.motionY }, ticks, arenaRadiusPx, this.released);
    this.discard();
    return inputs;
  }

  private held(direction: Direction): boolean {
    return this.keySets.some((keys) => keys[direction].isDown);
  }

  /** Drops the motion no tick has used, for example while a banner shows. */
  discard(): void {
    this.motionX = 0;
    this.motionY = 0;
    this.released = false;
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId !== null) return;
    this.pointerId = pointer.id;
    this.released = false;
    this.lastX = pointer.x;
    this.lastY = pointer.y;
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.pointerId) return;
    // The release can get lost, for example when the window loses focus mid-drag.
    if (!pointer.isDown) {
      this.onUp(pointer);
      return;
    }
    this.motionX += pointer.x - this.lastX;
    this.motionY += pointer.y - this.lastY;
    this.lastX = pointer.x;
    this.lastY = pointer.y;
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.pointerId) return;
    this.pointerId = null;
    // Keep what no tick has used yet, or a quick flick loses its end on fast screens.
    this.released = true;
  }
}
