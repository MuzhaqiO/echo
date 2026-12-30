// Menu: continue the rounds, pick a round, open the shop, change settings. Panels open over the field.
import { setAccess } from '../objects/access';
import { markSeen, nextHint } from '../logic/tutorial';
import { DIFFICULTIES, MODIFIERS, toggleModifier, type Difficulty, type Modifier } from '../logic/endless';
import Phaser from 'phaser';
import type { Boss } from '../logic/boss';
import { msUntilNextWeek, weeklyBest, weeklySetup } from '../logic/weekly';
import { chapterOf, chapterRounds, chapterStars, claimChapters } from '../logic/chapters';
import { CHAPTER_REWARD, CHAPTER_ROUNDS, CHARGE_PRICE, MAX_CHARGES, MAX_SHIELDS, MODIFIER_COIN_PERCENT, POWER_MAX_LEVEL, SHIELD_PRICE, TICKS_PER_SECOND } from '../logic/config';
import { POWERS, powerTicks, type Power } from '../logic/powers';
import { canPlayScored, currentStreak, formatWait, msUntilUtcMidnight } from '../logic/daily';
import { dayKey, weekKey } from '../logic/seed';
import { isUnlocked, nextUnplayedRound, starsOf, totalStars } from '../logic/progress';
import { badgeReward, buyCosmetic, COSMETICS, equip, isOwned, takeOff, type Cosmetic, type CosmeticKind } from '../logic/cosmetics';
import { drawTrailPreview } from '../objects/trails';
import { buyCharge, buyShield, buyUpgrade, upgradePrice } from '../logic/shop';
import type { Progress } from '../logic/progress';
import { Backdrop, themeFor } from '../objects/Backdrop';
import { Button } from '../objects/Button';
import { FONT, STROKE } from '../objects/Hud';
import { Music } from '../objects/Music';
import { PlayerLook } from '../objects/PlayerLook';
import { Sfx } from '../objects/Sfx';
import { COIN_TEXTURE, echoTexture, GHOST_TEXTURE, PLAYER_TEXTURE, SHIELD_TEXTURE, SPARK_TEXTURE } from '../objects/textures';
import { badgeProgress, BADGES } from '../logic/achievements';
import { favouritePower, formatPlayTime } from '../logic/stats';
import { POWER_COLORS, POWER_NAMES } from '../objects/PowerButton';
import { findMission, missionsOn, progressText, type MissionState } from '../logic/missions';
import { resetProgress, stepMusicVolume } from '../logic/save';
import { storage, type SaveStore } from '../storage';
import type { PlayData } from './PlayScene';
import { cleanName, displayName, guestName, isWelcomed, profileSummary } from '../logic/account';
import { nameField } from '../objects/NameField';
import { accountSync } from '../online/account';
import { ACCOUNT_EVENT } from '../online/events';

type Panel = 'none' | 'rounds' | 'shop' | 'settings' | 'missions' | 'stats' | 'badges' | 'endless' | 'weekly' | 'help' | 'welcome' | 'profile';
/** What the menu starts with. */
interface MenuData {
  readonly panel?: Panel;
}

type Toggle = 'sound' | 'music' | 'vibration' | 'colourBlind' | 'reducedMotion' | 'bigText' | 'leftHanded';
/** A first tap on Reset arms it for this long. */
const RESET_ARMED_MS = 3_000;
type ShopTab = 'shields' | 'powers' | CosmeticKind;

const TEXT = { fontFamily: FONT, fontStyle: 'bold', color: '#ffffff', stroke: STROKE } as const;
const PANEL_COLOR = 0x2b2140;
const ICON_PX = 26;
const TILE_PX = 62;
const TILE_GAP_PX = 10;
const TITLE_GHOST_PX = 64;
const SHOP_TILE_W = 120;
const SHOP_TILE_H = 104;
const SHOP_GAP_PX = 10;

/** Shop powers tab: the height of a power's row. */
const POWER_ROW_PX = 54;

/** The Rounds / Endless / Shop row: each button's width. */
const ROW3_PX = 100;
/** The How to play button (?), at the end of the Missions and Badges row. */
const HELP_PX = 50;
/** Wide screens shorter than this get the compact menu (smaller title, fitted buttons). */
const MENU_SHORT_PX = 440;
/** The menu's button stack, Play's top to the last row's bottom, at full size. */
const MENU_STACK_PX = 147 + 135;
type HelpIcon = 'player' | 'star' | 'echo' | 'clock' | 'hunter' | 'power' | 'shield' | 'coin' | 'pad' | 'mud' | 'portal' | 'bar' | 'ice' | 'wind';
/** Rows on each How to play page. */
const HELP_ROWS = 4;
const HELP_PAGES: readonly (readonly { readonly icon: HelpIcon; readonly text: string }[])[] = [
  [
    { icon: 'player', text: 'This is you. Drag it with a finger or the mouse, or steer with the joystick on your side or the arrow keys.' },
    { icon: 'star', text: 'Catch the star. Each catch starts a new loop.' },
    { icon: 'echo', text: 'Each loop leaves an echo that replays your path. Never touch an echo!' },
    { icon: 'clock', text: 'The ring round the field is your time. Clear the round by surviving its goal of echoes.' },
  ],
  [
    { icon: 'hunter', text: 'From a few echoes on, one dark echo hunts you. Keep moving.' },
    { icon: 'power', text: '5 stars in a row earn a superpower: tap its button or press Space.' },
    { icon: 'shield', text: 'A shield brings you back on the spot, echoes kept. Buy them or earn one every 5 rounds.' },
    { icon: 'coin', text: 'Coins buy shields, upgrades and looks. Pick up the coin on the field for 2 more.' },
  ],
  [
    { icon: 'pad', text: 'Pads push you the way their arrows point.' },
    { icon: 'mud', text: 'Mud slows you down.' },
    { icon: 'portal', text: 'Step in a portal to come out of its twin of the same colour.' },
    { icon: 'bar', text: "Spinning bars push you aside. They can't hurt you." },
  ],
  [
    { icon: 'ice', text: 'Ice: you slide a little.' },
    { icon: 'wind', text: 'Wind gives you a soft push. You can always walk against it.' },
    { icon: 'star', text: 'Stars: 1 for a clear, 2 and 3 for a fast one. The clear banner shows the times.' },
    { icon: 'echo', text: 'Stuck? Shields, superpowers and the Shop help. Every 10th round has a twist.' },
  ],
];

/** The Daily and Weekly buttons, side by side. */
const DAILY_PX = 182;
const WEEKLY_PX = 100;
const WEEKLY_TWIST_NAMES: Record<Boss, string> = {
  drift: 'the star drifts',
  shrink: 'the walls close in',
  rush: 'rushing echoes',
  dark: 'lights out',
  reverse: 'echoes in reverse',
};

/** "3d 5h", or the hours and minutes under a day. */
function formatDays(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : formatWait(ms);
}
const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const MODIFIER_NAMES: Record<Modifier, string> = { mirror: 'Mirror', dark: 'Lights out', rush: 'Rush' };
const MODIFIER_LINE = 'Mirror swaps left and right. Lights out: you see\nonly near you. Rush: echoes move 1.5x faster.';
const DIFFICULTY_LINES: Record<Difficulty, string> = {
  easy: '10 s a star · slow echoes · hunter at 8 · ½ coins',
  normal: '8 s a star · hunter at 5 · pads and mud',
  hard: '7 s a star · fast echoes · hunter at 3 · 1½ coins',
};

export class MenuScene extends Phaser.Scene {
  private store!: SaveStore; // set in create()
  private backdrop!: Backdrop;
  private title!: Phaser.GameObjects.Text;
  private player!: PlayerLook;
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
  private weekly!: Button;
  private endless!: Button;
  private settingsButton!: Button;
  private statsButton!: Button;
  private badgesButton!: Button;
  private helpButton!: Button;
  /** The How to play page shown, from 0. */
  private helpPage = 0;
  private badgePage = 0;
  /** The last panel frame's height, to fit it on short screens. */
  private panelHeight = 0;
  /** Where the name box goes on the open panel (centre and size, before fitPanel), or null. */
  private nameBox: { x: number; y: number; width: number; height: number } | null = null;
  /** A line under the welcome or profile panel's buttons. */
  private accountMessage = '';
  /** The profile's name is being edited. */
  private editingName = false;
  private profileButton!: Button;
  private missions!: Button;
  private sfx!: Sfx;
  private music!: Music;
  /** Scene time until which a second tap on Reset progress resets. */
  private resetArmedUntil = 0;
  private panel: Panel = 'none';
  /** A panel to open as the menu starts (Settings, after Bigger text restarts it). */
  private startPanel: Panel = 'none';
  /** Everything of the open panel, destroyed when it closes or the screen resizes. */
  private panelObjects: Phaser.GameObjects.GameObject[] = [];
  /** The chapter shown on the round select, from 0. */
  private page = 0;
  /** A chapter reward just paid, shown once in its header. */
  private chapterMessage = '';
  private titleGhostX = 0;
  private shopMessage = '';
  private shopTab: ShopTab = 'shields';

  constructor() {
    super('Menu');
  }

  init(data: MenuData): void {
    this.startPanel = data.panel ?? 'none';
  }

  create(): void {
    this.store = storage();
    setAccess(this.store.save.settings);
    this.panel = 'none';
    this.panelObjects = [];
    this.backdrop = new Backdrop(this);
    this.title = this.add.text(0, 0, 'Echo', { ...TEXT, fontSize: '76px', strokeThickness: 10 }).setOrigin(0.5);
    this.player = new PlayerLook(this, this.store.save.progress.equipped, 0);
    this.ghost = this.add.image(0, 0, GHOST_TEXTURE).setAlpha(0.85).setFlipX(true);
    const small = { ...TEXT, fontSize: '20px', strokeThickness: 4 };
    this.coinIcon = this.add.image(0, 0, COIN_TEXTURE).setDisplaySize(ICON_PX, ICON_PX);
    this.coins = this.add.text(0, 0, '', small).setOrigin(0, 0.5);
    this.shieldIcon = this.add.image(0, 0, SHIELD_TEXTURE).setDisplaySize(ICON_PX, ICON_PX);
    this.shields = this.add.text(0, 0, '', small).setOrigin(0, 0.5);
    this.starIcon = this.add.image(0, 0, SPARK_TEXTURE).setDisplaySize(ICON_PX + 8, ICON_PX + 8);
    this.stars = this.add.text(0, 0, '', small).setOrigin(0, 0.5);

    this.play = new Button(this, '', { width: 270, height: 74, color: 0xff7a59, fontPx: 30 }, () => this.startPlay());
    this.rounds = new Button(this, 'Rounds', { width: ROW3_PX, height: 58, color: 0x4caf50, fontPx: 20 }, () => this.open('rounds'));
    this.endless = new Button(this, 'Endless', { width: ROW3_PX, height: 58, color: 0xd6453d, fontPx: 20 }, () => this.open('endless'));
    this.shop = new Button(this, 'Shop', { width: ROW3_PX, height: 58, color: 0x3d8bff, fontPx: 20 }, () => this.open('shop'));
    this.weekly = new Button(this, 'Weekly', { width: WEEKLY_PX, height: 58, color: 0x2e9e8f, fontPx: 20 }, () => this.open('weekly'));
    this.daily = new Button(this, '', { width: DAILY_PX, height: 58, color: 0x9c5bd6, fontPx: 20 }, () =>
      this.scene.start('Play', { mode: 'daily' } satisfies PlayData),
    );
    this.missions = new Button(this, '', { width: 130, height: 50, color: 0xe08a1e, fontPx: 18 }, () => this.open('missions'));
    this.badgesButton = new Button(this, '', { width: 130, height: 50, color: 0x2e9e8f, fontPx: 18 }, () => this.open('badges'));
    this.helpButton = new Button(this, '?', { width: HELP_PX, height: 50, color: 0x3d8bff, fontPx: 24 }, () => {
      this.helpPage = 0;
      this.open('help');
    });
    this.statsButton = new Button(this, 'Stats', { width: 120, height: 40, color: 0x3d8bff, fontPx: 18 }, () => this.open('stats'));
    this.settingsButton = new Button(this, 'Settings', { width: 120, height: 40, color: 0x6b5ca5, fontPx: 18 }, () => this.open('settings'));
    this.profileButton = new Button(this, '', { width: 120, height: 40, color: 0xe0559a, fontPx: 18 }, () => {
      this.editingName = false;
      this.accountMessage = '';
      this.open('profile');
    });

    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.onKey, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    // The calm layer of the music; the Sfx only provides the audio context here.
    this.sfx = new Sfx();
    this.music = new Music(this.sfx);
    this.music.setEnabled(this.store.save.settings.music);
    this.music.setVolume(this.store.save.settings.musicVolume);
    this.game.events.on(ACCOUNT_EVENT, this.onAccount, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(ACCOUNT_EVENT, this.onAccount, this);
      nameField.hide();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.music.destroy();
      this.sfx.destroy();
    });

    this.refresh();
    this.layout(this.scale.width, this.scale.height);
    // The first visit (or the first since accounts came) starts with the welcome panel.
    if (!isWelcomed(this.store.save)) this.open('welcome');
    else if (this.startPanel !== 'none') this.open(this.startPanel);
    window.__GAME_READY__ = true;
  }

  override update(time: number): void {
    // The title ghosts float; drawing only.
    const bob = Math.sin(time * 0.003) * 6;
    this.player.place(this.titleGhostX, this.title.y + bob, TITLE_GHOST_PX, false);
    this.ghost.setY(this.title.y - bob);
    // The wait for the next daily counts down (setLabel only redraws on a change).
    this.daily.setLabel(this.dailyLabel());
  }

  private dailyLabel(): string {
    const now = new Date();
    const today = dayKey(now);
    const { daily } = this.store.save;
    const streak = currentStreak(daily, today);
    if (canPlayScored(daily, today)) return streak > 0 ? `Daily  ·  streak ${streak}` : 'Daily';
    return `Daily done  ·  ${formatWait(msUntilUtcMidnight(now))}`;
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.layout(size.width, size.height);
  }

  private onKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    // The welcome panel closes only by choosing how to play.
    if (this.panel === 'welcome') {
      if (event.code === 'Enter') this.enterAsGuest();
      return;
    }
    if (this.panel === 'profile' && this.editingName) {
      if (event.code === 'Enter') this.saveName();
      else if (event.code === 'Escape') this.cancelName();
      return;
    }
    if (event.code === 'Escape' && this.panel !== 'none') this.open('none');
    else if (event.code === 'Enter' && this.panel === 'none') this.startPlay();
  }

  private startPlay(round?: number): void {
    const data: PlayData = round === undefined ? {} : { round };
    this.scene.start('Play', data);
  }

  private toggle(setting: Toggle): void {
    this.store.update((save) => ({ ...save, settings: { ...save.settings, [setting]: !save.settings[setting] } }));
    this.music.setEnabled(this.store.save.settings.music);
    setAccess(this.store.save.settings);
    // Bigger text sizes every button and text as it is made: start the menu again to show it.
    if (setting === 'bigText') {
      this.scene.restart({ panel: 'settings' } satisfies MenuData);
      return;
    }
    this.open('settings');
  }

  /** The music volume a step up or down (+1 or -1). */
  private changeVolume(steps: number): void {
    this.store.update((save) => ({ ...save, settings: { ...save.settings, musicVolume: stepMusicVolume(save.settings.musicVolume, steps) } }));
    this.music.setVolume(this.store.save.settings.musicVolume);
    this.open('settings');
  }

  /** The first tap arms the reset; a second one within RESET_ARMED_MS wipes progress and starts the menu again. */
  private reset(): void {
    if (this.time.now > this.resetArmedUntil) {
      this.resetArmedUntil = this.time.now + RESET_ARMED_MS;
      this.open('settings');
      return;
    }
    this.store.update(resetProgress);
    this.scene.restart();
  }

  /** Today's missions; a new day picks new ones (saved, so the pick is shown the same everywhere). */
  private todaysMissions(): MissionState {
    const day = dayKey(new Date());
    const today = missionsOn(this.store.save.missions, day);
    if (today !== this.store.save.missions) this.store.update((save) => ({ ...save, missions: today }));
    return today;
  }

  /** Endless: pick a difficulty to start; each shows its best. The last one played is lit. Modifiers below switch on and off. */
  private buildEndless(): void {
    const { width } = this.scale;
    const panelHeight = 540;
    const { top } = this.frame('Endless', panelHeight);
    const panelWidth = Math.min(width - 24, 440);
    const { endless } = this.store.save;
    const about = this.add
      .text(width / 2, top + 72, 'No goal: every star adds an echo.\nHow long can you last?', {
        ...TEXT,
        fontSize: '16px',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5);
    this.panelObjects.push(about);
    const small = { ...TEXT, fontSize: '13px', fontStyle: 'normal', strokeThickness: 3, align: 'center' };
    DIFFICULTIES.forEach((difficulty, i) => {
      const y = top + 140 + i * 74;
      const best = endless.best[difficulty];
      const last = difficulty === endless.difficulty;
      const label = `${DIFFICULTY_NAMES[difficulty]}${best > 0 ? `  ·  best ${best}` : ''}`;
      const button = new Button(this, label, { width: Math.min(panelWidth - 40, 300), height: 50, color: last ? 0xd6453d : 0x6b5ca5, fontPx: 20 }, () =>
        this.scene.start('Play', { mode: 'endless', difficulty } satisfies PlayData),
      );
      button.setPosition(width / 2, y);
      const line = this.add.text(width / 2, y + 34, DIFFICULTY_LINES[difficulty], small).setOrigin(0.5);
      this.panelObjects.push(button, line);
    });
    // Modifiers: optional, each for 25 % more coins.
    const modsY = top + 140 + DIFFICULTIES.length * 74 + 10;
    const heading = this.add.text(width / 2, modsY, `Modifiers  ·  +${MODIFIER_COIN_PERCENT}% coins each`, small).setOrigin(0.5);
    this.panelObjects.push(heading);
    const gap = 8;
    const buttonWidth = Math.min(120, (panelWidth - 40 - gap * (MODIFIERS.length - 1)) / MODIFIERS.length);
    const left = width / 2 - ((buttonWidth + gap) * MODIFIERS.length - gap) / 2 + buttonWidth / 2;
    const toggles = MODIFIERS.map((modifier, i) => {
      const on = endless.modifiers.includes(modifier);
      const toggle = new Button(this, `${on ? '✓ ' : ''}${MODIFIER_NAMES[modifier]}`, { width: buttonWidth, height: 42, color: on ? 0xd6453d : 0x4a4270, fontPx: 16 }, () => {
        this.store.update((save) => ({ ...save, endless: { ...save.endless, modifiers: toggleModifier(save.endless.modifiers, modifier) } }));
        this.open('endless');
      });
      toggle.setPosition(left + i * (buttonWidth + gap), modsY + 36);
      return toggle;
    });
    const toggleScale = Math.min(...toggles.map((b) => b.labelScale));
    for (const b of toggles) b.matchLabelScale(toggleScale);
    const about2 = this.add.text(width / 2, modsY + 74, MODIFIER_LINE, small).setOrigin(0.5);
    this.panelObjects.push(...toggles, about2);
  }

  /** How to play: a few pages of pictures and one-line rules, turned with the arrows. */
  private buildHelp(): void {
    const { width } = this.scale;
    const pages = HELP_PAGES;
    this.helpPage = Math.max(0, Math.min(this.helpPage, pages.length - 1));
    const page = pages[this.helpPage] ?? [];
    // Narrow screens wrap the lines more: taller rows.
    const rowPx = width < 520 ? 80 : 62;
    const panelHeight = 190 + HELP_ROWS * rowPx;
    const panelWidth = Math.min(width - 24, 460);
    const { top } = this.frame('How to play', panelHeight, panelWidth);
    const left = width / 2 - panelWidth / 2;
    const textX = left + 78;
    page.forEach((item, i) => {
      const y = top + 88 + i * rowPx;
      this.panelObjects.push(...this.helpIcon(item.icon, left + 42, y));
      const text = this.add
        .text(textX, y, item.text, { ...TEXT, fontSize: '15px', fontStyle: 'normal', strokeThickness: 3, wordWrap: { width: left + panelWidth - textX - 14 } })
        .setOrigin(0, 0.5);
      this.panelObjects.push(text);
    });
    const arrowY = top + 88 + HELP_ROWS * rowPx - 4;
    const prev = new Button(this, '<', { width: 52, height: 44, color: 0x3d8bff }, () => this.turnHelp(-1)).setEnabled(this.helpPage > 0);
    const next = new Button(this, '>', { width: 52, height: 44, color: 0x3d8bff }, () => this.turnHelp(1)).setEnabled(this.helpPage < pages.length - 1);
    prev.setPosition(left + 46, arrowY);
    next.setPosition(left + panelWidth - 46, arrowY);
    const label = this.add.text(width / 2, arrowY, `${this.helpPage + 1} / ${pages.length}`, { ...TEXT, fontSize: '18px', strokeThickness: 4 }).setOrigin(0.5);
    this.panelObjects.push(prev, next, label);
  }

  private turnHelp(step: number): void {
    this.helpPage += step;
    this.open('help');
  }

  /** A small picture for a How to play line, centred at (x, y). */
  private helpIcon(icon: HelpIcon, x: number, y: number): Phaser.GameObjects.GameObject[] {
    const image = (key: string, size: number, tint?: number): Phaser.GameObjects.Image => {
      const picture = this.add.image(x, y, key).setDisplaySize(size, size);
      return tint === undefined ? picture : picture.setTint(tint);
    };
    if (icon === 'player') return [image(PLAYER_TEXTURE, 46)];
    if (icon === 'echo') return [image(GHOST_TEXTURE, 46, 0xd9d2ff)];
    if (icon === 'hunter') return [image(GHOST_TEXTURE, 46, 0x4b3b78)];
    if (icon === 'star') return [image(SPARK_TEXTURE, 44)];
    if (icon === 'coin') return [image(COIN_TEXTURE, 34)];
    if (icon === 'shield') return [image(SHIELD_TEXTURE, 34)];
    const g = this.add.graphics();
    if (icon === 'power') g.fillStyle(0x3d8bff, 1).fillCircle(x, y, 18).lineStyle(3, 0xffffff, 1).strokeCircle(x, y, 18);
    else if (icon === 'clock') g.lineStyle(5, 0xffd23f, 1).strokeCircle(x, y, 17).lineBetween(x, y, x, y - 11).lineBetween(x, y, x + 8, y);
    else if (icon === 'pad') g.fillStyle(0x37e0c8, 0.5).fillCircle(x, y, 19).lineStyle(3, 0x37e0c8, 1).strokeCircle(x, y, 19);
    else if (icon === 'mud') g.fillStyle(0x7a5230, 1).fillCircle(x, y, 19).fillStyle(0x4a3119, 1).fillCircle(x - 6, y - 4, 5).fillCircle(x + 6, y + 5, 4);
    else if (icon === 'portal') g.fillStyle(0xb05cff, 0.3).fillCircle(x, y, 18).lineStyle(4, 0xb05cff, 1).strokeCircle(x, y, 12).lineStyle(2, 0xffffff, 1).strokeCircle(x, y, 18);
    else if (icon === 'bar') g.lineStyle(10, 0xffb347, 1).lineBetween(x - 20, y + 10, x + 20, y - 10).fillStyle(0x7a4a12, 1).fillCircle(x, y, 6);
    else if (icon === 'ice') g.fillStyle(0xbfeeff, 0.9).fillCircle(x, y, 19).lineStyle(3, 0xffffff, 1).strokeCircle(x, y, 19).lineBetween(x - 8, y + 4, x - 2, y - 4);
    else if (icon === 'wind') g.fillStyle(0x9fd6ff, 0.5).fillCircle(x, y, 19).lineStyle(4, 0x2f8fe0, 1).lineBetween(x - 11, y - 5, x + 9, y - 5).lineBetween(x - 7, y + 5, x + 11, y + 5);
    return [g];
  }

  /** The weekly challenge: this week's twist, the best and tries so far, the time left, and Play. */
  private buildWeekly(): void {
    const { width } = this.scale;
    const panelHeight = 380;
    const { top } = this.frame('Weekly challenge', panelHeight);
    const now = new Date();
    const week = weekKey(now);
    const setup = weeklySetup(week);
    const { weekly } = this.store.save;
    const best = weeklyBest(weekly, week);
    const tries = weekly.week === week ? weekly.tries : 0;
    const style = { ...TEXT, fontSize: '16px', strokeThickness: 3, align: 'center' };
    const small = { ...TEXT, fontSize: '14px', fontStyle: 'normal', strokeThickness: 3, align: 'center' };
    const lines = [
      this.add.text(width / 2, top + 76, `This week: ${WEEKLY_TWIST_NAMES[setup.twist]}`, { ...style, fontSize: '20px', color: '#ffe36b' }).setOrigin(0.5),
      this.add.text(width / 2, top + 112, 'Same field and stars all week. Every star\nadds an echo: how many can you catch?', small).setOrigin(0.5),
      this.add.text(width / 2, top + 158, best > 0 ? `Best this week ${best}  ·  ${tries} ${tries === 1 ? 'try' : 'tries'}` : 'No tries yet this week', style).setOrigin(0.5),
      this.add.text(width / 2, top + 186, `New challenge in ${formatDays(msUntilNextWeek(now))}`, small).setOrigin(0.5),
    ];
    const play = new Button(this, 'Play', { width: 200, height: 54, color: 0x2e9e8f, fontPx: 22 }, () =>
      this.scene.start('Play', { mode: 'weekly' } satisfies PlayData),
    );
    play.setPosition(width / 2, top + 250);
    this.panelObjects.push(...lines, play);
  }

  private buildMissions(): void {
    const { width } = this.scale;
    const panelHeight = 380;
    const { top } = this.frame('Daily missions', panelHeight);
    const panelWidth = Math.min(width - 24, 440);
    const left = width / 2 - panelWidth / 2 + 20;
    const barWidth = panelWidth - 40;
    const today = this.todaysMissions();
    today.ids.forEach((id, i) => {
      const mission = findMission(id);
      if (!mission) return;
      const y = top + 70 + i * 78;
      const progress = today.progress[i] ?? 0;
      const done = today.done[i] === true;
      const name = this.add.text(left, y, mission.text, { ...TEXT, fontSize: '17px', strokeThickness: 3, wordWrap: { width: barWidth - 70 } }).setOrigin(0, 0);
      const coins = this.add
        .text(left + barWidth, y, done ? '✓' : `+${mission.coins}`, { ...TEXT, fontSize: '18px', strokeThickness: 3, color: done ? '#7dff9a' : '#ffe36b' })
        .setOrigin(1, 0);
      const g = this.add.graphics();
      const barY = y + 44;
      g.fillStyle(0x000000, 0.35).fillRoundedRect(left, barY, barWidth, 14, 7);
      const share = Math.min(1, progress / mission.target);
      if (share > 0) g.fillStyle(done ? 0x4caf50 : 0xe08a1e, 1).fillRoundedRect(left, barY, Math.max(14, barWidth * share), 14, 7);
      const count = this.add
        .text(left + barWidth, barY - 2, progressText(mission, progress), { ...TEXT, fontSize: '13px', strokeThickness: 3 })
        .setOrigin(1, 1);
      this.panelObjects.push(name, coins, g, count);
    });
    const wait = this.add
      .text(width / 2, top + panelHeight - 78, `New missions in ${formatWait(msUntilUtcMidnight(new Date()))}`, { ...TEXT, fontSize: '15px', strokeThickness: 3 })
      .setOrigin(0.5);
    this.panelObjects.push(wait);
  }

  private buildSettings(): void {
    const { width, height } = this.scale;
    // Two columns on wide, short screens (phones held sideways); one long one elsewhere.
    const columns = width >= 640 && height < 640 ? 2 : 1;
    const perColumn = 5;
    const panelHeight = columns === 2 ? 504 : 690;
    const panelWidth = columns === 2 ? Math.min(width - 24, 640) : Math.min(width - 24, 440);
    const { top } = this.frame('Settings', panelHeight, panelWidth);
    const { settings } = this.store.save;
    // Which version is running: a phone may still show an older one until the page is reopened.
    const version = this.add
      .text(width / 2 + panelWidth / 2 - 16, top + panelHeight - 36, `Version ${__BUILD_ID__}`, { ...TEXT, fontSize: '13px', fontStyle: 'normal', strokeThickness: 3, color: '#c9c2e8' })
      .setOrigin(1, 0.5);
    this.panelObjects.push(version);
    // Items 0-4 sound, music, volume, vibration, left-handed; 5-8 colour-blind, reduced motion, bigger text, reset.
    const rowY = (i: number): number => top + 92 + (columns === 2 ? i % perColumn : i) * 62;
    const colX = (i: number): number => (columns === 2 ? width / 2 + (i < perColumn ? -150 : 150) : width / 2);
    const toggle = (key: Toggle, name: string, i: number): void => {
      const on = settings[key];
      const button = new Button(this, `${name}: ${on ? 'on' : 'off'}`, { width: 260, height: 50, color: on ? 0x4caf50 : 0x6b5ca5, fontPx: 20 }, () =>
        this.toggle(key),
      );
      button.setPosition(colX(i), rowY(i));
      this.panelObjects.push(button);
    };
    toggle('sound', 'Sound', 0);
    toggle('music', 'Music', 1);
    // Music volume: - 70 % +
    const step = { width: 56, height: 50, color: 0x3d8bff, fontPx: 26 };
    const down = new Button(this, '−', step, () => this.changeVolume(-1)).setPosition(colX(2) - 102, rowY(2));
    const up = new Button(this, '+', step, () => this.changeVolume(1)).setPosition(colX(2) + 102, rowY(2));
    down.setEnabled(settings.musicVolume > 0);
    up.setEnabled(settings.musicVolume < 100);
    const volume = this.add
      .text(colX(2), rowY(2), `Volume ${settings.musicVolume}%`, { ...TEXT, fontSize: '18px', strokeThickness: 3 })
      .setOrigin(0.5);
    this.panelObjects.push(down, up, volume);
    toggle('vibration', 'Vibration', 3);
    toggle('leftHanded', 'Joystick on right', 4);
    toggle('colourBlind', 'Colour-blind', 5);
    toggle('reducedMotion', 'Reduced motion', 6);
    toggle('bigText', 'Bigger text', 7);
    const armed = this.time.now <= this.resetArmedUntil;
    const reset = new Button(this, armed ? 'Tap again to reset' : 'Reset progress', { width: 260, height: 50, color: 0xd64545, fontPx: 20 }, () =>
      this.reset(),
    );
    reset.setPosition(colX(8), rowY(8) + (columns === 2 ? 0 : 8));
    this.panelObjects.push(reset);
  }

  /** Texts that follow the save. */
  private refresh(): void {
    const { progress } = this.store.save;
    const next = nextUnplayedRound(progress);
    this.play.setLabel(`Play  ·  Round ${next}`);
    this.coins.setText(String(progress.coins));
    this.shields.setText(String(progress.shields));
    this.stars.setText(String(totalStars(progress)));
    this.daily.setLabel(this.dailyLabel());
    const today = this.todaysMissions();
    const done = today.done.filter(Boolean).length;
    this.missions.setLabel(done === today.ids.length ? 'Missions ✓' : `Missions ${done}/${today.ids.length}`);
    this.badgesButton.setLabel(`Badges ${this.store.save.badges.length}/${BADGES.length}`);
    this.profileButton.setLabel(displayName(this.store.save));
    window.__GAME_STATE__ = {
      scene: 'Menu',
      nextRound: next,
      coins: progress.coins,
      shields: progress.shields,
      stars: totalStars(progress),
      panel: this.panel,
      profile: { name: displayName(this.store.save), welcomed: isWelcomed(this.store.save), online: accountSync().status },
      missions: { ids: [...today.ids], progress: [...today.progress], done },
      music: { running: this.music.running, layers: this.music.layerNames },
    };
  }

  private layout(width: number, height: number): void {
    // The field of the round "Play" continues at, with the clearing as the menu's stage.
    // Narrow screens put the title under the wallet and the sound button.
    // Short wide screens (a phone sideways, its browser bars showing) get a smaller title, and the
    // buttons shrink until the whole stack fits.
    const narrow = width < 520;
    const short = !narrow && height < MENU_SHORT_PX;
    const titleY = narrow ? 142 : short ? 50 : 68;
    const top = narrow ? 196 : short ? 90 : 120;
    const bottom = height - (short ? 8 : 16);
    const r = Math.max(60, Math.min(width * 0.46, (bottom - top) / 2));
    const cx = width / 2;
    // The stack runs from Play's top (147 px above its centre line) to the last row's bottom (135 below).
    const fit = Phaser.Math.Clamp((bottom - top) / MENU_STACK_PX, 0.55, 1);
    const cy = top + (bottom - top) / 2 + 6 * fit;
    // The next round's theme, in the round clearing: the menu buttons sit on it.
    this.backdrop.show(nextUnplayedRound(this.store.save.progress), 0);
    this.backdrop.layout({ width, height, cx, cy, r });

    // On short screens the title shares the top band with the wallet (left) and the Profile and
    // Settings buttons (right): it slides left to clear them, then drops its two ghosts, then shrinks.
    let titleX = cx;
    let ghosts = true;
    this.title.setFontSize(narrow || short ? '60px' : '76px');
    if (short) {
      const walletRight = 120;
      const room = width - 16 - 60 - 128 - 60 - 8 - walletRight;
      const withGhosts = (): number => this.title.width + 2 * (44 + TITLE_GHOST_PX / 2);
      if (withGhosts() > room) ghosts = false;
      if (!ghosts && this.title.width > room) this.title.setFontSize('46px');
      const half = (ghosts ? withGhosts() : this.title.width) / 2;
      titleX = Math.max(walletRight + half, Math.min(cx, walletRight + room - half));
    }
    this.title.setPosition(titleX, titleY);
    this.titleGhostX = titleX - this.title.width / 2 - 44;
    this.player.place(this.titleGhostX, titleY, TITLE_GHOST_PX, false);
    this.player.setVisible(ghosts);
    this.ghost.setDisplaySize(TITLE_GHOST_PX, TITLE_GHOST_PX).setPosition(titleX + this.title.width / 2 + 44, titleY).setVisible(ghosts);

    const iconX = 16 + ICON_PX / 2;
    this.coinIcon.setPosition(iconX, 24);
    this.coins.setPosition(iconX + ICON_PX / 2 + 6, 24);
    this.shieldIcon.setPosition(iconX, 58);
    this.shields.setPosition(iconX + ICON_PX / 2 + 6, 58);
    this.starIcon.setPosition(iconX, 92);
    this.stars.setPosition(iconX + ICON_PX / 2 + 6, 92);
    this.settingsButton.setPosition(width - 16 - 60, 30);
    // Narrow screens: beside Stats, clear of the coin count.
    this.profileButton.setPosition(width - 16 - 60 - 128, narrow ? 30 + 48 : 30);
    this.statsButton.setPosition(width - 16 - 60, 30 + 48);

    // Offsets from the stack's centre, at full size; `at` scales them with the buttons.
    const at = (button: Button, dx: number, dy: number): void => {
      button.fitScale(fit).setPosition(cx + dx * fit, cy + dy * fit);
    };
    at(this.play, 0, -110);
    at(this.rounds, -ROW3_PX - 8, -30);
    at(this.endless, 0, -30);
    at(this.shop, ROW3_PX + 8, -30);
    // Daily and Weekly side by side, centred as a pair.
    const pair = DAILY_PX + 8 + WEEKLY_PX;
    at(this.daily, -pair / 2 + DAILY_PX / 2, 44);
    at(this.weekly, pair / 2 - WEEKLY_PX / 2, 44);
    // Missions, Badges and How to play (?), centred as a row.
    const row = 130 + 8 + 130 + 8 + HELP_PX;
    at(this.missions, -row / 2 + 65, 110);
    at(this.badgesButton, -row / 2 + 130 + 8 + 65, 110);
    at(this.helpButton, row / 2 - HELP_PX / 2, 110);
    // Panels are built for one screen size.
    if (this.panel !== 'none') this.open(this.panel);
  }

  /** Shows a panel over the menu, or closes it ('none'). */
  private open(panel: Panel): void {
    for (const object of this.panelObjects) object.destroy();
    this.panelObjects = [];
    if (panel === 'rounds' && this.panel !== 'rounds') {
      // Open at the chapter of the next round to play.
      this.page = chapterOf(nextUnplayedRound(this.store.save.progress)) - 1;
    }
    if (panel === 'rounds') {
      // A chapter whose stars were all earned before chapters paid out pays now.
      const claim = claimChapters(this.store.save.progress, this.store.save.chapters);
      if (claim.paid.length > 0) {
        this.store.update((save) => ({ ...save, progress: claim.progress, chapters: claim.claimed }));
        this.chapterMessage = `Chapter ${claim.paid.join(', ')} complete!  +${CHAPTER_REWARD * claim.paid.length} coins`;
        this.page = (claim.paid[0] ?? 1) - 1;
      }
    }
    if (panel !== 'settings') this.resetArmedUntil = 0;
    if (panel === 'shop' && this.panel !== 'shop') {
      this.shopMessage = '';
      this.shopTab = 'shields';
    }
    this.panel = panel;
    this.nameBox = null;
    const menu = [this.play, this.rounds, this.endless, this.shop, this.daily, this.weekly, this.missions, this.badgesButton, this.helpButton, this.settingsButton, this.statsButton, this.profileButton];
    for (const button of menu) button.setVisible(panel === 'none');
    if (panel === 'rounds') this.buildRounds();
    else if (panel === 'shop') this.buildShop();
    else if (panel === 'settings') this.buildSettings();
    else if (panel === 'missions') this.buildMissions();
    else if (panel === 'stats') this.buildStats();
    else if (panel === 'badges') this.buildBadges();
    else if (panel === 'endless') this.buildEndless();
    else if (panel === 'weekly') this.buildWeekly();
    else if (panel === 'help') this.buildHelp();
    else if (panel === 'welcome') this.buildWelcome();
    else if (panel === 'profile') this.buildProfile();
    if (panel !== 'none') this.fitPanel();
    this.placeNameBox();
    this.refresh();
  }

  /** A dark panel that swallows taps, with a title and a Back button; returns its top y. */
  /**
   * Shrinks a panel taller than the screen (a phone held sideways) around the screen's middle.
   * The first panel object is the full-screen dim, which stays as it is.
   */
  private fitPanel(): void {
    const { width, height } = this.scale;
    const scale = (height - 16) / this.panelHeight;
    if (scale >= 1) return;
    const [dim, ...rest] = this.panelObjects;
    if (!dim) return;
    const box = this.add.container(width / 2, height / 2).setScale(scale);
    for (const object of rest) {
      // Every panel object is a text, image, shape, graphics or button: all have a position.
      const placed = object as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;
      placed.setPosition(placed.x - width / 2, placed.y - height / 2);
      box.add(placed);
    }
    this.panelObjects = [dim, box];
  }

  private badgesPerPage(): { columns: number; rows: number } {
    return this.scale.width >= 640 ? { columns: 2, rows: 4 } : { columns: 1, rows: 5 };
  }

  private buildBadges(): void {
    const { width } = this.scale;
    const { columns, rows } = this.badgesPerPage();
    const perPage = columns * rows;
    const pages = Math.ceil(BADGES.length / perPage);
    this.badgePage = Math.min(this.badgePage, pages - 1);
    const rowPx = 66;
    const panelHeight = 70 + rows * rowPx + 104;
    const panelWidth = columns === 2 ? Math.min(width - 24, 760) : Math.min(width - 24, 440);
    const { top, bottom } = this.frame('Badges', panelHeight, panelWidth);
    const gap = 26;
    const cellWidth = (panelWidth - 40 - (columns - 1) * gap) / columns;
    const save = this.store.save;
    BADGES.slice(this.badgePage * perPage, (this.badgePage + 1) * perPage).forEach((badge, i) => {
      const left = width / 2 - panelWidth / 2 + 20 + Math.floor(i / rows) * (cellWidth + gap);
      const y = top + 66 + (i % rows) * rowPx;
      const earned = save.badges.includes(badge.id);
      const progress = badgeProgress(badge, save);
      const name = this.add
        .text(left, y, badge.name, { ...TEXT, fontSize: '17px', strokeThickness: 3, color: earned ? '#7dff9a' : '#ffffff' })
        .setOrigin(0, 0);
      const reward = this.add
        .text(left + cellWidth, y, earned ? '✓' : `+${badge.coins}`, { ...TEXT, fontSize: '17px', strokeThickness: 3, color: earned ? '#7dff9a' : '#ffe36b' })
        .setOrigin(1, 0);
      const unlock = badgeReward(badge.id);
      const about = unlock ? `${badge.text}  ·  unlocks ${unlock.name} ${unlock.kind}` : badge.text;
      const text = this.add.text(left, y + 21, about, { ...TEXT, fontSize: '13px', strokeThickness: 3, color: '#d9d2f2' }).setOrigin(0, 0);
      const g = this.add.graphics();
      const barY = y + 42;
      const barWidth = cellWidth - 84;
      g.fillStyle(0x000000, 0.35).fillRoundedRect(left, barY, barWidth, 10, 5);
      const share = progress / badge.target;
      if (share > 0) g.fillStyle(earned ? 0x4caf50 : 0x2e9e8f, 1).fillRoundedRect(left, barY, Math.max(10, barWidth * share), 10, 5);
      const shown = badge.id === 'hour' ? `${Math.floor(progress / 3600)} / 60 min` : `${progress} / ${badge.target}`;
      const count = this.add.text(left + cellWidth, barY + 5, shown, { ...TEXT, fontSize: '12px', strokeThickness: 3 }).setOrigin(1, 0.5);
      this.panelObjects.push(name, reward, text, g, count);
    });
    const arrowY = bottom - 92;
    const prev = new Button(this, '<', { width: 52, height: 44, color: 0x2e9e8f }, () => this.turnBadges(-1)).setEnabled(this.badgePage > 0);
    const next = new Button(this, '>', { width: 52, height: 44, color: 0x2e9e8f }, () => this.turnBadges(1)).setEnabled(this.badgePage < pages - 1);
    prev.setPosition(width / 2 - 90, arrowY);
    next.setPosition(width / 2 + 90, arrowY);
    const label = this.add
      .text(width / 2, arrowY, `${this.badgePage + 1} / ${pages}`, { ...TEXT, fontSize: '18px', strokeThickness: 4 })
      .setOrigin(0.5);
    this.panelObjects.push(prev, next, label);
  }

  private turnBadges(step: number): void {
    this.badgePage = Math.max(0, this.badgePage + step);
    this.open('badges');
  }

  private buildStats(): void {
    const { width, height } = this.scale;
    const { stats, progress, daily } = this.store.save;
    const roundStars = progress.stars.reduce((sum, n) => sum + n, 0);
    const deaths = stats.deathsByEcho + stats.deathsByHunter + stats.missedStars + stats.deathsByEdge;
    const powers = stats.freezeUsed + stats.phaseUsed + stats.slowUsed + stats.magnetUsed + stats.dashUsed + stats.decoyUsed;
    const favourite = favouritePower(stats);
    const rows: [string, string][] = [
      ['Stars caught', `${stats.catches}`],
      ['Quick catches', `${stats.quickCatches}`],
      ['Close calls', `${stats.nearMisses}`],
      ['Rounds cleared', `${stats.clears}`],
      ['Round stars', `${roundStars} / ${progress.stars.length * 3}`],
      ['Most echoes at once', `${stats.mostEchoes}`],
      ['Most stars in a run', `${stats.bestCatchStreak}`],
      ['Best daily', `${daily.best}`],
      ['Longest daily streak', `${Math.max(stats.bestDailyStreak, daily.streak)}`],
      ['Caught by echoes', `${stats.deathsByEcho}`],
      ['Caught by the hunter', `${stats.deathsByHunter}`],
      ["Time's up", `${stats.missedStars}`],
      ...(stats.deathsByEdge > 0 ? [['Caught by the walls', `${stats.deathsByEdge}`] as [string, string]] : []),
      ['Shields used', `${stats.shieldsUsed}`],
      ['Powers used', favourite ? `${powers} (most: ${POWER_NAMES[favourite]})` : `${powers}`],
      ['Time played', formatPlayTime(stats.playTicks, TICKS_PER_SECOND)],
    ];
    // Two columns where there's room for them and not for one long one.
    const columns = height < 560 && width >= 640 ? 2 : 1;
    const perColumn = Math.ceil(rows.length / columns);
    const rowPx = 23;
    const panelHeight = 70 + perColumn * rowPx + 84;
    const panelWidth = columns === 2 ? Math.min(width - 24, 720) : Math.min(width - 24, 440);
    const { top } = this.frame('Stats', panelHeight, panelWidth);
    const columnWidth = (panelWidth - 40 - (columns - 1) * 30) / columns;
    rows.forEach(([name, value], i) => {
      const column = Math.floor(i / perColumn);
      const left = width / 2 - panelWidth / 2 + 20 + column * (columnWidth + 30);
      const y = top + 70 + (i % perColumn) * rowPx;
      const style = { ...TEXT, fontSize: '16px', strokeThickness: 3 };
      const label = this.add.text(left, y, name, style).setOrigin(0, 0);
      const amount = this.add.text(left + columnWidth, y, value, { ...style, color: '#ffe36b' }).setOrigin(1, 0);
      this.panelObjects.push(label, amount);
    });
    if (deaths === 0 && stats.catches === 0) {
      const none = this.add
        .text(width / 2, top + panelHeight - 80, 'Play a round to fill these in', { ...TEXT, fontSize: '15px', strokeThickness: 3 })
        .setOrigin(0.5);
      this.panelObjects.push(none);
    }
  }

  private frame(title: string, panelHeight: number, panelWidth = Math.min(this.scale.width - 24, 440), back = true): { top: number; bottom: number } {
    const { width, height } = this.scale;
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.35).setInteractive();
    // Centred; one taller than the screen is shrunk to fit afterwards (fitPanel).
    const top = (height - panelHeight) / 2;
    this.panelHeight = panelHeight;
    const g = this.add.graphics();
    g.fillStyle(PANEL_COLOR, 0.92).fillRoundedRect(width / 2 - panelWidth / 2, top, panelWidth, panelHeight, 18);
    g.lineStyle(3, 0xffffff, 0.8).strokeRoundedRect(width / 2 - panelWidth / 2, top, panelWidth, panelHeight, 18);
    const label = this.add.text(width / 2, top + 30, title, { ...TEXT, fontSize: '30px', strokeThickness: 6 }).setOrigin(0.5);
    this.panelObjects.push(dim, g, label);
    if (back) {
      const button = new Button(this, 'Back', { width: 120, height: 48, color: 0x6b5ca5, fontPx: 20 }, () => this.open('none'));
      button.setPosition(width / 2, top + panelHeight - 36);
      this.panelObjects.push(button);
    }
    return { top, bottom: top + panelHeight };
  }

  /** The first visit: a name, then play as a guest (email sign-in comes later). */
  private buildWelcome(): void {
    const { width } = this.scale;
    const panelHeight = 380;
    const { top } = this.frame('Welcome to Echo', panelHeight, Math.min(width - 24, 420), false);
    const style = { ...TEXT, fontSize: '18px', strokeThickness: 4, align: 'center' };
    const small = { ...TEXT, fontSize: '14px', fontStyle: 'normal', strokeThickness: 3, align: 'center' };
    const ask = this.add.text(width / 2, top + 78, 'What should we call you?', style).setOrigin(0.5);
    this.nameBox = { x: width / 2, y: top + 126, width: Math.min(width - 72, 280), height: 46 };
    nameField.show('', { onEnter: () => this.enterAsGuest() }, true);
    const guest = new Button(this, 'Play as guest', { width: 240, height: 56, color: 0x3fae5a, fontPx: 22 }, () => this.enterAsGuest());
    guest.setPosition(width / 2, top + 196);
    const email = new Button(this, 'Sign in with email', { width: 240, height: 46, color: 0x6b5ca5, fontPx: 18 }, () => {
      this.accountMessage = 'Email sign-in is coming soon. Play as a guest for now!';
      this.open('welcome');
    }).setEnabled(false);
    email.setPosition(width / 2, top + 262);
    const soon = this.add.text(width / 2, top + 296, 'Coming soon', { ...small, color: '#ffe36b' }).setOrigin(0.5);
    const note = this.add
      .text(width / 2, top + 338, this.accountMessage || 'Leave it empty for a guest name. You can\nchange it any time in your profile.', small)
      .setOrigin(0.5);
    this.panelObjects.push(ask, guest, email, soon, note);
  }

  /** The player's profile: name (editable), money, ghosts, looks, bests and where the save is kept. */
  private buildProfile(): void {
    const { width } = this.scale;
    const panelWidth = Math.min(width - 24, 460);
    const panelHeight = 500;
    const { top } = this.frame('Profile', panelHeight, panelWidth, false);
    const left = width / 2 - panelWidth / 2;
    const right = width / 2 + panelWidth / 2;
    const save = this.store.save;
    const summary = profileSummary(save);
    const style = { ...TEXT, fontSize: '16px', strokeThickness: 3 };
    const small = { ...TEXT, fontSize: '13px', fontStyle: 'normal', strokeThickness: 3 };
    const objects: Phaser.GameObjects.GameObject[] = [];

    // Header: the player's ghost, the name (or the box to change it) and the account.
    const look = new PlayerLook(this, save.progress.equipped, 0);
    look.place(left + 46, top + 92, 64, false);
    objects.push(...look.parts);
    const nameLeft = left + 90;
    const editPx = 84;
    if (this.editingName) {
      const boxWidth = right - 16 - editPx - 10 - nameLeft;
      this.nameBox = { x: nameLeft + boxWidth / 2, y: top + 80, width: boxWidth, height: 42 };
      nameField.show(save.profile.name, { onEnter: () => this.saveName(), onEscape: () => this.cancelName() }, true);
    } else {
      const name = this.add.text(nameLeft, top + 80, summary.name, { ...TEXT, fontSize: '24px', strokeThickness: 5 }).setOrigin(0, 0.5);
      const room = right - 16 - editPx - 10 - nameLeft;
      if (name.width > room) name.setScale(room / name.width);
      objects.push(name);
    }
    const editButton = new Button(this, this.editingName ? 'Save' : 'Edit', { width: editPx, height: 40, color: this.editingName ? 0x3fae5a : 0x3d8bff, fontPx: 17 }, () =>
      this.editingName ? this.saveName() : this.startName(),
    );
    editButton.setPosition(right - 16 - editPx / 2, top + 80);
    const account = this.add.text(nameLeft, top + 112, 'Guest account  ·  email sign-in coming soon', { ...small, color: '#c9c2e8' }).setOrigin(0, 0.5);
    const accountRoom = right - 16 - nameLeft;
    if (account.width > accountRoom) account.setScale(accountRoom / account.width);
    objects.push(editButton, account);

    // Numbers: money and progress.
    const cells: { icon: string | null; value: string; label: string }[] = [
      { icon: COIN_TEXTURE, value: `${summary.coins}`, label: 'Coins' },
      { icon: SHIELD_TEXTURE, value: `${summary.shields}`, label: 'Shields' },
      { icon: SPARK_TEXTURE, value: `${summary.stars}`, label: 'Stars' },
      { icon: null, value: `${summary.roundsCleared}`, label: 'Rounds' },
      { icon: null, value: `${summary.badges.owned}/${summary.badges.total}`, label: 'Badges' },
    ];
    const cellWidth = (panelWidth - 24) / cells.length;
    cells.forEach((cell, i) => {
      const x = left + 12 + cellWidth * (i + 0.5);
      const value = this.add.text(x, top + 162, cell.value, { ...TEXT, fontSize: '20px', strokeThickness: 4 }).setOrigin(0.5);
      if (cell.icon) {
        const icon = this.add.image(x - value.width / 2 - 13, top + 162, cell.icon).setDisplaySize(22, 22);
        value.setX(x + 12);
        icon.setX(x + 12 - value.width / 2 - 14);
        objects.push(icon);
      }
      objects.push(value, this.add.text(x, top + 188, cell.label, { ...small, color: '#c9c2e8' }).setOrigin(0.5));
    });

    // Ghosts: every echo skin, owned ones lit, the worn one ringed.
    const skins = summary.echoSkins;
    objects.push(this.add.text(width / 2, top + 226, `Your ghosts  ${summary.looks.echo.owned} / ${summary.looks.echo.total}`, style).setOrigin(0.5));
    const slot = Math.min(58, (panelWidth - 24) / skins.length);
    const icon = slot - 8;
    const rowLeft = width / 2 - (slot * skins.length) / 2;
    const ring = this.add.graphics();
    objects.push(ring);
    skins.forEach((skin, i) => {
      const x = rowLeft + slot * (i + 0.5);
      const y = top + 268;
      const item = COSMETICS.find((c) => c.id === skin.id);
      if (skin.worn) ring.lineStyle(3, 0xffd23f, 1).strokeCircle(x, y, icon / 2 + 3);
      const image = this.add.image(x, y, echoTexture(skin.id)).setDisplaySize(icon, icon).setTint(themeFor(1).ghostTint).setAlpha(skin.owned ? 1 : 0.3);
      const caption = skin.owned ? skin.name : item?.badge !== undefined ? 'Badge' : item?.stars !== undefined ? `${item.stars}★` : `${item?.price ?? 0}c`;
      const text = this.add.text(x, y + icon / 2 + 10, caption, { ...small, fontSize: '11px', color: skin.owned ? '#ffffff' : '#ffe36b' }).setOrigin(0.5);
      if (text.width > slot - 2) text.setScale((slot - 2) / text.width);
      objects.push(image, text);
    });

    // Looks owned, then bests.
    const { colour, hat, trail } = summary.looks;
    const lines = [
      `Colours ${colour.owned}/${colour.total}   ·   Hats ${hat.owned}/${hat.total}   ·   Trails ${trail.owned}/${trail.total}`,
      `Endless best   Easy ${summary.endlessBest.easy}  ·  Normal ${summary.endlessBest.normal}  ·  Hard ${summary.endlessBest.hard}`,
      `Daily streak ${summary.dailyStreak}   ·   Best daily ${summary.bestDaily}`,
    ];
    lines.forEach((line, i) => {
      const text = this.add.text(width / 2, top + 330 + i * 28, line, style).setOrigin(0.5);
      if (text.width > panelWidth - 24) text.setScale((panelWidth - 24) / text.width);
      objects.push(text);
    });

    // Where the save is kept.
    const status = accountSync().status;
    const where = !accountSync().available
      ? 'Saved on this device only'
      : status === 'synced'
        ? 'Saved online ✓'
        : status === 'connecting'
          ? 'Connecting to your account…'
          : status === 'error'
            ? "Can't reach your account: saved on this device for now"
            : 'Saved on this device only';
    const statusText = this.add
      .text(width / 2, top + 418, this.accountMessage || where, { ...small, fontSize: '14px', color: status === 'synced' ? '#8be08b' : '#ffe36b' })
      .setOrigin(0.5);
    if (statusText.width > panelWidth - 24) statusText.setScale((panelWidth - 24) / statusText.width);
    objects.push(statusText);

    const stats = new Button(this, 'Stats', { width: 120, height: 48, color: 0x3d8bff, fontPx: 20 }, () => {
      this.cancelName();
      this.open('stats');
    });
    const back = new Button(this, 'Back', { width: 120, height: 48, color: 0x6b5ca5, fontPx: 20 }, () => {
      this.cancelName();
      this.open('none');
    });
    stats.setPosition(width / 2 - 66, top + panelHeight - 36);
    back.setPosition(width / 2 + 66, top + panelHeight - 36);
    objects.push(stats, back);
    this.panelObjects.push(...objects);
  }

  private startName(): void {
    this.editingName = true;
    this.accountMessage = '';
    this.open('profile');
  }

  /** Keeps the typed name (an empty one keeps the old name). */
  private saveName(): void {
    if (!this.editingName) return;
    const name = cleanName(nameField.value);
    this.editingName = false;
    nameField.hide();
    if (name !== '' && name !== this.store.save.profile.name) {
      this.store.update((save) => ({ ...save, profile: { ...save.profile, name } }));
      this.accountMessage = 'Name saved!';
    }
    this.open('profile');
  }

  private cancelName(): void {
    if (!this.editingName) return;
    this.editingName = false;
    nameField.hide();
    this.open('profile');
  }

  /** Saves the name typed (or a guest name), signs in as a guest and shows the menu. */
  private enterAsGuest(): void {
    if (this.panel !== 'welcome') return;
    const name = cleanName(nameField.value) || guestName(Math.floor(Math.random() * 9000));
    this.store.update((save) => ({ ...save, profile: { ...save.profile, name } }));
    nameField.hide();
    this.accountMessage = '';
    void accountSync().start();
    this.open('none');
  }

  /** The name box over the panel, where buildWelcome or buildProfile put it (scaled as fitPanel did). */
  private placeNameBox(): void {
    if (!this.nameBox) {
      nameField.hide();
      return;
    }
    const { width, height } = this.scale;
    const scale = Math.min(1, (height - 16) / this.panelHeight);
    const { x, y, width: w, height: h } = this.nameBox;
    nameField.place(this.game.canvas, width / 2 + (x - width / 2) * scale, height / 2 + (y - height / 2) * scale, w, h, scale);
  }

  /** The account's status changed: the profile shows it. */
  private onAccount(): void {
    if (this.panel === 'profile') this.open('profile');
    else this.refresh();
  }

  /** One chapter of rounds a page: a header with its stars and reward, 2 rows of 5 tiles, and arrows. */
  private buildRounds(): void {
    const { width } = this.scale;
    const { progress, chapters } = this.store.save;
    const chapter = this.page + 1;
    const [first, last] = chapterRounds(chapter);
    const columns = 5;
    const rows = Math.ceil(CHAPTER_ROUNDS / columns);
    const panelWidth = Math.min(width - 24, 440);
    const gap = width < 480 ? 6 : TILE_GAP_PX;
    const tile = Math.min(TILE_PX, Math.floor((panelWidth - 20 - (columns - 1) * gap) / columns));
    const gridWidth = columns * tile + (columns - 1) * gap;
    const gridHeight = rows * tile + (rows - 1) * gap;
    const headerPx = 56;
    const { top } = this.frame('Rounds', gridHeight + 190 + headerPx);
    const { earned, most } = chapterStars(progress, chapter);
    const paid = chapters.includes(chapter);
    const header = this.add
      .text(width / 2, top + 66, `Chapter ${chapter}  ·  ${earned} / ${most}`, { ...TEXT, fontSize: '20px', strokeThickness: 4 })
      .setOrigin(0.5);
    // A star after the count, as the tiles show them.
    const headerStar = this.add.image(width / 2 + header.width / 2 + 14, top + 66, SPARK_TEXTURE).setDisplaySize(24, 24);
    const rewardLine = this.chapterMessage || (paid ? 'All stars earned!' : `Earn all ${most} stars: +${CHAPTER_REWARD} coins`);
    const reward = this.add
      .text(width / 2, top + 92, rewardLine, { ...TEXT, fontSize: '14px', fontStyle: 'normal', strokeThickness: 3, color: '#ffe36b' })
      .setOrigin(0.5);
    this.chapterMessage = '';
    this.panelObjects.push(header, headerStar, reward);
    const left = width / 2 - gridWidth / 2 + tile / 2;
    const gridTop = top + 90 + headerPx;
    for (let i = 0; i <= last - first; i++) {
      const round = first + i;
      const unlocked = isUnlocked(progress, round);
      const button = new Button(
        this,
        String(round),
        { width: tile, height: tile, color: themeFor(round).base, fontPx: 24, labelY: -8 },
        () => this.startPlay(round),
      ).setEnabled(unlocked);
      button.setPosition(left + (i % columns) * (tile + gap), gridTop + Math.floor(i / columns) * (tile + gap));
      const stars = starsOf(progress, round);
      const step = Math.min(15, tile / 4.2);
      for (let s = 0; s < 3; s++) {
        const star = this.add.image((s - 1) * step, 17, SPARK_TEXTURE).setDisplaySize(20, 20).setAlpha(s < stars ? 1 : 0.25);
        button.add(star);
      }
      this.panelObjects.push(button);
    }
    // Chapters: back to the first, on to the chapter of the next unplayed round.
    const lastPage = chapterOf(nextUnplayedRound(progress)) - 1;
    const arrowY = gridTop + gridHeight + 8;
    const prev = new Button(this, '<', { width: 52, height: 44, color: 0x4caf50 }, () => this.turn(-1)).setEnabled(this.page > 0);
    const next = new Button(this, '>', { width: 52, height: 44, color: 0x4caf50 }, () => this.turn(1)).setEnabled(this.page < lastPage);
    prev.setPosition(width / 2 - gridWidth / 2 + 26, arrowY);
    next.setPosition(width / 2 + gridWidth / 2 - 26, arrowY);
    const label = this.add.text(width / 2, arrowY, `Rounds ${first}–${last}`, { ...TEXT, fontSize: '18px', strokeThickness: 4 }).setOrigin(0.5);
    this.panelObjects.push(prev, next, label);
  }

  private turn(by: number): void {
    this.page = Math.max(0, this.page + by);
    this.open('rounds');
  }

  private buildShop(): void {
    const { width } = this.scale;
    // Two rows of tabs: six don't fit in one.
    const tabRowsPx = 48;
    // A looks tab with more than two rows of tiles grows by a row each.
    const tab = this.shopTab;
    const lookRows = tab === 'shields' || tab === 'powers' ? 0 : Math.ceil(COSMETICS.filter((item) => item.kind === tab).length / 3);
    const extraRows = Math.max(0, lookRows - 2) * (SHOP_TILE_H + SHOP_GAP_PX);
    const panelHeight = (tab === 'powers' ? 636 : 450) + tabRowsPx + extraRows;
    const { top } = this.frame('Shop', panelHeight);
    const tabs: [ShopTab, string][] = [
      ['shields', 'Shields'],
      ['powers', 'Powers'],
      ['colour', 'Colours'],
      ['hat', 'Hats'],
      ['trail', 'Trails'],
      ['echo', 'Echoes'],
    ];
    const perRow = Math.ceil(tabs.length / 2);
    // Narrow screens give the tabs the panel's whole width, with small gaps.
    const tabGap = width < 520 ? 4 : 8;
    const tabW = Math.min(120, (Math.min(width - 24, 440) - (width < 520 ? 16 : 40) - (perRow - 1) * tabGap) / perRow);
    const tabButtons: Button[] = [];
    tabs.forEach(([tab, label], i) => {
      const button = new Button(this, label, { width: tabW, height: 42, color: tab === this.shopTab ? 0xffb020 : 0x4a3d78, fontPx: tabW < 90 ? 15 : 17 }, () => {
        this.shopTab = tab;
        this.shopMessage = '';
        // The first visit to the powers tab says what it is for, once.
        const hint = tab === 'powers' ? nextHint(this.store.save.seen, 'shop-powers') : null;
        if (hint) {
          this.shopMessage = hint.text;
          this.store.update((save) => ({ ...save, seen: markSeen(save.seen, hint.id) }));
        }
        this.open('shop');
      });
      const column = i % perRow;
      button.setPosition(width / 2 + (column - (perRow - 1) / 2) * (tabW + tabGap), top + 78 + Math.floor(i / perRow) * tabRowsPx);
      this.panelObjects.push(button);
      tabButtons.push(button);
    });
    // One label size for the whole row: the smallest any tab needed.
    const tabScale = Math.min(...tabButtons.map((b) => b.labelScale));
    for (const b of tabButtons) b.matchLabelScale(tabScale);
    if (this.shopTab === 'shields') this.buildShieldRow(top + 150 + tabRowsPx);
    else if (this.shopTab === 'powers') this.buildPowers(top + 138 + tabRowsPx);
    else this.buildLooks(this.shopTab, top + 120 + tabRowsPx);
    const message = this.add
      .text(width / 2, top + panelHeight - 82, this.shopMessage, {
        ...TEXT,
        fontSize: '16px',
        strokeThickness: 3,
        color: '#ffe36b',
        align: 'center',
        wordWrap: { width: Math.min(width - 24, 440) - 32 },
      })
      .setOrigin(0.5);
    this.panelObjects.push(message);
  }

  /** One row per superpower (its length now and next, and the upgrade), then the power charge. */
  private buildPowers(rowTop: number): void {
    const { progress } = this.store.save;
    const { width } = this.scale;
    const panelWidth = Math.min(width - 24, 440);
    const left = width / 2 - panelWidth / 2 + 16;
    const right = width / 2 + panelWidth / 2 - 16;
    const seconds = (ticks: number): string => (ticks / TICKS_PER_SECOND).toFixed(1);
    const small = { ...TEXT, fontSize: '13px', fontStyle: 'normal', strokeThickness: 3 };
    POWERS.forEach((power, i) => {
      const y = rowTop + i * POWER_ROW_PX;
      const level = progress.powerLevels[power];
      const price = upgradePrice(progress, power);
      const now = powerTicks(power, level);
      const g = this.add.graphics();
      g.fillStyle(POWER_COLORS[power], 1).fillCircle(left + 18, y, 15);
      g.lineStyle(2, 0xffffff, 1).strokeCircle(left + 18, y, 15);
      for (let k = 0; k < POWER_MAX_LEVEL; k++) g.fillStyle(k < level ? 0xffe36b : 0xffffff, k < level ? 1 : 0.25).fillCircle(left + 46 + k * 12, y + 13, 4);
      const name = this.add.text(left + 42, y - 9, POWER_NAMES[power], { ...TEXT, fontSize: '17px', strokeThickness: 3 }).setOrigin(0, 0.5);
      const detail = price === null ? `${seconds(now)} s  ·  top level` : `${seconds(now)} s  →  ${seconds(powerTicks(power, level + 1))} s`;
      const length = this.add.text(left + 86, y + 13, detail, small).setOrigin(0, 0.5);
      const buy = new Button(this, price === null ? 'Max' : `${price}`, { width: 96, height: 42, color: 0xffb020, fontPx: 18 }, () => this.buyUpgrade(power));
      buy.setPosition(right - 48, y).setEnabled(price !== null);
      if (price !== null) buy.add(this.add.image(30, -1, COIN_TEXTURE).setDisplaySize(18, 18));
      this.panelObjects.push(g, name, length, buy);
    });
    const y = rowTop + POWERS.length * POWER_ROW_PX + 12;
    const name = this.add
      .text(left, y - 10, `Power charge  (${progress.charges} / ${MAX_CHARGES})`, { ...TEXT, fontSize: '17px', strokeThickness: 3 })
      .setOrigin(0, 0.5);
    const about = this.add.text(left, y + 12, 'Start a round holding a power', small).setOrigin(0, 0.5);
    const buy = new Button(this, `${CHARGE_PRICE}`, { width: 96, height: 42, color: 0xffb020, fontPx: 18 }, () => this.buyCharge());
    buy.setPosition(right - 48, y).setEnabled(progress.charges < MAX_CHARGES);
    buy.add(this.add.image(30, -1, COIN_TEXTURE).setDisplaySize(18, 18));
    this.panelObjects.push(name, about, buy);
  }

  private buyUpgrade(power: Power): void {
    const result = buyUpgrade(this.store.save.progress, power);
    if (result.ok) {
      this.store.update((save) => ({ ...save, progress: result.progress }));
      this.shopMessage = `${POWER_NAMES[power]} upgraded!`;
    } else {
      this.shopMessage = result.reason === 'full' ? 'Already at the top level' : 'Not enough coins: clear rounds to earn more';
    }
    this.open('shop');
  }

  private buyCharge(): void {
    const result = buyCharge(this.store.save.progress);
    if (result.ok) {
      this.store.update((save) => ({ ...save, progress: result.progress }));
      this.shopMessage = 'Charge bought: a round starts with a power';
    } else {
      this.shopMessage = result.reason === 'full' ? `You can hold ${MAX_CHARGES} charges` : 'Not enough coins: clear rounds to earn more';
    }
    this.open('shop');
  }

  private buildShieldRow(rowY: number): void {
    const { progress } = this.store.save;
    const { width } = this.scale;
    const panelWidth = Math.min(width - 24, 440);
    const panelLeft = width / 2 - panelWidth / 2;
    const textX = panelLeft + 76;
    const icon = this.add.image(panelLeft + 40, rowY, SHIELD_TEXTURE).setDisplaySize(52, 52);
    const name = this.add
      .text(textX, rowY - 14, `Shield  (${progress.shields} / ${MAX_SHIELDS})`, { ...TEXT, fontSize: '20px', strokeThickness: 4 })
      .setOrigin(0, 0.5);
    const about = this.add
      .text(textX, rowY + 4, 'Revive on the spot, keep your echoes', {
        ...TEXT,
        fontSize: '14px',
        fontStyle: 'normal',
        strokeThickness: 3,
        wordWrap: { width: panelLeft + panelWidth - textX - 12 },
      })
      .setOrigin(0, 0);
    const buy = new Button(this, `Buy  ${SHIELD_PRICE}`, { width: 150, height: 50, color: 0xffb020, fontPx: 20 }, () => this.buyShield());
    buy.setPosition(width / 2, rowY + 80);
    buy.add(this.add.image(52, -2, COIN_TEXTURE).setDisplaySize(20, 20));
    this.panelObjects.push(icon, name, about, buy);
  }

  /** A 3 x 2 grid of colours or hats: preview, name, and price, star goal or state. */
  private buildLooks(kind: CosmeticKind, gridTop: number): void {
    const { progress } = this.store.save;
    const items = COSMETICS.filter((item) => item.kind === kind);
    const columns = 3;
    const tileW = Math.min(SHOP_TILE_W, (Math.min(this.scale.width - 24, 440) - 24 - (columns - 1) * SHOP_GAP_PX) / columns);
    const left = this.scale.width / 2 - ((columns - 1) * (tileW + SHOP_GAP_PX)) / 2;
    items.forEach((item, i) => {
      const x = left + (i % columns) * (tileW + SHOP_GAP_PX);
      const y = gridTop + SHOP_TILE_H / 2 + Math.floor(i / columns) * (SHOP_TILE_H + SHOP_GAP_PX);
      const worn = progress.equipped[kind] === item.id;
      const tile = new Button(this, '', { width: tileW, height: SHOP_TILE_H, color: worn ? 0x6b5ca5 : 0x3a2f5c }, () => this.pickLook(item));
      tile.setPosition(x, y);
      const alpha = isOwned(progress, item) ? 1 : 0.55;
      if (kind === 'echo') {
        // An echo in this skin, in the first field's echo tint.
        const echo = this.add.image(x, y - 14, echoTexture(item.id)).setDisplaySize(62, 62).setTint(themeFor(1).ghostTint).setAlpha(alpha).setDepth(1);
        const name = this.add.text(x, y + 26, item.name, { ...TEXT, fontSize: '14px', strokeThickness: 3 }).setOrigin(0.5).setDepth(1);
        const state = this.add
          .text(x, y + 42, this.lookState(progress, item, worn), { ...TEXT, fontSize: '13px', fontStyle: 'normal', strokeThickness: 3, color: '#ffe36b' })
          .setOrigin(0.5)
          .setDepth(1);
        if (state.width > tileW - 8) state.setScale((tileW - 8) / state.width);
        this.panelObjects.push(tile, echo, name, state);
        return;
      }
      const look =
        kind === 'colour'
          ? { colour: item.id, hat: null, trail: null, echo: null }
          : kind === 'hat'
            ? { colour: progress.equipped.colour, hat: item.id, trail: null, echo: null }
            : { colour: progress.equipped.colour, hat: null, trail: null, echo: null };
      const preview = new PlayerLook(this, look, 1);
      if (kind === 'trail') {
        // The trail streams out to the left of a small ghost.
        const g = this.add.graphics().setDepth(1);
        drawTrailPreview(g, item.id, x - 34, x + 6, y - 14, alpha);
        this.panelObjects.push(g);
        preview.place(x + 14, y - 14, 44, false, alpha);
      } else {
        preview.place(x, y - 14, 58, false, alpha);
      }
      const name = this.add.text(x, y + 26, item.name, { ...TEXT, fontSize: '14px', strokeThickness: 3 }).setOrigin(0.5).setDepth(1);
      const state = this.add
        .text(x, y + 42, this.lookState(progress, item, worn), { ...TEXT, fontSize: '13px', fontStyle: 'normal', strokeThickness: 3, color: '#ffe36b' })
        .setOrigin(0.5)
        .setDepth(1);
      // A long badge name shrinks to fit its tile.
      if (state.width > tileW - 8) state.setScale((tileW - 8) / state.width);
      this.panelObjects.push(tile, ...preview.parts, name, state);
    });
  }

  private lookState(progress: Progress, item: Cosmetic, worn: boolean): string {
    if (worn) return item.kind === 'colour' ? 'Worn' : 'Tap to remove';
    if (isOwned(progress, item)) return 'Tap to wear';
    if (item.stars !== undefined) return `${item.stars} stars`;
    if (item.badge !== undefined) return `Badge: ${BADGES.find((b) => b.id === item.badge)?.name ?? ''}`;
    return `${item.price} coins`;
  }

  /** Wears an owned look (a worn hat comes off), or buys one and wears it. */
  private pickLook(item: Cosmetic): void {
    const { progress } = this.store.save;
    let next: Progress | null = null;
    if (item.kind !== 'colour' && progress.equipped[item.kind] === item.id) {
      next = takeOff(progress, item.kind);
      this.shopMessage = '';
    } else if (isOwned(progress, item)) {
      next = equip(progress, item.id);
      this.shopMessage = '';
    } else {
      const bought = buyCosmetic(progress, item.id);
      if (bought.ok) {
        next = equip(bought.progress, item.id);
        this.shopMessage = `${item.name} bought!`;
      } else {
        this.shopMessage =
          bought.reason === 'locked'
            ? item.badge !== undefined
              ? `Earn the ${BADGES.find((b) => b.id === item.badge)?.name ?? ''} badge to unlock it`
              : `Earn ${item.stars ?? 0} stars to unlock it`
            : 'Not enough coins: clear rounds to earn more';
      }
    }
    if (next) {
      const chosen = next;
      this.store.update((save) => ({ ...save, progress: chosen }));
      this.player.setLook(chosen.equipped);
    }
    this.open('shop');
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
