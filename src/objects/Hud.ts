// HUD band (round and echoes), the coin and shield counters, and the centre banner for round start, clear and death.
import { textPx } from './access';
import Phaser from 'phaser';
import { HUD_BAND_PX } from '../logic/config';
import { COIN_TEXTURE, SHIELD_TEXTURE, SPARK_TEXTURE } from './textures';

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const STROKE = '#1b1530';
const MARGIN_PX = 16;
const ICON_PX = 26;
/** Star icons on the clear banner, in px, and the delay between their pops in ms. */
const STAR_PX = 54;
/** Room above the stars for their time labels. */
const STAR_LABEL_PX = 22;
const STAR_POP_MS = 220;
/** Space kept free at the bottom of the screen, under the banner's buttons. */
const BOTTOM_PX = 8;
/** Under this height the banner is compact: a smaller title and its lines joined into one. */
export const COMPACT_HEIGHT_PX = 360;
const UNEARNED_STAR_ALPHA = 0.25;

export class Hud {
  private readonly round: Phaser.GameObjects.Text;
  private readonly echoes: Phaser.GameObjects.Text;
  private readonly coinIcon: Phaser.GameObjects.Image;
  private readonly coins: Phaser.GameObjects.Text;
  private readonly shieldIcon: Phaser.GameObjects.Image;
  private readonly shields: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;
  private readonly stars: Phaser.GameObjects.Image[];
  private readonly starLabels: Phaser.GameObjects.Text[];
  /** The stars show their time labels (and sit lower to make room). */
  private labelled = false;
  private width = 0;
  private height = 0;
  // Last values shown: Text redraws its canvas on every change, so only change it when needed.
  private shownRound = '';
  private shownEchoes = '';
  private shownCoins = -1;
  private shownShields = -1;
  private starsY = 0;
  /** Px the buttons need under the row (PlayScene sets it): the banner moves up to leave them room. */
  private roomBelow = 0;

  constructor(private readonly scene: Phaser.Scene) {
    const band = { fontFamily: FONT, fontSize: `${textPx(24)}px`, fontStyle: 'bold', color: '#ffffff', stroke: STROKE, strokeThickness: 5 };
    const small = { ...band, fontSize: `${textPx(20)}px`, strokeThickness: 4 };
    this.round = scene.add.text(0, 0, '', band).setOrigin(0, 0.5).setDepth(10);
    this.echoes = scene.add.text(0, 0, '', band).setOrigin(1, 0.5).setDepth(10);
    this.coinIcon = scene.add.image(0, 0, COIN_TEXTURE).setDisplaySize(ICON_PX, ICON_PX).setDepth(10);
    this.coins = scene.add.text(0, 0, '', small).setOrigin(0, 0.5).setDepth(10);
    this.shieldIcon = scene.add.image(0, 0, SHIELD_TEXTURE).setDisplaySize(ICON_PX, ICON_PX).setDepth(10);
    this.shields = scene.add.text(0, 0, '', small).setOrigin(0, 0.5).setDepth(10);
    this.title = scene.add
      .text(0, 0, '', { ...band, fontSize: `${textPx(44)}px`, strokeThickness: 8, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(10);
    this.subtitle = scene.add
      .text(0, 0, '', { ...band, fontSize: `${textPx(22)}px`, strokeThickness: 5, align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(10);
    this.stars = [0, 1, 2].map(() => scene.add.image(0, 0, SPARK_TEXTURE).setDepth(10).setVisible(false));
    this.starLabels = [0, 1, 2].map(() =>
      scene.add.text(0, 0, '', { ...band, fontSize: `${textPx(16)}px`, strokeThickness: 4, align: 'center' }).setOrigin(0.5, 1).setDepth(10).setVisible(false),
    );
    this.hideBanner();
  }

  layout(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.round.setPosition(MARGIN_PX, HUD_BAND_PX / 2);
    this.echoes.setPosition(width - MARGIN_PX, HUD_BAND_PX / 2);
    // Top-left corner below the band: the round arena leaves it free.
    const iconX = MARGIN_PX + ICON_PX / 2;
    const coinY = HUD_BAND_PX + 6 + ICON_PX / 2;
    const shieldY = coinY + ICON_PX + 8;
    this.coinIcon.setPosition(iconX, coinY);
    this.coins.setPosition(iconX + ICON_PX / 2 + 6, coinY);
    this.shieldIcon.setPosition(iconX, shieldY);
    this.shields.setPosition(iconX + ICON_PX / 2 + 6, shieldY);
    this.title.setWordWrapWidth(width - 2 * MARGIN_PX);
    this.subtitle.setWordWrapWidth(width - 2 * MARGIN_PX);
    // A third of the way down the play area, clear of the player, who starts in the middle; higher
    // when the buttons under it would not fit (a phone held sideways with the browser's bars showing),
    // up to the top band's free middle.
    const natural = HUD_BAND_PX + (height - HUD_BAND_PX) * 0.3;
    const overflow = this.rowAt(natural) + this.roomBelow - (height - BOTTOM_PX);
    const middle = overflow > 0 ? Math.max(this.title.height + 4, natural - overflow) : natural;
    this.title.setPosition(width / 2, middle - 4);
    this.subtitle.setPosition(width / 2, middle + 4);
    this.starsY = this.starsAt(middle);
    this.placeStars();
  }

  private starsAt(middle: number): number {
    const subtitle = this.subtitle.visible ? this.subtitle.height : 0;
    return middle + 4 + subtitle + STAR_PX * 0.7;
  }

  private rowAt(middle: number): number {
    return this.starsAt(middle) + (this.labelled ? STAR_LABEL_PX : 0);
  }

  /** The buttons need `px` under the row: the banner moves up if they would not fit. */
  setRoomBelow(px: number): void {
    if (px === this.roomBelow) return;
    this.roomBelow = px;
    this.layout(this.width, this.height);
  }

  /** The stars in a row, spread wider and lower with their labels above. */
  private placeStars(): void {
    const labelled = this.labelled;
    const y = this.rowY;
    const gap = STAR_PX * (labelled ? 1.75 : 1.15);
    this.stars.forEach((star, i) => star.setPosition(this.width / 2 + (i - 1) * gap, y));
    this.starLabels.forEach((label, i) => label.setPosition(this.width / 2 + (i - 1) * gap, y - STAR_PX / 2 - 2));
  }

  /** Screen y of the row under the banner, where the stars and buttons go. */
  get rowY(): number {
    return this.starsY + (this.labelled ? STAR_LABEL_PX : 0);
  }

  /** Round label (or another mode's label), and the echoes so far against the goal. */
  show(label: string, echoes: string): void {
    if (label !== this.shownRound) {
      this.shownRound = label;
      this.round.setText(label);
    }
    if (echoes !== this.shownEchoes) {
      this.shownEchoes = echoes;
      this.echoes.setText(echoes);
    }
  }

  wallet(coins: number, shields: number): void {
    if (coins !== this.shownCoins) {
      this.shownCoins = coins;
      this.coins.setText(String(coins));
    }
    if (shields !== this.shownShields) {
      this.shownShields = shields;
      this.shields.setText(String(shields));
    }
  }

  banner(title: string, subtitle: string): void {
    // Narrow phone screens get a smaller title; short ones (sideways, browser bars showing) a
    // smaller one still, and the lines under it on one line, so the buttons fit below.
    const compact = this.height < COMPACT_HEIGHT_PX;
    this.title.setFontSize(`${textPx(compact ? 32 : this.width < 480 ? 34 : 44)}px`);
    this.title.setText(title).setVisible(true);
    this.subtitle.setText(compact ? subtitle.replace(/\n/g, '  ·  ') : subtitle).setVisible(subtitle !== '');
    this.hideStars();
    this.roomBelow = 0;
    this.layout(this.width, this.height);
  }

  /**
   * Shows 3 stars under the banner; the earned ones pop in one after another. `labels`, if given,
   * go above them: what each star took (earned ones bright, the rest dim).
   */
  showStars(earned: number, labels: readonly string[] = []): void {
    this.labelled = labels.length > 0;
    this.layout(this.width, this.height);
    this.starLabels.forEach((label, i) => {
      label.setText(labels[i] ?? '').setVisible(this.labelled);
      label.setColor(i < earned ? '#ffe36b' : '#ffffff').setAlpha(i < earned ? 1 : 0.75);
    });
    this.stars.forEach((star, i) => {
      this.scene.tweens.killTweensOf(star);
      star.setVisible(true).setDisplaySize(STAR_PX, STAR_PX);
      const full = star.scale;
      if (i >= earned) {
        star.setAlpha(UNEARNED_STAR_ALPHA);
        return;
      }
      star.setAlpha(1).setScale(0);
      this.scene.tweens.add({ targets: star, scale: full, ease: 'Back.easeOut', duration: 260, delay: 120 + i * STAR_POP_MS });
    });
  }

  hideBanner(): void {
    this.title.setVisible(false);
    this.subtitle.setVisible(false);
    this.hideStars();
  }

  private hideStars(): void {
    this.labelled = false;
    for (const label of this.starLabels) label.setVisible(false);
    for (const star of this.stars) {
      this.scene.tweens.killTweensOf(star);
      star.setVisible(false);
    }
  }
}
