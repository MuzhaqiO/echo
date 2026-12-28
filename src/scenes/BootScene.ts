// Boot: makes any code-drawn textures, then starts the game.
import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Play');
  }
}
