// Play: runs rounds (levels) of the simulation at a fixed tick rate and draws them between ticks.
import { access, setAccess, textPx } from '../objects/access';
import Phaser from 'phaser';
import {
  BANNER_SKIP_AFTER_MS,
  CAMPAIGN_SEED,
  GHOST_PHASE_IN_TICKS,
  HINT_EVERY,
  HINT_TICKS,
  HIT_STOP_MS,
  BOSS_COIN_MULTIPLIER,
  KILLER_PATH_MS,
  REPLAY_END_MS,
  REPLAY_SPEED,
  HUNTER_TICKS_FLUSH,
  POP_COINS,
  ROUND_FADE_MS,
  CHAPTER_REWARD,
  COLLECT_ALL_BONUS,
  FIELD_COIN_VALUE,
  MODIFIER_COIN_PERCENT,
  ROUND_INTRO_MS,
  ROUND_QUIET_INTRO_MS,
  SPARK_RADIUS,
  SPEED_CAP,
  TICKS_PER_SECOND,
  VIBRATE_CATCH_MS,
  VIBRATE_DEATH_MS,
} from '../logic/config';
import { canPlayScored, currentStreak, dailyCoins, finishScored, startScored } from '../logic/daily';
import { comboBonus, dangerLevel, inWarning, isQuickCatch, nextCombo, timeLeft, warnBeep } from '../logic/feel';
import { addCoins, applyClear, nextUnplayedRound, spendShield, starsOf, starTimes } from '../logic/progress';
import { chapterFinished, chapterOf, chapterStars, claimChapters } from '../logic/chapters';
import { allCoinsCollected } from '../logic/coins';
import { goalFor, nextRound, radiusFor, roundSeed } from '../logic/rounds';
import { dailySeed, dayKey, weekKey } from '../logic/seed';
import { recordWeekly, weeklyBest, weeklySetup } from '../logic/weekly';
import { beatsBest, packInputs, raceLead, unpackInputs } from '../logic/race';
import { badgeReward, withBadgeRewards } from '../logic/cosmetics';
import { endlessCoins, endlessHazards, endlessRound, isDifficulty, recordEndless, type Difficulty, type Modifier } from '../logic/endless';
import { fieldFor, isWinding } from '../logic/fields';
import { createRun, step, type Run, type RunOptions, type StepResult } from '../logic/sim';
import { Ticker } from '../logic/ticker';
import { distanceSq, type MutableVec, type Vec } from '../logic/vec';
import { recordMission, type MissionEvent } from '../logic/missions';
import { bossFor, type Boss } from '../logic/boss';
import { hazardsFor } from '../logic/hazards';
import { powersShown, START_POWERS, type Power } from '../logic/powers';
import { spendCharge } from '../logic/shop';
import { newBadges } from '../logic/achievements';
import { shareText, type DailyEnd, type DailyResult } from '../logic/share';
import { applyStats, type BestKey, type CountKey } from '../logic/stats';
import { fieldHint, markSeen, nextHint, type Hint, type HintId } from '../logic/tutorial';
import { Arena, type GhostView, type HintDot } from '../objects/Arena';
import { HintBubble } from '../objects/HintBubble';
import { Joystick } from '../objects/Joystick';
import { POWER_COLORS, POWER_NAMES, PowerButton } from '../objects/PowerButton';
import { Music } from '../objects/Music';
import { Backdrop, themeFor } from '../objects/Backdrop';
import { Button } from '../objects/Button';
import { Controls } from '../objects/Controls';
import { Effects } from '../objects/Effects';
import { COMPACT_HEIGHT_PX, FONT, Hud, STROKE } from '../objects/Hud';
import { Sfx } from '../objects/Sfx';
import { SPARK_STAR_RADIUS_PX, SPARK_TEXTURE } from '../objects/textures';
import { storage, type SaveStore } from '../storage';

/**
 * intro: round banner; playing: ticks run; cleared and dead: result banner, then the next round;
 * choice: dead with a shield held, waiting for "Use shield" or "Retry".
 */
/** 'replay': the attempt just played, shown again at REPLAY_SPEED. */
type Phase = 'intro' | 'playing' | 'cleared' | 'dead' | 'choice' | 'paused' | 'replay';

/** A ghost step longer than this is the jump of a revive teleport: drawn without blending. */
const JUMP_SQ = (SPEED_CAP * 2) ** 2;

/** What the Menu asks Play to start. */
export interface PlayData {
  readonly round?: number;
  /** 'daily' plays today's scored try if it is still to play, otherwise unscored practice. */
  readonly mode?: 'rounds' | 'daily' | 'endless' | 'weekly';
  /** Endless mode's difficulty (normal by default). */
  readonly difficulty?: Difficulty;
}

/** rounds: the campaign; daily: today's scored endless try; practice: the same run, unscored; endless: random fields, no goal. */
type Mode = 'rounds' | 'daily' | 'practice' | 'endless' | 'weekly';

const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const MODIFIER_NAMES: Record<Modifier, string> = { mirror: 'Mirror', dark: 'Lights out', rush: 'Rush' };
/** The best try's ghost fades out over this many ticks where it died. */
const RIVAL_FADE_TICKS = 60;

/** Race your best: today's best daily try, played again beside the player. */
interface Rival {
  readonly run: Run;
  readonly inputs: readonly Vec[];
  readonly powerAt: ReadonlySet<number>;
  /** The next input to play. */
  index: number;
  /** Ticks since it died (or ran out of inputs). */
  goneTicks: number;
  /** Its catches in all. */
  readonly catches: number;
}

const QUICK_COLOR = '#ffe36b';
/** Half the height of the banner's buttons. */
const BUTTON_HALF_PX = 28;
/** Under this height "Watch replay" joins the button row when there is room across. */
const SHORT_SCREEN_PX = 480;
const CLOSE_COLOR = '#9ff0ff';
const HUNTER_COLOR = '#ff8a8a';
const MISSION_COLOR = '#ffe36b';
const BADGE_COLOR = '#7dff9a';
/** Mission and badge pops: top middle, clear of the banners. */
const REWARD_POP_Y = 92;
const MOVE_TO_START = 'Move to start';
const POWER_STAT: Record<Power, CountKey> = {
  freeze: 'freezeUsed',
  phase: 'phaseUsed',
  slow: 'slowUsed',
  magnet: 'magnetUsed',
  dash: 'dashUsed',
  decoy: 'decoyUsed',
};
/** The body class that shows the "Rotate your phone" cover. */
const ROTATE_CLASS = 'rotate-phone';

const BOSS_LINES: Record<Boss, string> = {
  drift: "The star won't sit still",
  shrink: 'The walls close in: stay off the red edge',
  rush: 'Rush: your echoes move 1.5x faster',
  dark: 'Lights out: you only see near you',
  reverse: 'Reverse: echoes walk your path backwards',
};


/** A 0xRRGGBB colour as the '#rrggbb' text styles take. */
function hexColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export class PlayScene extends Phaser.Scene {
  private round = 1;
  private store!: SaveStore; // set in create()
  private phase: Phase = 'intro';
  /** Real time left in the current banner, and spent in it, in ms. */
  private phaseLeftMs = 0;
  private phaseSpentMs = 0;
  /** A tap or Space/Enter asked to skip the banner. */
  private skipAsked = false;
  /** Death banner waiting for the hit-stop to end. */
  private deathBanner: readonly [string, string] | null = null;
  /** The phase a pause interrupted (intro or playing). */
  private pausedFrom: Phase = 'playing';
  /** The intro banner of this attempt, shown again when a pause during the intro ends. */
  private introBanner: readonly [string, string] = ['', ''];
  private resumeButton!: Button;
  private hint!: HintBubble;
  private joystick!: Joystick;
  private powerButton!: PowerButton;
  /** Stats counted but not saved yet. */
  private pendingAdd: Partial<Record<CountKey, number>> = {};
  private pendingBest: Partial<Record<BestKey, number>> = {};
  /** Ticks alive with a solid hunter out, not saved yet (for the hunter mission). */
  private hunterTicks = 0;
  private music!: Music;
  /** What the hint points at: the player, or a ghost index. */
  /** What the hint bubble points at: the player, a ghost (by index) or a spot on the field. */
  private hintOn: 'player' | number | Vec = 'player';
  /** A fresh run waits for the first move before its clock starts. */
  private waitForMove = false;
  /** The wait shows the first-time move hint (seen once moved), not just "Move to start". */
  private teachingMove = false;
  /** Real ms of this frame, 0 while paused: counts hints down. */
  private frameMs = 0;
  /** The run whose chaser was announced with a "Hunter!" pop. */
  private huntAnnounced: Run | null = null;
  /** Coins from "Quick!" and "Close!" pops in this attempt, paid when it ends. */
  private bonusCoins = 0;
  /** Shields spent in this attempt (a shielded clear earns 1 star). */
  private shieldsUsed = 0;
  private shieldButton!: Button;
  private retryButton!: Button;
  private homeButton!: Button;
  /** The death choice includes "Use shield". */
  private shieldOffered = false;
  private shareButton!: Button;
  private replayButton!: Button;
  /** Superpowers are part of this run (not in rounds too short for a streak, at first). */
  private powersOn = true;
  /** Endless mode's difficulty, and the modifiers of the run under way. */
  private difficulty: Difficulty = 'normal';
  private modifiers: readonly Modifier[] = [];
  /** The weekly challenge's week ("YYYY-Www"), fixed when the try starts. */
  private week = '';
  /** Quick catches in a row this attempt (src/logic/feel.ts nextCombo). */
  private combo = 0;
  /** The chapter celebration's objects while it shows. */
  private celebration: Phaser.GameObjects.GameObject[] = [];
  /** Race your best: today's best daily try, re-simulated a tick for each of the player's. */
  private rival: Rival | null = null;
  private nextButton!: Button;
  /** The stars of the round just cleared, to show again after a replay. */
  private clearedStars = 0;
  private clearedStarLabels: readonly string[] = [];
  private replayLabel!: Phaser.GameObjects.Text;
  /** How the current run was made, to replay it. */
  private runSeed = 0;
  private runOptions: RunOptions = {};
  /** The death banner on show, to put back after a replay. */
  private shownBanner: [string, string] | null = null;
  private replay: {
    readonly real: Run;
    readonly from: 'cleared' | 'choice';
    readonly banner: [string, string] | null;
    readonly reviveAt: ReadonlySet<number>;
    readonly powerAt: ReadonlySet<number>;
    index: number;
    /** Ms shown after the last input. */
    doneMs: number;
  } | null = null;
  /** The loop tick of each catch this attempt (for the daily's share squares). */
  private readonly catchTicks: number[] = [];
  /** The scored daily just ended, to share; null otherwise. */
  private dailyResult: DailyResult | null = null;
  private menuButton!: Button;
  /** Round asked for by the Menu, or null to continue the saved progress. */
  private askedRound: number | null = null;
  private mode: Mode = 'rounds';
  private run!: Run; // set in create(), before the first update()
  private previousDot!: Vec; // set with `run`
  private ticker!: Ticker;
  private backdrop!: Backdrop;
  private arena!: Arena;
  private controls!: Controls;
  private hud!: Hud;
  private sfx!: Sfx;
  private effects!: Effects;
  // Reused by every draw(), so that drawing allocates nothing.
  private readonly view = {
    dot: { x: 0, y: 0 },
    spark: null as Vec | null,
    ghosts: [] as GhostView[],
    timeLeft: null as number | null,
    warning: false,
    blink: false,
    spawns: [] as Vec[],
    hints: [] as HintDot[],
    hintCount: 0,
    killer: null as number | null,
    killerPath: null as Vec[] | null,
    killedMs: 0,
    power: null as Power | null,
    decoy: null as Vec | null,
    coin: null as Vec | null,
    time: 0,
    rival: null as (Vec & { alpha: number }) | null,
    edgeInset: 0,
  };
  /** Scene time of the last death by a ghost, in ms. */
  private killedAt = 0;
  private readonly ghostFrom: MutableVec = { x: 0, y: 0 };
  /** The run and ghost count view.spawns was taken for: they only change when a ghost is added. */
  private spawnsOf: { run: Run | null; ghosts: number } = { run: null, ghosts: -1 };

  constructor() {
    super('Play');
  }

  init(data: PlayData): void {
    this.mode = data.mode === 'daily' ? 'daily' : data.mode === 'endless' ? 'endless' : data.mode === 'weekly' ? 'weekly' : 'rounds';
    this.difficulty = isDifficulty(data.difficulty) ? data.difficulty : 'normal';
    this.askedRound = data.round !== undefined && Number.isInteger(data.round) && data.round >= 1 ? data.round : null;
  }

  create(): void {
    this.store = storage();
    setAccess(this.store.save.settings);
    this.round = this.askedRound ?? startRoundFromUrl() ?? nextUnplayedRound(this.store.save.progress);
    this.ticker = new Ticker();
    this.backdrop = new Backdrop(this);
    this.arena = new Arena(this, this.store.save.progress.equipped);
    // Settings: "Joystick on right" (saved as leftHanded) puts the stick on the right and the power button on the left.
    this.controls = new Controls(this, this.store.save.settings.leftHanded, () => {
      // A finger can drag the ghost while it is on the field and steerable.
      if (this.phase !== 'playing' && this.phase !== 'intro') return null;
      const { dot } = this.view;
      return { x: this.arena.screenX(dot), y: this.arena.screenY(dot), radiusPx: this.arena.playerRadiusPx };
    });
    this.joystick = new Joystick(this);
    this.powerButton = new PowerButton(this, this.sys.game.device.input.touch, () => this.usePower());
    this.hud = new Hud(this);
    this.sfx = new Sfx();
    this.sfx.muted = !this.store.save.settings.sound;
    this.music = new Music(this.sfx);
    this.music.setEnabled(this.store.save.settings.music);
    this.music.setVolume(this.store.save.settings.musicVolume);
    this.effects = new Effects(this);
    this.hint = new HintBubble(this);
    const buttonStyle = { width: 200, height: 56, fontPx: 22 };
    this.shieldButton = new Button(this, '', { ...buttonStyle, color: 0x3d8bff }, () => this.useShield()).setDepth(12);
    this.retryButton = new Button(this, 'Retry', { ...buttonStyle, color: 0xff7a59 }, () => this.retry()).setDepth(12);
    this.homeButton = new Button(this, 'Menu', { ...buttonStyle, color: 0x6b5ca5 }, () => this.choiceReady() && this.toMenu()).setDepth(12);
    this.nextButton = new Button(this, 'Next round', { ...buttonStyle, color: 0x3fae5a }, () => this.choiceReady() && this.goNext()).setDepth(12);
    this.replayButton = new Button(this, 'Watch replay', { width: 170, height: 44, color: 0x4a3d78, fontPx: 18 }, () => this.startReplay())
      .setDepth(12)
      .setVisible(false);
    this.replayLabel = this.add
      .text(0, 0, `Replay ${REPLAY_SPEED}x  ·  tap to skip`, { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffe36b', stroke: STROKE, strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    this.shareButton = new Button(this, 'Share', { ...buttonStyle, color: 0x2e9e8f }, () => this.choiceReady() && this.share()).setDepth(12);
    this.resumeButton = new Button(this, 'Resume', { ...buttonStyle, color: 0x3fae5a }, () => this.choiceReady() && this.resume()).setDepth(12);
    this.menuButton = new Button(this, 'II', { width: 52, height: 42, color: 0x6b5ca5, fontPx: 20 }, () => this.pause()).setDepth(12);
    this.showChoice(false);
    this.layout(this.scale.width, this.scale.height);
    if (this.mode === 'rounds') this.startRound();
    else if (this.mode === 'endless') this.startEndless();
    else if (this.mode === 'weekly') this.startWeekly();
    else this.startDaily();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.askSkip, this);
    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.onKey, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    // Switching apps or tabs pauses the run instead of losing it.
    this.game.events.on(Phaser.Core.Events.BLUR, this.pause, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.pause, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.pause, this);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.pause, this);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      document.body.classList.remove(ROTATE_CLASS);
      this.music.destroy();
      this.sfx.destroy();
    });

    this.checkRotation();
    this.draw();
    window.__GAME_READY__ = true;
  }

  /** A phone held upright: play needs it turned sideways. */
  private upright(): boolean {
    return this.sys.game.device.input.touch && window.matchMedia('(pointer: coarse)').matches && this.scale.height > this.scale.width;
  }

  /** Upright, the run pauses and the page's "Rotate your phone" cover shows (index.html). */
  private checkRotation(): void {
    const upright = this.upright();
    document.body.classList.toggle(ROTATE_CLASS, upright);
    if (upright) this.pause();
  }

  override update(): void {
    // The raw delta: Phaser's smoothed one would make ticks drift from real time.
    const delta = this.game.loop.rawDelta;
    this.frameMs = this.phase === 'paused' ? 0 : delta;
    if (this.phase === 'playing') this.tick(delta);
    else if (this.phase === 'replay') this.tickReplay(delta);
    else this.wait(delta);
    this.draw();
  }

  private tick(delta: number): void {
    const ticks = this.ticker.advance(delta);
    const inputs = this.controls.take(ticks, this.arena.radiusPx);
    if (this.waitForMove) {
      // Nothing ticks, not even the timer, until the player moves.
      if (inputs.every((v) => v.x === 0 && v.y === 0)) return;
      this.waitForMove = false;
      this.hint.hide();
      if (this.teachingMove) this.markHint('move');
      else this.showFieldHint();
    }
    for (const input of inputs) {
      this.previousDot = this.run.dot;
      // A pickup moves the run on to the next spark: keep the one that may be caught.
      const spark = this.run.spark;
      const result = step(this.run, input);
      this.stepRival();
      if (result) this.react(result, spark);
      this.publishState();
      if (this.phase !== 'playing') break;
    }
  }

  /** The best try's next tick, with its power uses where they were. */
  private stepRival(): void {
    const rival = this.rival;
    if (!rival) return;
    if (rival.run.over || rival.index >= rival.inputs.length) {
      rival.goneTicks += 1;
      return;
    }
    if (rival.powerAt.has(rival.index)) rival.run.usePower();
    rival.run.step(rival.inputs[rival.index] ?? { x: 0, y: 0 });
    rival.index += 1;
  }

  /** Sound, effects, rewards and phase changes for one simulated tick. */
  private react(result: StepResult, spark: Vec): void {
    const { settings } = this.store.save;
    // Practice is unscored: its pops show without coins.
    const pop = this.mode === 'practice' ? 0 : POP_COINS;
    const popText = pop > 0 ? ` +${pop}` : '';
    this.stat('playTicks');
    if (result.coin) {
      // Practice pays nothing, as for pops.
      const value = this.mode === 'practice' ? 0 : FIELD_COIN_VALUE;
      this.bonusCoins += value;
      this.sfx.coin();
      this.popAtPlayer(value > 0 ? `+${value}` : 'Coin!', QUICK_COLOR);
      this.stat('fieldCoins');
    }
    if (result.onPad) this.sfx.pad();
    if (result.teleported) {
      this.sfx.portal();
      this.arena.popPlayer(this.time.now);
    }
    this.bestStat('mostEchoes', this.run.ghostCount);
    if (result.nearMiss && !result.death) {
      this.bonusCoins += pop;
      this.sfx.pop();
      this.popAtPlayer(`Close!${popText}`, CLOSE_COLOR);
      this.mission('close');
      this.stat('nearMisses');
    }
    const { chaser: hunter } = this.run;
    if (hunter !== null && !result.death && this.run.ghostSolid(hunter, result.tick)) {
      this.hunterTicks += 1;
      if (this.hunterTicks >= HUNTER_TICKS_FLUSH) this.flushHunter();
    }
    const { chaser } = this.run;
    if (chaser !== null && result.tick === GHOST_PHASE_IN_TICKS && this.huntAnnounced !== this.run) {
      // Once a run: the moment the chaser starts to move.
      this.huntAnnounced = this.run;
      this.sfx.hunter();
      const hint = nextHint(this.store.save.seen, 'hunter-moves');
      if (hint) {
        this.showHint(hint, chaser);
      } else {
        const at = this.run.ghostPosition(chaser, result.tick);
        this.effects.pop('Hunter!', this.arena.screenX(at), this.arena.screenY(at) - this.arena.unitsToPx(900), HUNTER_COLOR);
      }
    }
    if (result.earned) {
      const name = POWER_NAMES[result.earned];
      this.sfx.shield();
      this.effects.vibrate(VIBRATE_CATCH_MS, settings.vibration);
      const hint = nextHint(this.store.save.seen, 'first-power');
      if (hint) this.showHint(hint, 'player');
      else this.effects.pop(`${name} ready!`, this.scale.width / 2, this.hud.rowY - 30, hexColor(POWER_COLORS[result.earned]));
    }
    if (result.pickedSpark && !result.cleared && this.run.ghostCount === 1) {
      const hint = nextHint(this.store.save.seen, 'first-echo');
      if (hint) this.showHint(hint, 0);
    }
    if (result.pickedSpark) {
      this.effects.starBurst(this.arena.screenX(spark), this.arena.screenY(spark), this.burstScale());
      this.arena.popPlayer(this.time.now);
      this.effects.vibrate(VIBRATE_CATCH_MS, settings.vibration);
      const quick = isQuickCatch(result.tick);
      this.combo = nextCombo(this.combo, quick);
      if (quick) {
        // Quick catches in a row: a combo, paying a little more each time (not in practice).
        const extra = pop > 0 ? comboBonus(this.combo) : 0;
        this.bonusCoins += pop + extra;
        const combo = this.combo >= 2 ? `  Combo x${this.combo}${extra > 0 ? ` +${extra}` : ''}` : '';
        this.popAtPlayer(`Quick!${popText}${combo}`, QUICK_COLOR);
        this.mission('quick');
        this.stat('quickCatches');
        this.bestStat('bestCombo', this.combo);
      }
      this.mission('catch');
      this.stat('catches');
      this.bestStat('bestCatchStreak', this.run.loopsSurvived);
    }

    if (result.cleared) {
      this.sfx.clear(result.loop);
      const reward = applyClear(this.store.save.progress, {
        round: this.round,
        sparkTicks: this.run.sparkTicks,
        shieldsUsed: this.shieldsUsed,
        bonusCoins: this.bonusCoins,
      });
      this.bonusCoins = 0;
      // A boss round pays its coins again (and again) on top.
      const bossExtra = this.run.boss ? reward.coins * (BOSS_COIN_MULTIPLIER - 1) : 0;
      // A chapter whose stars are now all earned pays its reward.
      // Every field coin picked up: a bonus on top.
      const allCoins = allCoinsCollected(this.run.coin, this.run.coinsPicked);
      const allBonus = allCoins ? COLLECT_ALL_BONUS : 0;
      if (allCoins) this.stat('allCoinRounds');
      if (this.run.boss) this.stat('bossClears');
      const claim = claimChapters(addCoins(reward.progress, bossExtra + allBonus), this.store.save.chapters);
      this.store.update((save) => ({ ...save, progress: claim.progress, chapters: claim.claimed }));
      const chapterLine = claim.paid.length > 0 ? `\nChapter ${claim.paid.join(', ')} complete!  +${CHAPTER_REWARD * claim.paid.length}` : '';
      // It waits for the player: next round, the menu or a replay.
      this.enter('cleared', 0);
      const shield = reward.shieldAwarded ? '  +1 shield' : '';
      const time = `Time ${seconds(this.run.sparkTicks)}`;
      const why = this.shieldsUsed > 0 ? `${time}  ·  a shield was used: 1 star` : time;
      const coinLine =
        (bossExtra > 0 ? `${coinText(reward.coins + bossExtra)} (boss x${BOSS_COIN_MULTIPLIER})` : coinText(reward.coins)) +
        (allCoins ? `  ·  All coins! +${COLLECT_ALL_BONUS}` : '');
      this.shownBanner = [this.run.boss ? `Boss round ${this.round} beaten!` : `Round ${this.round} cleared!`, `${why}\n${coinLine}${shield}${chapterLine}`];
      this.hud.banner(...this.shownBanner);
      this.clearedStars = reward.stars;
      // What each star takes, above it: the time to beat for the ones still missing.
      const [, two, three] = starTimes(this.round);
      this.clearedStarLabels = ['Clear', `< ${seconds(two)}`, `< ${seconds(three)}`];
      this.hud.showStars(reward.stars, this.clearedStarLabels);
      this.placeButtons();
      this.showChoice(true);
      // The first clear of a chapter's last round: a celebration over the clear banner.
      const finished = chapterFinished(this.round, reward.firstClear);
      if (finished !== null) this.celebrate(finished);
      this.stat('clears');
      this.flushHunter();
      this.mission('clear');
      if (reward.stars === 3) this.mission('clear-3-stars');
      if (this.round >= 5 && this.shieldsUsed === 0) this.mission('clear-5-no-shield');
    } else if (result.death) {
      const caught = result.death.cause === 'ghost';
      this.combo = 0;
      this.music.duck();
      const hunted = result.death.ghost !== null && result.death.ghost === this.run.chaser;
      const walls = result.death.cause === 'edge';
      this.stat(hunted ? 'deathsByHunter' : caught ? 'deathsByEcho' : walls ? 'deathsByEdge' : 'missedStars');
      this.flushHunter();
      if (caught) this.sfx.caught();
      else this.sfx.missed();
      this.effects.vibrate(VIBRATE_DEATH_MS, settings.vibration);
      const killer = result.death.ghost;
      const byHunter = killer !== null && killer === this.run.chaser;
      const title = byHunter ? 'Caught by the hunter' : caught ? 'Caught by your echo' : walls ? 'The walls closed in' : "Time's up!";
      if (killer !== null) this.showKiller(killer);
      // Frozen for the hit-stop first; then the shake, the banner and the choice buttons.
      this.enter('dead', HIT_STOP_MS);
      if (this.mode === 'rounds') {
        const coins = this.payBonus();
        this.deathBanner = [title, `Round ${this.round}${coins > 0 ? `  ·  ${coinText(coins)}` : ''}`];
      } else if (this.mode === 'endless') {
        this.deathBanner = [title, this.endEndless()];
      } else if (this.mode === 'weekly') {
        this.deathBanner = [title, this.endWeekly()];
      } else {
        this.deathBanner = [title, this.endDaily(byHunter ? 'hunter' : caught ? 'echo' : 'time')];
      }
    } else if (result.pickedSpark) {
      this.catchTicks.push(result.tick);
      this.sfx.star(result.loop);
    } else if (warnBeep(result.tick, this.run.loopTicks)) {
      this.sfx.warn();
    }
  }

  /** Counts down the banner, then moves on. No ticks run and finger motion is dropped. */
  private wait(delta: number): void {
    this.controls.discard();
    if (Number.isFinite(delta) && delta > 0) {
      this.phaseLeftMs -= delta;
      this.phaseSpentMs += delta;
    }
    if (this.deathBanner && this.phaseSpentMs >= HIT_STOP_MS) {
      this.effects.shake();
      const [title, line] = this.deathBanner;
      this.deathBanner = null;
      const { shields } = this.store.save.progress;
      this.shieldOffered = this.mode === 'rounds' && shields > 0 && this.run.ghostCount > 0;
      if (this.shieldOffered) {
        const echoes = this.run.ghostCount;
        this.hud.banner(title, `Keep your ${echoes} ${echoes === 1 ? 'echo' : 'echoes'} with a shield?`);
        this.shieldButton.setLabel(`Use shield (${shields})`);
        this.shownBanner = null;
      } else {
        this.hud.banner(title, line);
        this.shownBanner = [title, line];
      }
      this.enter('choice', 0);
      this.placeButtons();
      this.showChoice(true);
      this.publishState();
      return;
    }
    // A death, a clear or a pause waits for a button.
    if (this.phase === 'choice' || this.phase === 'paused' || this.phase === 'cleared') {
      this.skipAsked = false;
      return;
    }
    const skippable = this.phase === 'dead';
    if (skippable && this.skipAsked && this.phaseSpentMs >= BANNER_SKIP_AFTER_MS) this.phaseLeftMs = 0;
    this.skipAsked = false;
    if (this.phaseLeftMs > 0) return;
    if (this.phase === 'intro') {
      this.ticker = new Ticker();
      this.hud.hideBanner();
      this.enter('playing', 0);
      // A fresh run's clock starts with the player's first move; the very first one explains how.
      if (this.run.ghostCount === 0 && this.run.tick === 0) {
        const hint = this.mode === 'rounds' && this.round === 1 ? nextHint(this.store.save.seen, 'first-round-start') : null;
        this.teachingMove = hint !== null;
        if (hint) this.showHint(hint, 'player');
        else this.hint.show(MOVE_TO_START, 0);
        this.hintOn = 'player';
        this.waitForMove = true;
      }
    }
    this.publishState();
  }

  /** Rings the ghost that killed the dot and flashes its path. */
  private showKiller(ghost: number): void {
    this.view.killer = ghost;
    this.view.killerPath = this.run.ghostPath(ghost);
    this.killedAt = this.time.now;
  }

  /** Shares today's daily result: the share sheet where there is one (phones), else the clipboard. */
  private share(): void {
    const result = this.dailyResult;
    if (!result) return;
    const text = shareText(result);
    const say = (message: string): void => this.effects.pop(message, this.scale.width / 2, REWARD_POP_Y, MISSION_COLOR);
    if (typeof navigator.share === 'function') {
      // Closing the sheet without sharing rejects: nothing to say then.
      navigator.share({ text }).catch(() => undefined);
      return;
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => say('Copied! Paste it to a friend'),
        () => say("Couldn't copy"),
      );
      return;
    }
    say("Couldn't share here");
  }

  /** Saves the pop coins of this attempt; returns them. */
  private payBonus(): number {
    const coins = this.bonusCoins;
    this.bonusCoins = 0;
    if (coins > 0) this.store.update((save) => ({ ...save, progress: addCoins(save.progress, coins) }));
    return coins;
  }

  /**
   * Today's endless run on the daily seed. The scored try is saved as used the moment it starts;
   * once it is used, the same run is unscored practice.
   */
  private startDaily(): void {
    this.powersOn = true;
    const now = new Date();
    const today = dayKey(now);
    if (this.mode === 'daily' && !canPlayScored(this.store.save.daily, today)) this.mode = 'practice';
    if (this.mode === 'daily') {
      this.store.update((save) => ({ ...save, daily: startScored(save.daily, today) }));
      this.mission('daily');
      this.stat('dailiesPlayed');
      this.bestStat('bestDailyStreak', this.store.save.daily.streak);
    }
    const seed = dailySeed(now);
    // A field of its own for the day.
    const field = (seed % 8) + 1;
    const shape = fieldFor(field);
    const hazards = hazardsFor(field, shape);
    this.run = this.newRun(seed, { field: shape, hazards, fieldCoins: true });
    // Race today's best try, if there is one.
    const best = this.store.save.race;
    const inputs = best && best.day === today ? unpackInputs(best.inputs) : null;
    this.rival =
      best && inputs ? { run: createRun(seed, this.runOptions), inputs, powerAt: new Set(best.powerUses), index: 0, goneTicks: 0, catches: best.catches } : null;
    this.arena.setField(shape);
    this.arena.setHazards(hazards);
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
    this.clearKiller();
    this.hint.hide();
    this.waitForMove = false;
    this.bonusCoins = 0;
    this.shieldsUsed = 0;
    this.deathBanner = null;
    this.catchTicks.length = 0;
    this.dailyResult = null;
    this.showChoice(false);
    this.backdrop.show(field, 0, shape);
    this.music.setChapter(chapterOf(field));
    this.arena.setGhostTint(themeFor(field).ghostTint);
    this.enter('intro', ROUND_INTRO_MS * 2);
    this.introBanner =
      this.mode === 'daily'
        ? ['Daily challenge', 'One try today: catch as many stars as you can']
        : ['Daily practice', "Not scored: today's try is done"];
    this.hud.banner(...this.introBanner);
    this.publishState();
  }

  /**
   * An endless run: a random field (its hazards by difficulty), no goal, no shields. Each try is
   * scored: the best per difficulty and coins by catches.
   */
  private startEndless(): void {
    this.powersOn = true;
    const round = endlessRound(Phaser.Math.RND.between(0, 8));
    const shape = fieldFor(round);
    const hazards = endlessHazards(this.difficulty, hazardsFor(round, shape), shape);
    const seed = Phaser.Math.RND.between(0, 0x7fffffff);
    const { powerLevels } = this.store.save.progress;
    const mods = this.store.save.endless.modifiers;
    this.modifiers = mods;
    this.run = this.newRun(seed, {
      field: shape,
      hazards,
      powerLevels,
      difficulty: this.difficulty,
      fieldCoins: true,
      mirror: mods.includes('mirror'),
      rush: mods.includes('rush'),
    });
    this.rival = null;
    this.stat('endlessRuns');
    this.arena.setField(shape);
    this.arena.setHazards(hazards);
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
    this.clearKiller();
    this.hint.hide();
    this.waitForMove = false;
    this.bonusCoins = 0;
    this.shieldsUsed = 0;
    this.deathBanner = null;
    this.catchTicks.length = 0;
    this.dailyResult = null;
    this.showChoice(false);
    this.backdrop.show(round, 0, shape);
    this.music.setChapter(chapterOf(round));
    this.arena.setGhostTint(themeFor(round).ghostTint);
    const best = this.store.save.endless.best[this.difficulty];
    const modLine = mods.length > 0 ? `${mods.map((m) => MODIFIER_NAMES[m]).join(' + ')}  ·  +${MODIFIER_COIN_PERCENT * mods.length}% coins` : '';
    const bestLine = best > 0 ? `Best ${best}` : 'Every star adds an echo. How long can you last?';
    this.introBanner = [`Endless · ${DIFFICULTY_NAMES[this.difficulty]}`, modLine ? `${modLine}\n${bestLine}` : bestLine];
    this.enter('intro', ROUND_INTRO_MS);
    this.hud.banner(...this.introBanner);
    this.publishState();
  }

  /**
   * The weekly challenge: this week's field, hazards, twist and seed, the same on every try. No
   * goal, no shields: every star adds an echo until you die; the week's best is kept.
   */
  private startWeekly(): void {
    this.powersOn = true;
    this.week = weekKey(new Date());
    const setup = weeklySetup(this.week);
    const shape = fieldFor(setup.round);
    const hazards = hazardsFor(setup.round, shape);
    const { powerLevels } = this.store.save.progress;
    this.run = this.newRun(setup.seed, { field: shape, hazards, powerLevels, boss: setup.twist, fieldCoins: true });
    this.rival = null;
    this.stat('weeklyRuns');
    this.arena.setField(shape);
    this.arena.setHazards(hazards);
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
    this.clearKiller();
    this.hint.hide();
    this.waitForMove = false;
    this.bonusCoins = 0;
    this.shieldsUsed = 0;
    this.deathBanner = null;
    this.catchTicks.length = 0;
    this.dailyResult = null;
    this.showChoice(false);
    this.backdrop.show(setup.round, 0, shape);
    this.music.setChapter(chapterOf(setup.round));
    this.arena.setGhostTint(themeFor(setup.round).ghostTint);
    const best = weeklyBest(this.store.save.weekly, this.week);
    this.introBanner = ['Weekly challenge', `${BOSS_LINES[setup.twist]}\n${best > 0 ? `Best this week ${best}` : 'Every star adds an echo. Same field all week.'}`];
    this.enter('intro', ROUND_INTRO_MS);
    this.hud.banner(...this.introBanner);
    this.publishState();
  }

  /** Ends a weekly try: saves the week's best and the coins; returns the banner line. */
  private endWeekly(): string {
    const catches = this.run.loopsSurvived;
    const coins = endlessCoins(catches, 'normal') + this.bonusCoins;
    this.bonusCoins = 0;
    const newBest = catches > weeklyBest(this.store.save.weekly, this.week);
    this.store.update((save) => ({ ...save, weekly: recordWeekly(save.weekly, this.week, catches), progress: addCoins(save.progress, coins) }));
    this.bestStat('bestWeekly', catches);
    this.awardBadges();
    const best = weeklyBest(this.store.save.weekly, this.week);
    return `${catches} ${catches === 1 ? 'catch' : 'catches'}  ·  best this week ${best}\n${newBest && catches > 0 ? 'New best!  ' : ''}${coinText(coins)}`;
  }

  /** Ends an endless run: saves the best and the coins; returns the banner line. */
  private endEndless(): string {
    const catches = this.run.loopsSurvived;
    const coins = endlessCoins(catches, this.difficulty, this.modifiers) + this.bonusCoins;
    this.bonusCoins = 0;
    const newBest = catches > this.store.save.endless.best[this.difficulty];
    this.store.update((save) => ({ ...save, endless: recordEndless(save.endless, this.difficulty, catches), progress: addCoins(save.progress, coins) }));
    this.awardBadges();
    const best = this.store.save.endless.best[this.difficulty];
    return `${catches} ${catches === 1 ? 'catch' : 'catches'}  ·  best ${best}\n${newBest && catches > 0 ? 'New best!  ' : ''}${coinText(coins)}`;
  }

  /** Ends a daily or practice run: saves the scored result and coins; returns the banner line. `end`: how it ended, to share. */
  private endDaily(end: DailyEnd | null): string {
    const catches = this.run.loopsSurvived;
    const plural = catches === 1 ? 'catch' : 'catches';
    // Any try of the day, practice too, that catches more becomes the one to race.
    const day = dayKey(new Date());
    const beaten = this.rival !== null && catches > this.rival.catches;
    if (beatsBest(catches, day, this.store.save.race)) {
      const race = { day, inputs: packInputs(this.run.inputLog), powerUses: [...this.run.powerUses], catches };
      this.store.update((save) => ({ ...save, race }));
    }
    const raced = beaten ? '  ·  you beat your best try!' : '';
    if (this.mode === 'practice') {
      this.bonusCoins = 0;
      return `${catches} ${plural} (practice)${raced}`;
    }
    const today = dayKey(new Date());
    const streak = currentStreak(this.store.save.daily, today);
    const coins = dailyCoins(catches, streak) + this.bonusCoins;
    this.bonusCoins = 0;
    const newBest = catches > this.store.save.daily.best;
    this.store.update((save) => ({ ...save, daily: finishScored(save.daily, catches), progress: addCoins(save.progress, coins) }));
    this.awardBadges();
    if (end !== null) {
      const url = `${window.location.origin}${window.location.pathname}`;
      this.dailyResult = { day: today, catches, streak, catchTicks: [...this.catchTicks], end, powers: this.run.powerUses.length, url };
    }
    const { best } = this.store.save.daily;
    return `${catches} ${plural}  ·  best ${best}  ·  streak ${streak}\n${newBest ? 'New best!  ' : ''}${coinText(coins)}`;
  }

  /** A fresh run for the current round: dot at the start, no ghosts, intro banner. */
  private startRound(): void {
    const goal = goalFor(this.round);
    const field = fieldFor(this.round);
    // Shop upgrades last longer; a power charge starts the attempt holding a power. Rounds too short
    // for a streak leave powers out, until the player has met them in a later round.
    const { powerLevels, charges, stars } = this.store.save.progress;
    this.powersOn = powersShown(this.round, stars);
    const startPower = this.powersOn && charges > 0 ? Phaser.Math.RND.pick([...START_POWERS]) : null;
    const hazards = hazardsFor(this.round, field);
    const boss = bossFor(this.round);
    this.run = this.newRun(roundSeed(CAMPAIGN_SEED, this.round), { goal, field, powerLevels, startPower, hazards, boss, radius: radiusFor(this.round), fieldCoins: true });
    this.rival = null;
    this.arena.setField(field);
    this.arena.setHazards(hazards);
    this.previousDot = this.run.dot;
    this.view.ghosts.length = 0;
    this.clearKiller();
    this.hint.hide();
    this.waitForMove = false;
    this.bonusCoins = 0;
    this.shieldsUsed = 0;
    this.deathBanner = null;
    this.catchTicks.length = 0;
    this.dailyResult = null;
    this.showChoice(false);
    // Already showing after a clear, which crossfades it in; at once on the first round.
    this.backdrop.show(this.round, 0, field);
    this.music.setChapter(chapterOf(this.round));
    this.arena.setGhostTint(themeFor(this.round).ghostTint);
    // Just the round, unless it is a boss round. New hazards are explained once, by a hint (fieldHint).
    const news = boss ? [BOSS_LINES[boss], `Beat it for ${BOSS_COIN_MULTIPLIER}x coins`] : [];
    this.introBanner = [boss ? `Round ${this.round} · Boss!` : `Round ${this.round}`, news.join('\n')];
    this.enter('intro', news.length > 0 ? ROUND_INTRO_MS : ROUND_QUIET_INTRO_MS);
    this.hud.banner(...this.introBanner);
    this.publishState();
  }

  private enter(phase: Phase, ms: number): void {
    this.phase = phase;
    this.phaseLeftMs = ms;
    this.phaseSpentMs = 0;
    this.skipAsked = false;
    // Frozen until ticks run again: draw the last tick as it is.
    this.previousDot = this.run.dot;
  }

  /** A tap or Space/Enter: skips a banner, or ends a replay. A tap on a button is only that button. */
  private askSkip(_pointer?: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[] = []): void {
    if (over.length > 0) return;
    if (this.phase === 'replay') {
      this.endReplay();
      return;
    }
    this.skipAsked = true;
  }

  /** A run, keeping how it was made so it can be replayed. */
  private newRun(seed: number, options: RunOptions): Run {
    this.runSeed = seed;
    this.runOptions = options;
    const run = createRun(seed, options);
    this.combo = 0;
    this.arena.setBodyRadius(run.radius);
    this.arena.setLightsOut(run.boss === 'dark' || (this.mode === 'endless' && this.modifiers.includes('dark')));
    return run;
  }

  /** Replays the attempt just played from its inputs (the rules are deterministic), at REPLAY_SPEED. */
  private startReplay(): void {
    if (this.phase !== 'choice' && this.phase !== 'cleared') return;
    const real = this.run;
    if (real.inputLog.length === 0) return;
    this.replay = {
      real,
      from: this.phase,
      banner: this.shownBanner,
      reviveAt: new Set(real.revives.map((r) => r.input)),
      powerAt: new Set(real.powerUses),
      index: 0,
      doneMs: 0,
    };
    this.run = createRun(this.runSeed, this.runOptions);
    this.showChoice(false);
    this.replayButton.setVisible(false);
    this.menuButton.setVisible(false);
    this.hud.hideBanner();
    this.clearKiller();
    this.view.ghosts.length = 0;
    this.ticker = new Ticker();
    this.enter('replay', 0);
    this.replayLabel.setVisible(true);
    this.publishState();
  }

  private tickReplay(delta: number): void {
    const replay = this.replay;
    if (!replay) return;
    const inputs = replay.real.inputLog;
    if (replay.index >= inputs.length) {
      replay.doneMs += delta;
      if (replay.doneMs >= REPLAY_END_MS) this.endReplay();
      return;
    }
    const ticks = this.ticker.advance(delta * REPLAY_SPEED);
    for (let k = 0; k < ticks && replay.index < inputs.length; k++) {
      const i = replay.index;
      if (replay.reviveAt.has(i) && !this.run.alive) this.run.revive();
      if (replay.powerAt.has(i)) this.run.usePower();
      this.previousDot = this.run.dot;
      const input = inputs[i] ?? { x: 0, y: 0 };
      const result = this.run.step(input);
      replay.index += 1;
      if (result?.pickedSpark) this.sfx.star(result.loop);
      if (result?.death?.ghost != null) this.showKiller(result.death.ghost);
    }
  }

  /** Back from a replay: to the choice it came from, or on to the next round after a clear. */
  private endReplay(): void {
    const replay = this.replay;
    if (!replay) return;
    this.replay = null;
    this.replayLabel.setVisible(false);
    this.run = replay.real;
    this.view.ghosts.length = 0;
    this.clearKiller();
    const killer = this.run.death?.ghost;
    if (killer != null) {
      this.showKiller(killer);
      // Its path has already flashed once.
      this.killedAt = this.time.now - KILLER_PATH_MS;
    }
    if (replay.banner) this.hud.banner(...replay.banner);
    this.enter(replay.from, 0);
    // Its buttons answer at once: the wait was had before the replay.
    this.phaseSpentMs = BANNER_SKIP_AFTER_MS;
    if (replay.from === 'cleared') this.hud.showStars(this.clearedStars, this.clearedStarLabels);
    this.placeButtons();
    this.showChoice(true);
    this.publishState();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    // A chapter celebration takes the first press.
    if (this.celebration.length > 0) {
      if (event.code === 'Enter' || event.code === 'Space' || event.code === 'Escape') this.endCelebration();
      return;
    }
    if (this.phase === 'replay') {
      this.endReplay();
      return;
    }
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (this.phase === 'paused') {
        if (this.choiceReady()) this.resume();
      } else if (this.canPause()) {
        this.pause();
      } else if (event.code === 'Escape' && this.choiceReady()) {
        this.toMenu();
      }
      return;
    }
    if (this.phase === 'paused') {
      if (event.code === 'Enter' || event.code === 'Space') {
        if (this.choiceReady()) this.resume();
      } else if (event.code === 'KeyR' && this.mode !== 'daily') {
        this.retry();
      }
    } else if (this.phase === 'cleared') {
      if ((event.code === 'Enter' || event.code === 'Space') && this.choiceReady()) this.goNext();
    } else if (this.phase === 'choice') {
      // Not S or the arrows: they move the player, and may still be held from play.
      if (event.code === 'Enter') {
        if (this.shieldOffered) this.useShield();
        else this.retry();
      } else if (event.code === 'KeyR' || event.code === 'Space') {
        this.retry();
      }
    } else if (this.phase === 'playing' && event.code === 'Space') {
      this.usePower();
    } else if (event.code === 'Space' || event.code === 'Enter') {
      this.askSkip();
    }
  }

  /** Leaves the attempt: coins from pops so far are kept. */
  private toMenu(): void {
    this.flushHunter();
    // Leaving the scored daily try ends it with the catches so far.
    if (this.mode === 'daily' && this.run.alive) this.endDaily(null);
    else if (this.mode === 'endless' && this.run.alive) this.endEndless();
    else if (this.mode === 'weekly' && this.run.alive) this.endWeekly();
    else if (this.mode === 'rounds') this.payBonus();
    this.scene.start('Menu');
  }

  /** The intro and play can be paused; banners after them wait anyway. */
  private canPause(): boolean {
    return this.phase === 'intro' || this.phase === 'playing';
  }

  /** Freezes the attempt with Resume, Retry and Menu. Does nothing outside the intro and play. */
  private pause(): void {
    if (!this.canPause()) return;
    this.flushHunter();
    this.pausedFrom = this.phase;
    this.music.setPlaying(false);
    this.controls.discard();
    this.enter('paused', 0);
    this.hud.banner('Paused', this.pausedLine());
    this.placeButtons();
    this.showChoice(true);
    this.publishState();
  }

  /** What the pause banner reminds: the round's goal, its star times and the best so far (or the run's best). */
  private pausedLine(): string {
    if (this.mode === 'daily') return "Menu ends today's try";
    if (this.mode === 'endless') {
      const best = this.store.save.endless.best[this.difficulty];
      return `${this.run.loopsSurvived} caught  ·  best ${best}`;
    }
    if (this.mode === 'weekly') return `${this.run.loopsSurvived} caught  ·  best this week ${weeklyBest(this.store.save.weekly, this.week)}`;
    if (this.mode !== 'rounds') return '';
    const goal = goalFor(this.round);
    const [, two, three] = starTimes(this.round);
    const best = starsOf(this.store.save.progress, this.round);
    const goalLine = `Goal: ${goal} ${goal === 1 ? 'echo' : 'echoes'} (${this.run.ghostCount} so far)`;
    // Narrow screens: short lines, no twist line (the intro said it).
    if (this.scale.width < 520) return `${goalLine}\n2 stars < ${seconds(two)}\n3 stars < ${seconds(three)}  ·  best ${best} / 3`;
    const twist = this.run.boss ? `${BOSS_LINES[this.run.boss]}\n` : '';
    return `${twist}${goalLine}\n2 stars < ${seconds(two)}  ·  3 stars < ${seconds(three)}  ·  best ${best} / 3`;
  }

  /** Back to where the pause stopped: the intro starts again, play goes on from the same tick. */
  private resume(): void {
    if (this.phase !== 'paused' || this.upright()) return;
    this.music.setPlaying(true);
    this.showChoice(false);
    this.controls.discard();
    this.ticker = new Ticker();
    if (this.pausedFrom === 'intro') {
      this.hud.banner(...this.introBanner);
      this.enter('intro', ROUND_INTRO_MS);
    } else {
      this.hud.hideBanner();
      this.enter('playing', 0);
    }
    this.publishState();
  }

  /** Spends a shield and goes on from the moment of death, with every echo still there. */
  private useShield(): void {
    if (!this.choiceReady() || !this.shieldOffered) return;
    const progress = spendShield(this.store.save.progress);
    if (!progress) return;
    this.store.update((save) => ({ ...save, progress }));
    this.shieldsUsed += 1;
    this.stat('shieldsUsed');
    this.run.revive();
    this.clearKiller();
    this.sfx.shield();
    this.showChoice(false);
    this.hud.hideBanner();
    this.controls.discard();
    this.ticker = new Ticker();
    this.enter('playing', 0);
    this.publishState();
  }

  /** The round again from 0 echoes; after the daily, unscored practice on the same run. */
  private retry(): void {
    if (!this.choiceReady()) return;
    // From a pause the attempt is cut short: its pop coins are kept, as when leaving.
    if (this.phase === 'paused' && this.mode === 'rounds') this.payBonus();
    this.showChoice(false);
    if (this.mode === 'rounds') {
      this.startRound();
    } else if (this.mode === 'endless') {
      // A run cut short from the pause still counts.
      if (this.run.alive) this.endEndless();
      this.startEndless();
    } else if (this.mode === 'weekly') {
      if (this.run.alive) this.endWeekly();
      this.startWeekly();
    } else {
      this.mode = 'practice';
      this.startDaily();
    }
  }

  /** The death choice or the pause is showing, long enough that a press was meant for it. */
  private choiceReady(): boolean {
    return (this.phase === 'choice' || this.phase === 'paused' || this.phase === 'cleared') && this.phaseSpentMs >= BANNER_SKIP_AFTER_MS;
  }

  /** From a clear's banner on to the next round, its field fading in. */
  private goNext(): void {
    if (this.phase !== 'cleared') return;
    const next = nextRound(this.round, 'cleared');
    this.backdrop.show(next, access.reducedMotion ? 0 : ROUND_FADE_MS, fieldFor(next));
    this.round = next;
    this.startRound();
    this.publishState();
  }

  /** The buttons of the death choice or the pause, in order. */
  private choiceButtons(): Button[] {
    if (this.phase === 'paused') {
      // A retry would throw away the scored daily try.
      return this.mode === 'daily' ? [this.resumeButton, this.homeButton] : [this.resumeButton, this.retryButton, this.homeButton];
    }
    if (this.phase === 'cleared') return [this.nextButton, this.homeButton];
    if (this.shieldOffered) return [this.shieldButton, this.retryButton, this.homeButton];
    return this.dailyResult ? [this.shareButton, this.retryButton, this.homeButton] : [this.retryButton, this.homeButton];
  }

  /** "Chapter N complete!": its stars, the reward for all of them and what comes next, with bursts of stars. */
  private celebrate(chapter: number): void {
    this.endCelebration();
    const { width, height } = this.scale;
    const panelWidth = Math.min(width - 32, 420);
    const panelHeight = 300;
    const top = height / 2 - panelHeight / 2;
    const { earned, most } = chapterStars(this.store.save.progress, chapter);
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.45).setInteractive().setDepth(20);
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x2b2148, 0.95).fillRoundedRect(width / 2 - panelWidth / 2, top, panelWidth, panelHeight, 18);
    g.lineStyle(4, 0xffd23f, 1).strokeRoundedRect(width / 2 - panelWidth / 2, top, panelWidth, panelHeight, 18);
    const text = (y: number, line: string, px: number, color = '#ffffff'): Phaser.GameObjects.Text =>
      this.add
        .text(width / 2, y, line, { fontFamily: FONT, fontStyle: 'bold', fontSize: `${textPx(px)}px`, color, stroke: STROKE, strokeThickness: 5, align: 'center' })
        .setOrigin(0.5)
        .setDepth(21);
    const title = text(top + 44, `Chapter ${chapter} complete!`, 28, '#ffe36b');
    const stars = text(top + 100, `${earned} / ${most}`, 26);
    const star = this.add.image(width / 2 + stars.width / 2 + 20, top + 100, SPARK_TEXTURE).setDisplaySize(34, 34).setDepth(21);
    const reward = text(top + 146, earned === most ? `Every star! +${CHAPTER_REWARD} coins` : `Earn all ${most} stars for +${CHAPTER_REWARD} coins`, 16);
    const next = text(top + 182, `Next: chapter ${chapter + 1}`, 18);
    const go = new Button(this, 'Continue', { width: 180, height: 50, color: 0x3fae5a, fontPx: 20 }, () => this.endCelebration()).setDepth(22);
    go.setPosition(width / 2, top + panelHeight - 50);
    this.celebration = [dim, g, title, stars, star, reward, next, go];
    // Bursts of stars round the panel (one only with reduced motion).
    const bursts = access.reducedMotion ? 1 : 6;
    for (let i = 0; i < bursts; i++) {
      this.time.delayedCall(i * 260, () => {
        if (this.celebration.length === 0) return;
        const x = width / 2 + Phaser.Math.RND.between(-panelWidth / 2, panelWidth / 2);
        const y = top + Phaser.Math.RND.between(0, panelHeight);
        this.effects.starBurst(x, y, 1.4);
      });
    }
    this.time.delayedCall(300, () => this.sfx.clear(1));
  }

  private endCelebration(): void {
    for (const object of this.celebration) object.destroy();
    this.celebration = [];
  }

  private showChoice(visible: boolean): void {
    const shown = visible ? this.choiceButtons() : [];
    for (const button of [this.nextButton, this.shieldButton, this.shareButton, this.resumeButton, this.retryButton, this.homeButton]) button.setVisible(shown.includes(button));
    // A finished attempt can be watched again (not while the shield is on offer: that comes first).
    const finished = (this.phase === 'choice' && !this.shieldOffered) || this.phase === 'cleared';
    this.replayButton.setVisible(visible && finished && this.run.inputLog.length > 0);
    this.retryButton.setLabel(this.mode === 'daily' && this.phase === 'choice' ? 'Practice' : 'Retry');
    this.menuButton.setVisible(!visible);
  }

  private popAtPlayer(text: string, color: string): void {
    const { dot } = this.view;
    this.effects.pop(text, this.arena.screenX(dot), this.arena.screenY(dot) - this.arena.unitsToPx(900), color);
  }

  /** Burst stars start at 80 % of the spark's size (the star is SPARK_STAR_RADIUS_PX in its texture). */
  private burstScale(): number {
    return (0.8 * this.arena.unitsToPx(SPARK_RADIUS)) / SPARK_STAR_RADIUS_PX;
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.layout(size.width, size.height);
    this.checkRotation();
    this.draw();
    this.publishState();
  }

  private layout(width: number, height: number): void {
    const { arena } = this;
    arena.layout(width, height);
    this.backdrop.layout({ width, height, cx: arena.centerXPx, cy: arena.centerYPx, r: arena.radiusPx });
    this.hud.layout(width, height);
    this.powerButton.layout(width, height, arena.halfWidthPx, this.store.save.settings.leftHanded);
    // Top-right corner below the band, across from the coins.
    this.menuButton.setPosition(width - 16 - 26, 56 + 6 + 21);
    this.placeButtons();
  }

  /** Side by side under the banner; stacked on narrow screens. */
  private placeButtons(): void {
    const { width, height } = this.scale;
    const shown = this.choiceButtons();
    // Short screens get narrower buttons, so "Watch replay" fits in their row.
    const buttonWidth = height < COMPACT_HEIGHT_PX ? 160 : 200;
    for (const button of [this.nextButton, this.shieldButton, this.shareButton, this.resumeButton, this.retryButton, this.homeButton]) {
      if (button.width !== buttonWidth) button.restyle({ width: buttonWidth });
    }
    const step = buttonWidth + 16;
    const stacked = width < shown.length * step + 16;
    // After a clear, under its stars (half a star, half a button and a gap).
    const offset = this.phase === 'cleared' ? 27 + BUTTON_HALF_PX + 10 : 0;
    // "Watch replay" goes under the row, or at its end on a short screen with room across.
    const replayInRow = !stacked && height < SHORT_SCREEN_PX && width >= (shown.length + 1) * step + 16;
    // (It may show only after this: room is kept whenever a finished attempt could offer it.)
    const replayBelow = (this.phase === 'choice' || this.phase === 'cleared') && !replayInRow;
    // Room the buttons take under the row; the banner moves up so they stay on screen.
    const rows = stacked ? shown.length : shown.length > 0 ? 1 : 0;
    const below = rows === 0 ? 0 : offset + (rows - 1) * 66 + BUTTON_HALF_PX + (replayBelow ? 64 : 0);
    this.hud.setRoomBelow(below);
    const y = this.hud.rowY + offset;
    const row = replayInRow ? [...shown, this.replayButton] : shown;
    row.forEach((button, i) => {
      if (stacked) button.setPosition(width / 2, y + i * 66);
      else button.setPosition(width / 2 + (i - (row.length - 1) / 2) * step, y);
    });
    if (!replayInRow) this.replayButton.setPosition(width / 2, stacked ? y + shown.length * 66 : y + 64);
    this.replayLabel.setPosition(width / 2, 92);
  }


  private draw(): void {
    const { run, view } = this;
    const alpha = this.phase === 'playing' ? this.ticker.alpha : 1;
    // The last simulated tick of this loop, and the one before it (no blending across loops).
    // A finished run stays at its last tick.
    const last = run.over ? run.tick : Math.max(0, run.tick - 1);
    const before = Math.max(0, last - 1);

    this.blend(this.previousDot, run.dot, alpha, view.dot);
    view.spark = run.cleared ? null : run.spark;
    view.timeLeft = run.cleared ? null : timeLeft(run.over ? run.tick + 1 : run.tick, run.loopTicks);
    view.warning = !run.cleared && inWarning(run.tick, run.loopTicks);
    view.blink = run.graceLeft > 0;
    view.killedMs = this.time.now - this.killedAt;
    this.fillHints(last);
    const steering = this.phase === 'playing' || this.phase === 'intro';
    if (steering) this.joystick.draw(this.controls.stick, this.sys.game.device.input.touch, this.scale.width, this.scale.height, this.store.save.settings.leftHanded);
    else this.joystick.hide();
    const active = run.over ? null : run.activePower;
    view.power = active?.power ?? null;
    view.decoy = run.over ? null : run.decoy;
    view.coin = run.over ? null : run.coin;
    view.time = run.time;
    const rival = this.phase === 'replay' ? null : this.rival;
    view.rival = rival ? { x: rival.run.dot.x, y: rival.run.dot.y, alpha: Math.max(0, 1 - rival.goneTicks / RIVAL_FADE_TICKS) } : null;
    view.edgeInset = run.over && run.death?.cause !== 'edge' ? 0 : run.edgeInset;
    this.powerButton.setVisible(steering && this.powersOn);
    if (steering) this.powerButton.draw({ held: run.heldPower, streak: run.streak, active }, this.time.now);
    while (view.ghosts.length < run.ghostCount) view.ghosts.push({ x: 0, y: 0, solid: false, chasing: false, danger: 0 });
    // The next echo's spot moves only when a loop starts or a revive restarts it.
    if (run !== this.spawnsOf.run || run.ghostCount !== this.spawnsOf.ghosts || run.tick <= 1) {
      const spot = run.nextEchoSpot();
      view.spawns = spot ? [spot] : [];
      this.spawnsOf = { run, ghosts: run.ghostCount };
    }
    for (let i = 0; i < view.ghosts.length; i++) {
      const ghost = view.ghosts[i]!; // i is below the length
      run.ghostPosition(i, last, ghost);
      ghost.solid = run.ghostSolid(i, last);
      ghost.chasing = i === run.chaser;
      run.ghostPosition(i, before, this.ghostFrom);
      // Nor across a revive teleport the ghost is replaying.
      if (distanceSq(this.ghostFrom, ghost) > JUMP_SQ) continue;
      this.blend(this.ghostFrom, ghost, alpha, ghost);
    }
    // The danger glow: only while you are steering, for solid echoes close to you.
    const glow = steering && !run.over;
    for (const ghost of view.ghosts) {
      ghost.danger = glow && ghost.solid ? dangerLevel(Math.sqrt(distanceSq(ghost, view.dot)), run.hitDistance) : 0;
    }
    this.music.setEchoes(run.ghostCount);
    this.arena.draw(view, this.time.now);
    this.placeHint();
    if (this.mode === 'rounds') this.hud.show(`Round ${this.round}`, `Echoes ${run.ghostCount} / ${goalFor(this.round)}`);
    else if (this.mode === 'endless') {
      const best = this.store.save.endless.best[this.difficulty];
      // Narrow screens drop the word, to keep clear of the title.
      const catches = best > 0 && this.scale.width < 520 ? `${run.loopsSurvived}` : `Catches ${run.loopsSurvived}`;
      this.hud.show(`Endless · ${DIFFICULTY_NAMES[this.difficulty]}`, best > 0 ? `${catches}  ·  best ${best}` : catches);
    } else if (this.mode === 'weekly') {
      const best = weeklyBest(this.store.save.weekly, this.week);
      const catches = best > 0 && this.scale.width < 520 ? `${run.loopsSurvived}` : `Catches ${run.loopsSurvived}`;
      this.hud.show('Weekly', best > 0 ? `${catches}  ·  best ${best}` : catches);
    } else {
      // Racing: the best try's catches at this tick, and whether you're ahead.
      const rival = this.rival;
      const lead = rival ? raceLead(run.loopsSurvived, rival.run.loopsSurvived) : 0;
      const race = rival ? `  ·  best ${rival.run.loopsSurvived}${lead > 0 ? ' ▲' : lead < 0 ? ' ▼' : ''}` : '';
      this.hud.show(this.mode === 'daily' ? 'Daily' : 'Practice', `Catches ${run.loopsSurvived}${race}`);
    }
    const { progress } = this.store.save;
    // Pop coins count at once, though they are saved when the attempt ends.
    this.hud.wallet(progress.coins + this.bonusCoins, progress.shields);
  }

  /** Uses the held superpower (the button or Space), only while the clock runs. */
  private usePower(): void {
    if (this.phase !== 'playing' || this.waitForMove || !this.powersOn) return;
    const power = this.run.heldPower;
    const charged = this.run.heldFromStart;
    if (power === null || !this.run.usePower()) return;
    if (charged) this.store.update((save) => ({ ...save, progress: spendCharge(save.progress) }));
    if (power === 'dash') this.sfx.dash();
    else if (power === 'decoy') this.sfx.decoy();
    else this.sfx.shield();
    this.effects.vibrate(VIBRATE_CATCH_MS, this.store.save.settings.vibration);
    this.popAtPlayer(`${POWER_NAMES[power]}!`, hexColor(POWER_COLORS[power]));
    this.stat(POWER_STAT[power]);
    this.publishState();
  }

  /** Counts a mission event; a mission it completes pays its coins at once, with a pop. */
  private mission(event: MissionEvent, n = 1): void {
    const before = this.store.save.missions;
    const { state, completed } = recordMission(before, dayKey(new Date()), event, n);
    if (state === before) return;
    const coins = completed.reduce((sum, m) => sum + m.coins, 0);
    this.store.update((save) => ({ ...save, missions: state, progress: coins > 0 ? addCoins(save.progress, coins) : save.progress }));
    completed.forEach((m, i) => {
      this.time.delayedCall(i * 700, () => {
        this.sfx.shield();
        this.effects.pop(`Mission done! +${m.coins}`, this.scale.width / 2, REWARD_POP_Y, MISSION_COLOR);
      });
    });
  }

  private stat(key: CountKey, n = 1): void {
    this.pendingAdd[key] = (this.pendingAdd[key] ?? 0) + n;
  }

  private bestStat(key: BestKey, value: number): void {
    if (value > (this.pendingBest[key] ?? 0)) this.pendingBest[key] = value;
  }

  /** Saves the stats counted since the last save (they are batched: play counts every tick). */
  private flushStats(): void {
    const changes = { add: this.pendingAdd, best: this.pendingBest };
    this.pendingAdd = {};
    this.pendingBest = {};
    const stats = applyStats(this.store.save.stats, changes);
    if (stats !== this.store.save.stats) this.store.update((save) => ({ ...save, stats }));
    this.awardBadges();
  }

  /** Badges the save now reaches: saved and paid at once, each with a pop. */
  private awardBadges(): void {
    const earned = newBadges(this.store.save.badges, this.store.save);
    if (earned.length === 0) return;
    const coins = earned.reduce((sum, b) => sum + b.coins, 0);
    this.store.update((save) => {
      const badges = [...save.badges, ...earned.map((b) => b.id)];
      // Some badges unlock a look too.
      return { ...save, badges, progress: withBadgeRewards(addCoins(save.progress, coins), badges) };
    });
    earned.forEach((badge, i) => {
      const unlock = badgeReward(badge.id);
      this.time.delayedCall(400 + i * 900, () => {
        this.sfx.shield();
        const extra = unlock ? `  ·  ${unlock.name} ${unlock.kind} unlocked` : '';
        this.effects.pop(`Badge: ${badge.name}! +${badge.coins}${extra}`, this.scale.width / 2, REWARD_POP_Y + 36, BADGE_COLOR);
      });
    });
  }

  /** Saves the hunter time (and the stats) counted so far. */
  private flushHunter(): void {
    this.flushStats();
    if (this.hunterTicks === 0) return;
    const ticks = this.hunterTicks;
    this.hunterTicks = 0;
    this.mission('hunter-tick', ticks);
  }

  /** Shows a first-time hint by the player or a ghost; timed hints count as seen at once. */
  private showHint(hint: Hint, on: 'player' | number | Vec): void {
    this.hint.show(hint.text, hint.ms);
    this.hintOn = on;
    if (hint.ms > 0) this.markHint(hint.id);
  }

  /** Once per save, what is new on this field: a hazard kind (pointed at the nearest one) or a winding path. */
  private showFieldHint(): void {
    const hazards = this.runOptions.hazards ?? [];
    const hint = fieldHint(
      this.store.save.seen,
      hazards.map((h) => h.kind),
      isWinding(this.run.field),
    );
    if (!hint) return;
    const dot = this.run.dot;
    let target: Vec | null = null;
    for (const h of hazards) if (h.kind === hint.id && (target === null || distanceSq(h, dot) < distanceSq(target, dot))) target = { x: h.x, y: h.y };
    this.showHint(hint, target ?? 'player');
  }

  private markHint(id: HintId): void {
    this.store.update((save) => ({ ...save, seen: markSeen(save.seen, id) }));
  }

  private placeHint(): void {
    if (!this.hint.visible) return;
    const live = this.run.alive && !this.run.cleared;
    if (!live) {
      this.hint.hide();
      return;
    }
    const on = this.hintOn;
    const at = on === 'player' ? this.view.dot : typeof on === 'number' ? this.view.ghosts[on] : on;
    if (!at) return;
    const arrowTo = this.hintOn === 'player' && this.waitForMove ? { x: this.arena.screenX(this.run.spark), y: this.arena.screenY(this.run.spark) } : null;
    this.hint.place(this.arena.screenX(at), this.arena.screenY(at), this.frameMs, this.time.now, arrowTo);
  }

  private clearKiller(): void {
    this.view.killer = null;
    this.view.killerPath = null;
  }

  /** Dots where each replaying ghost will be over the next HINT_TICKS, while the run is live. */
  private fillHints(last: number): void {
    const { run, view } = this;
    let n = 0;
    const live = run.alive && !run.cleared && (this.phase === 'playing' || this.phase === 'intro' || this.phase === 'paused');
    if (live) {
      for (let i = 0; i < run.ghostCount; i++) {
        if (i === run.chaser) continue;
        for (let k = HINT_EVERY; k <= HINT_TICKS; k += HINT_EVERY) {
          let dot = view.hints[n];
          if (!dot) {
            dot = { x: 0, y: 0, fade: 1 };
            view.hints.push(dot);
          }
          run.ghostPosition(i, last + k, dot);
          dot.fade = 1 - (0.75 * k) / HINT_TICKS;
          n += 1;
        }
      }
    }
    view.hintCount = n;
  }

  /** Writes the point `alpha` of the way from `from` to `to` into `out`, which may be `to`. */
  private blend(from: Vec, to: Vec, alpha: number, out: MutableVec): void {
    out.x = Phaser.Math.Linear(from.x, to.x, alpha);
    out.y = Phaser.Math.Linear(from.y, to.y, alpha);
  }

  private publishState(): void {
    const { run } = this;
    const { progress } = this.store.save;
    window.__GAME_STATE__ = {
      scene: 'Play',
      mode: this.mode,
      difficulty: this.mode === 'endless' ? this.difficulty : null,
      loopTicks: run.loopTicks,
      intro: this.introBanner,
      coin: run.coin ? { x: run.coin.x, y: run.coin.y } : null,
      coinsPicked: run.coinsPicked,
      race: this.rival ? { catches: this.rival.run.loopsSurvived, index: this.rival.index, alive: this.rival.run.alive } : null,
      seed: run.seed,
      round: this.round,
      loop: run.loop,
      goal: run.goal ?? 0,
      phase: this.phase,
      tick: run.tick,
      ghosts: run.ghostCount,
      alive: run.alive,
      // Highest round cleared: the star list only grows on a clear.
      score: progress.stars.length,
      coins: progress.coins,
      shields: progress.shields,
      spark: run.cleared ? null : { x: run.spark.x, y: run.spark.y },
      dot: { x: run.dot.x, y: run.dot.y },
      dotPx: { x: Math.round(this.arena.screenX(this.view.dot)), y: Math.round(this.arena.screenY(this.view.dot)) },
      music: { running: this.music.running, layers: this.music.layerNames, mood: this.music.moodNow },
      rotate: document.body.classList.contains(ROTATE_CLASS),
      power: { held: run.heldPower, streak: run.streak, active: run.activePower?.power ?? null },
      // Where each ghost is this tick (frame of its path, and whether it can kill), for tests.
      echoes: Array.from({ length: run.ghostCount }, (_, i) => ({
        ...run.ghostPosition(i, run.tick),
        frame: run.ghostFrame(i, run.tick),
        solid: run.ghostSolid(i, run.tick),
      })),
    };
  }
}

/**
 * `?round=N` starts at round N, on the dev server only (it would unlock rounds and free shields);
 * otherwise null (continue the saved progress).
 */
function startRoundFromUrl(): number | null {
  if (!import.meta.env.DEV) return null;
  const round = Number(new URLSearchParams(window.location.search).get('round'));
  return Number.isInteger(round) && round >= 1 ? round : null;
}

/** Ticks as seconds, such as "7.4 s". */
function seconds(ticks: number): string {
  return `${(ticks / TICKS_PER_SECOND).toFixed(1)} s`;
}

function coinText(coins: number): string {
  return `+${coins} ${coins === 1 ? 'coin' : 'coins'}`;
}
