// Menu: continue the rounds, pick a round, open the shop, toggle sound. Panels open over the field.
import Phaser from 'phaser';
import { MAX_SHIELDS, SHIELD_PRICE } from '../logic/config';
import { canPlayScored, currentStreak, formatWait, msUntilUtcMidnight } from '../logic/daily';
import { dayKey } from '../logic/seed';
import { isUnlocked, nextUnplayedRound, starsOf, totalStars } from '../logic/progress';
import { buyShield } from '../logic/shop';
import { Backdrop, themeFor } from '../objects/Backdrop';
import { Button } from '../objects/Button';
import { FONT, STROKE } from '../objects/Hud';
import { COIN_TEXTURE, PLAYER_TEXTURE, GHOST_TEXTURE, SHIELD_TEXTURE, SPARK_TEXTURE } from '../objects/textures';
import { storage, type SaveStore } from '../storage';
import type { PlayData } from './PlayScene';

type Panel = 'none' | 'rounds' | 'shop';

const TEXT = { fontFamily: FONT, fontStyle: 'bold', color: '#ffffff', stroke: STROKE } as const;
const PANEL_COLOR = 0x2b2140;
const ICON_PX = 26;
const TILE_PX = 62;
const TILE_GAP_PX = 10;
const ROWS = 4;

export class MenuScene extends Phaser.Scene {
  private store!: SaveStore; // set in create()
  private backdrop!: Backdrop;
  private title!: Phaser.GameObjects.Text;
  private player!: Phaser.GameObjects.Image;
  private ghost!: Phaser.GameObjects.Image;
  private coins!: Phaser.GameObjects.Text;
  private shields!: Phaser.GameObjects.Text;
  private stars!: Phaser.GameObjects.Text;
  private coinIcon!: Phaser.GameObjects.Image;
  private shieldIcon!: Phaser.GameObjects.Image;
  private starIcon!: Phaser.GameObjects.Image;
  private play!: Button;
  private rounds!: Button;
  private shop!: Button;
  private daily!: Button;
  private soundToggle!: Button;
  private panel: Panel = 'none';
  /** Everything of the open panel, destroyed when it closes or the screen resizes. */
  private panelObjects: Phaser.GameObjects.GameObject[] = [];
  private page = 0;
  private shopMessage = '';

  constructor() {
    super('Menu');
  }

  create(): void {
    this.store = storage();
    this.panel = 'none';
    this.panelObjects = [];
    this.backdrop = new Backdrop(this);
    this.title = this.add.text(0, 0, 'Echo', { ...TEXT, fontSize: '76px', strokeThickness: 10 }).setOrigin(0.5);
    this.player = this.add.image(0, 0, PLAYER_TEXTURE);
    this.ghost = this.add.image(0, 0, GHOST_TEXTURE).setAlpha(0.85).setFlipX(true);
    const small = { ...TEXT, fontSize: '20px', strokeThickness: 4 };
    this.coinIcon = this.add.image(0, 0, COIN_TEXTURE).setDisplaySize(ICON_PX, ICON_PX);
    this.coins = this.add.text(0, 0, '', small).setOrigin(0, 0.5);
    this.shieldIcon = this.add.image(0, 0, SHIELD_TEXTURE).setDisplaySize(ICON_PX, ICON_PX);
    this.shields = this.add.text(0, 0, '', small).setOrigin(0, 0.5);
    this.starIcon = this.add.image(0, 0, SPARK_TEXTURE).setDisplaySize(ICON_PX + 8, ICON_PX + 8);
    this.stars = this.add.text(0, 0, '', small).setOrigin(0, 0.5);

    this.play = new Button(this, '', { width: 270, height: 74, color: 0xff7a59, fontPx: 30 }, () => this.startPlay());
    this.rounds = new Button(this, 'Rounds', { width: 130, height: 58, color: 0x4caf50 }, () => this.open('rounds'));
    this.shop = new Button(this, 'Shop', { width: 130, height: 58, color: 0x3d8bff }, () => this.open('shop'));
    this.daily = new Button(this, '', { width: 270, height: 58, color: 0x9c5bd6, fontPx: 20 }, () =>
      this.scene.start('Play', { mode: 'daily' } satisfies PlayData),
    );
    this.soundToggle = new Button(this, '', { width: 120, height: 40, color: 0x6b5ca5, fontPx: 18 }, () => this.toggleSound());

    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.onKey, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this));

    this.refresh();
    this.layout(this.scale.width, this.scale.height);
    window.__GAME_READY__ = true;
  }

  override update(time: number): void {
    // The title ghosts float; drawing only.
    const bob = Math.sin(time * 0.003) * 6;
    this.player.setY(this.title.y + bob);
    this.ghost.setY(this.title.y - bob);
    // The wait for the next daily counts down (setLabel only redraws on a change).
    this.daily.setLabel(this.dailyLabel());
  }

  private dailyLabel(): string {
    const now = new Date();
    const today = dayKey(now);
    const { daily } = this.store.save;
    const streak = currentStreak(daily, today);
    if (canPlayScored(daily, today)) return streak > 0 ? `Daily  ·  streak ${streak}` : 'Daily challenge';
    return `Daily done  ·  next in ${formatWait(msUntilUtcMidnight(now))}`;
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.layout(size.width, size.height);
  }

  private onKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (event.code === 'Escape' && this.panel !== 'none') this.open('none');
    else if (event.code === 'Enter' && this.panel === 'none') this.startPlay();
  }

  private startPlay(round?: number): void {
    const data: PlayData = round === undefined ? {} : { round };
    this.scene.start('Play', data);
  }

  private toggleSound(): void {
    this.store.update((save) => ({ ...save, settings: { ...save.settings, sound: !save.settings.sound } }));
    this.refresh();
  }

  /** Texts that follow the save. */
  private refresh(): void {
    const { progress, settings } = this.store.save;
    const next = nextUnplayedRound(progress);
    this.play.setLabel(`Play  ·  Round ${next}`);
    this.coins.setText(String(progress.coins));
    this.shields.setText(String(progress.shields));
    this.stars.setText(String(totalStars(progress)));
    this.soundToggle.setLabel(settings.sound ? 'Sound: on' : 'Sound: off');
    this.daily.setLabel(this.dailyLabel());
    window.__GAME_STATE__ = {
      scene: 'Menu',
      nextRound: next,
      coins: progress.coins,
      shields: progress.shields,
      stars: totalStars(progress),
      panel: this.panel,
    };
  }

  private layout(width: number, height: number): void {
    // The field of the round "Play" continues at, with the clearing as the menu's stage.
    // Narrow screens put the title under the wallet and the sound button.
    const narrow = width < 520;
    const titleY = narrow ? 142 : 68;
    const top = narrow ? 196 : 120;
    const bottom = height - 16;
    const r = Math.max(60, Math.min(width * 0.46, (bottom - top) / 2));
    const cx = width / 2;
    const cy = top + (bottom - top) / 2;
    this.backdrop.show(nextUnplayedRound(this.store.save.progress), 0);
    this.backdrop.layout({ width, height, cx, cy, r });

    this.title.setFontSize(narrow ? '60px' : '76px').setPosition(cx, titleY);
    const ghostPx = 64;
    this.player.setDisplaySize(ghostPx, ghostPx).setPosition(cx - this.title.width / 2 - 44, titleY);
    this.ghost.setDisplaySize(ghostPx, ghostPx).setPosition(cx + this.title.width / 2 + 44, titleY);

    const iconX = 16 + ICON_PX / 2;
    this.coinIcon.setPosition(iconX, 24);
    this.coins.setPosition(iconX + ICON_PX / 2 + 6, 24);
    this.shieldIcon.setPosition(iconX, 58);
    this.shields.setPosition(iconX + ICON_PX / 2 + 6, 58);
    this.starIcon.setPosition(iconX, 92);
    this.stars.setPosition(iconX + ICON_PX / 2 + 6, 92);
    this.soundToggle.setPosition(width - 16 - 60, 30);

    this.play.setPosition(cx, cy - 80);
    this.rounds.setPosition(cx - 72, cy);
    this.shop.setPosition(cx + 72, cy);
    this.daily.setPosition(cx, cy + 74);
    // Panels are built for one screen size.
    if (this.panel !== 'none') this.open(this.panel);
  }

  /** Shows a panel over the menu, or closes it ('none'). */
  private open(panel: Panel): void {
    for (const object of this.panelObjects) object.destroy();
    this.panelObjects = [];
    if (panel === 'rounds' && this.panel !== 'rounds') {
      // Open at the page of the next round to play.
      this.page = Math.floor((nextUnplayedRound(this.store.save.progress) - 1) / this.perPage());
    }
    if (panel === 'shop' && this.panel !== 'shop') this.shopMessage = '';
    this.panel = panel;
    const menu = [this.play, this.rounds, this.shop, this.daily];
    for (const button of menu) button.setVisible(panel === 'none');
    if (panel === 'rounds') this.buildRounds();
    else if (panel === 'shop') this.buildShop();
    this.refresh();
  }

  private columns(): number {
    return this.scale.width < 480 ? 4 : 5;
  }

  private perPage(): number {
    return this.columns() * ROWS;
  }

  /** A dark panel that swallows taps, with a title and a Back button; returns its top y. */
  private frame(title: string, panelHeight: number): { top: number; bottom: number } {
    const { width, height } = this.scale;
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.35).setInteractive();
    const panelWidth = Math.min(width - 24, 440);
    const top = Math.max(110, (height - panelHeight) / 2);
    const g = this.add.graphics();
    g.fillStyle(PANEL_COLOR, 0.92).fillRoundedRect(width / 2 - panelWidth / 2, top, panelWidth, panelHeight, 18);
    g.lineStyle(3, 0xffffff, 0.8).strokeRoundedRect(width / 2 - panelWidth / 2, top, panelWidth, panelHeight, 18);
    const label = this.add.text(width / 2, top + 30, title, { ...TEXT, fontSize: '30px', strokeThickness: 6 }).setOrigin(0.5);
    const back = new Button(this, 'Back', { width: 120, height: 48, color: 0x6b5ca5, fontPx: 20 }, () => this.open('none'));
    back.setPosition(width / 2, top + panelHeight - 36);
    this.panelObjects.push(dim, g, label, back);
    return { top, bottom: top + panelHeight };
  }

  private buildRounds(): void {
    const { progress } = this.store.save;
    const columns = this.columns();
    const gridWidth = columns * TILE_PX + (columns - 1) * TILE_GAP_PX;
    const gridHeight = ROWS * TILE_PX + (ROWS - 1) * TILE_GAP_PX;
    const { top } = this.frame('Rounds', gridHeight + 190);
    const left = this.scale.width / 2 - gridWidth / 2 + TILE_PX / 2;
    const first = this.page * this.perPage() + 1;
    for (let i = 0; i < this.perPage(); i++) {
      const round = first + i;
      const unlocked = isUnlocked(progress, round);
      const tile = new Button(
        this,
        String(round),
        { width: TILE_PX, height: TILE_PX, color: themeFor(round).base, fontPx: 24, labelY: -8 },
        () => this.startPlay(round),
      ).setEnabled(unlocked);
      tile.setPosition(left + (i % columns) * (TILE_PX + TILE_GAP_PX), top + 90 + Math.floor(i / columns) * (TILE_PX + TILE_GAP_PX));
      const earned = starsOf(progress, round);
      for (let s = 0; s < 3; s++) {
        const star = this.add.image((s - 1) * 15, 17, SPARK_TEXTURE).setDisplaySize(20, 20).setAlpha(s < earned ? 1 : 0.25);
        tile.add(star);
      }
      this.panelObjects.push(tile);
    }
    // Pages: back to page 1, on to the page after the next unplayed round.
    const lastPage = Math.floor((nextUnplayedRound(progress) - 1) / this.perPage());
    const arrowY = top + 90 + gridHeight + 8;
    const prev = new Button(this, '<', { width: 52, height: 44, color: 0x4caf50 }, () => this.turn(-1)).setEnabled(this.page > 0);
    const next = new Button(this, '>', { width: 52, height: 44, color: 0x4caf50 }, () => this.turn(1)).setEnabled(this.page < lastPage);
    prev.setPosition(this.scale.width / 2 - gridWidth / 2 + 26, arrowY);
    next.setPosition(this.scale.width / 2 + gridWidth / 2 - 26, arrowY);
    const label = this.add
      .text(this.scale.width / 2, arrowY, `${first}–${first + this.perPage() - 1}`, { ...TEXT, fontSize: '18px', strokeThickness: 4 })
      .setOrigin(0.5);
    this.panelObjects.push(prev, next, label);
  }

  private turn(by: number): void {
    this.page = Math.max(0, this.page + by);
    this.open('rounds');
  }

  private buildShop(): void {
    const { progress } = this.store.save;
    const { width } = this.scale;
    const { top } = this.frame('Shop', 300);
    const rowY = top + 100;
    const panelLeft = width / 2 - Math.min(width - 24, 440) / 2;
    const textX = panelLeft + 76;
    const icon = this.add.image(panelLeft + 40, rowY, SHIELD_TEXTURE).setDisplaySize(52, 52);
    const name = this.add
      .text(textX, rowY - 14, `Shield  (${progress.shields} / ${MAX_SHIELDS})`, { ...TEXT, fontSize: '20px', strokeThickness: 4 })
      .setOrigin(0, 0.5);
    const about = this.add
      .text(textX, rowY + 12, 'Revive on the spot, keep your echoes', {
        ...TEXT,
        fontSize: '14px',
        fontStyle: 'normal',
        strokeThickness: 3,
        wordWrap: { width: width / 2 + Math.min(width - 24, 440) / 2 - textX - 12 },
      })
      .setOrigin(0, 0);
    const buy = new Button(this, `Buy  ${SHIELD_PRICE}`, { width: 150, height: 50, color: 0xffb020, fontPx: 20 }, () => this.buyShield());
    buy.setPosition(width / 2, rowY + 70);
    buy.add(this.add.image(52, -2, COIN_TEXTURE).setDisplaySize(20, 20));
    const message = this.add
      .text(width / 2, rowY + 120, this.shopMessage, { ...TEXT, fontSize: '16px', strokeThickness: 3, color: '#ffe36b' })
      .setOrigin(0.5);
    this.panelObjects.push(icon, name, about, buy, message);
  }

  private buyShield(): void {
    const result = buyShield(this.store.save.progress);
    if (result.ok) {
      this.store.update((save) => ({ ...save, progress: result.progress }));
      this.shopMessage = 'Shield bought!';
    } else {
      this.shopMessage = result.reason === 'full' ? `You can hold ${MAX_SHIELDS} shields` : 'Not enough coins: clear rounds to earn more';
    }
    this.open('shop');
  }
}
