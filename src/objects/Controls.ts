// Reads the arrows/WASD, the touch joystick (floating, on its half of the screen), a finger dragging
// the ghost, and mouse drags: one input vector per tick.
import Phaser from 'phaser';
import { STICK_RADIUS_PX } from '../logic/config';
import { followBase, stickVector, touchMode } from '../logic/stick';
import { keyVector, splitDrag } from '../logic/ticker';
import type { MutableVec, Vec } from '../logic/vec';

/** The touch joystick, in screen px, for drawing. */
export interface StickView {
  active: boolean;
  readonly base: MutableVec;
  readonly knob: MutableVec;
}

type Direction = 'up' | 'down' | 'left' | 'right';

/** Where the player's ghost is on screen, and its drawn radius, in px; null when it isn't shown. */
export type GhostAt = () => { readonly x: number; readonly y: number; readonly radiusPx: number } | null;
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
  /** A finger steers the joystick (a mouse drags the dot instead: it doesn't hide the view). */
  readonly stick: StickView = { active: false, base: { x: 0, y: 0 }, knob: { x: 0, y: 0 } };
  private readonly scene: Phaser.Scene;

  // The input and keyboard plugins drop these listeners and keys when the scene shuts down.
  constructor(
    scene: Phaser.Scene,
    /** The joystick sits on the right (Settings: "Joystick on right"); else on the left. */
    private readonly stickOnRight = false,
    /** The ghost, which a finger can drag. */
    private readonly ghostAt: GhostAt = () => null,
  ) {
    this.scene = scene;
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
    const { stick } = this;
    const inputs =
      dx !== 0 || dy !== 0
        ? Array<Vec>(ticks).fill(keyVector(dx, dy))
        : stick.active
          ? Array<Vec>(ticks).fill(stickVector({ x: stick.knob.x - stick.base.x, y: stick.knob.y - stick.base.y }, STICK_RADIUS_PX))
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

  private onDown(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    // A press on a button (the pause button) is not a move.
    if (this.pointerId !== null || over.length > 0) return;
    const { width, height } = this.scene.scale;
    // A finger on the ghost drags it (as a mouse does); elsewhere on the stick's half it starts the
    // stick; on the other half (the power button's) it does nothing.
    const ghost = this.ghostAt();
    const mode = pointer.wasTouch ? touchMode(pointer, width, this.stickOnRight, ghost, ghost?.radiusPx ?? 0) : 'drag';
    if (mode === null) return;
    this.pointerId = pointer.id;
    this.released = false;
    this.lastX = pointer.x;
    this.lastY = pointer.y;
    if (mode === 'stick') {
      // The base appears under the thumb, kept whole on the screen.
      const r = STICK_RADIUS_PX;
      this.stick.active = true;
      this.stick.base.x = Phaser.Math.Clamp(pointer.x, r, Math.max(r, width - r));
      this.stick.base.y = Phaser.Math.Clamp(pointer.y, r, Math.max(r, height - r));
      this.stick.knob.x = pointer.x;
      this.stick.knob.y = pointer.y;
    }
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.pointerId) return;
    // The release can get lost, for example when the window loses focus mid-drag.
    if (!pointer.isDown) {
      this.onUp(pointer);
      return;
    }
    if (this.stick.active) {
      const base = followBase(this.stick.base, pointer, STICK_RADIUS_PX);
      this.stick.base.x = base.x;
      this.stick.base.y = base.y;
      this.stick.knob.x = pointer.x;
      this.stick.knob.y = pointer.y;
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
    if (this.stick.active) {
      this.stick.active = false;
      return;
    }
    // Keep what no tick has used yet, or a quick flick loses its end on fast screens.
    this.released = true;
  }
}
