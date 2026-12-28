// Boot: makes the code-drawn textures, then opens the Menu (or Play, for `?round=N` on the dev server).
import Phaser from 'phaser';
import { makeTextures } from '../objects/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    makeTextures(this);
    const testRound = import.meta.env.DEV && new URLSearchParams(window.location.search).has('round');
    this.scene.start(testRound ? 'Play' : 'Menu');
  }
}
