// HUD band (round and echoes) and the centre banner for round start, clear and death.
import Phaser from 'phaser';
import { HUD_BAND_PX } from '../logic/config';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
const STROKE = '#1b1530';
const MARGIN_PX = 16;

export class Hud {
  private readonly round: Phaser.GameObjects.Text;
  private readonly echoes: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;
  private width = 0;
  private height = 0;
  // Last values shown: Text redraws its canvas on every change, so only change it when needed.
  private shownRound = -1;
  private shownEchoes = '';

  constructor(scene: Phaser.Scene) {
    const band = { fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffffff', stroke: STROKE, strokeThickness: 5 };
    this.round = scene.add.text(0, 0, '', band).setOrigin(0, 0.5).setDepth(10);
    this.echoes = scene.add.text(0, 0, '', band).setOrigin(1, 0.5).setDepth(10);
    this.title = scene.add
      .text(0, 0, '', { ...band, fontSize: '44px', strokeThickness: 8, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(10);
    this.subtitle = scene.add
      .text(0, 0, '', { ...band, fontSize: '22px', strokeThickness: 5, align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(10);
    this.hideBanner();
  }

  layout(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.round.setPosition(MARGIN_PX, HUD_BAND_PX / 2);
    this.echoes.setPosition(width - MARGIN_PX, HUD_BAND_PX / 2);
    // A third of the way down the play area, clear of the player, who starts in the middle.
    const middle = HUD_BAND_PX + (height - HUD_BAND_PX) * 0.3;
    this.title.setPosition(width / 2, middle - 4).setWordWrapWidth(width - 2 * MARGIN_PX);
    this.subtitle.setPosition(width / 2, middle + 4).setWordWrapWidth(width - 2 * MARGIN_PX);
  }

  /** Ghosts so far this round, and the number to survive. */
  show(round: number, ghosts: number, goal: number): void {
    if (round !== this.shownRound) {
      this.shownRound = round;
      this.round.setText(`Round ${round}`);
    }
    const echoes = `Echoes ${ghosts} / ${goal}`;
    if (echoes !== this.shownEchoes) {
      this.shownEchoes = echoes;
      this.echoes.setText(echoes);
    }
  }

  banner(title: string, subtitle: string): void {
    // Narrow phone screens get a smaller title.
    this.title.setFontSize(this.width < 480 ? '34px' : '44px');
    this.title.setText(title).setVisible(true);
    this.subtitle.setText(subtitle).setVisible(subtitle !== '');
    this.layout(this.width, this.height);
  }

  hideBanner(): void {
    this.title.setVisible(false);
    this.subtitle.setVisible(false);
  }
}
