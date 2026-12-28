// Boot: makes the code-drawn textures, then starts the game.
import Phaser from 'phaser';
import { makeTextures } from '../objects/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    makeTextures(this);
    this.scene.start('Play');
  }
}
