// Play: placeholder scene. Draws a title and counts taps through the pure logic module.
import Phaser from 'phaser';
import { addPoints, newScore } from '../logic/score';

export class PlayScene extends Phaser.Scene {
  private score = newScore();
  private label?: Phaser.GameObjects.Text;

  constructor() {
    super('Play');
  }

  create(): void {
    const { width, height } = this.scale;
    this.label = this.add
      .text(width / 2, height / 2, '', { fontFamily: 'system-ui, sans-serif', fontSize: '32px', color: '#e8ecff', align: 'center' })
      .setOrigin(0.5);
    this.render();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      this.score = addPoints(this.score, 1);
      this.render();
    });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    });

    window.__GAME_READY__ = true;
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.label?.setPosition(size.width / 2, size.height / 2);
  }

  private render(): void {
    this.label?.setText(`Echo\nTaps: ${this.score.points}`);
    window.__GAME_STATE__ = { points: this.score.points };
  }
}
