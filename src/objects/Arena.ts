// Draws the sparks, ghosts and the player (the field and the arena edge are the Backdrop's). Takes arena units and places them on screen.
import Phaser from 'phaser';
import {
  ARENA_RADIUS,
  COIN_RADIUS,
  FIELD_HALF_W,
  ARENA_SCREEN_FRACTION,
  DOT_DRAW_SCALE,
  DOT_RADIUS,
  GHOST_BOB_FRACTION,
  GHOST_DRAW_SCALE,
  GHOST_PHASE_IN_ALPHA,
  GHOST_SOLID_ALPHA,
  HINT_ALPHA,
  HUD_BAND_PX,
  KILLER_PATH_MS,
  MAGNET_REACH,
  SPARK_RADIUS,
} from '../logic/config';
import type { FieldShape } from '../logic/fields';
import { barEnds, type Hazard } from '../logic/hazards';
import type { Power } from '../logic/powers';
import type { Look } from '../logic/progress';
import type { MutableVec, Vec } from '../logic/vec';
import { outlinesPx, partOfOutline } from './fieldOutlines';
import { access } from './access';
import { drawTrail, type TrailPoint } from './trails';
import { PlayerLook } from './PlayerLook';
import {
  GHOST_FIT_RADIUS_PX,
  COIN_TEXTURE,
  echoTexture,
  GHOST_TEXTURE,
  GHOST_TEXTURE_PX,
  SPARK_STAR_RADIUS_PX,
  SPARK_TEXTURE,
  SPARK_TEXTURE_PX,
} from './textures';

/** Bob and pulse speeds, in radians per ms. */
const BOB_SPEED = 0.004;
const PULSE_SPEED = 0.006;
const PULSE_FRACTION = 0.08;
/** Horizontal screen motion, in px, below which a ghost keeps facing the same way. */
const TURN_PX = 0.05;
/** The player swells this much for POP_MS after a catch. */
const POP_FRACTION = 0.35;
const POP_MS = 220;
const BLINK_MS = 110;
const TIMER_COLOR = 0xe8ecff;
const TIMER_WARN_COLOR = 0xff4d6d;
const TIMER_TRACK_COLOR = 0x1b1530;
/** The chasing ghost is drawn dark, over a pulsing red ring: no player colour looks like it. */
const CHASER_TINT = 0x4b3b78;
/** Ghost tints while a power holds them: icy for freeze, violet for slow-mo. */
const FREEZE_TINT = 0x8fe3ff;
const SLOW_TINT = 0xa99cff;
const MAGNET_COLOR = 0xffc93c;
const PAD_COLOR = 0x37e0c8;
const MUD_COLOR = 0x6b4a2b;
const MUD_DARK = 0x4a3119;
/** Spinning bars: a warm wooden orange with a dark rim, unlike every other hazard. */
const BAR_COLOR = 0xffb347;
const BAR_DARK = 0x7a4a12;
/** Ice: pale blue with white glints (centre offsets and lengths, in radii). Wind: white-blue streaks. */
const ICE_COLOR = 0xbfeeff;
const ICE_GLINTS: readonly (readonly [number, number, number])[] = [
  [-0.5, 0.2, 0.25],
  [0.05, -0.35, 0.3],
  [0.3, 0.4, 0.2],
];
const WIND_COLOR = 0x9fd6ff;
const WIND_STREAK = 0x2f8fe0;
/** Lights out (boss): the dark's colour and strength, the light's reach around the player (arena units), its texture. */
const DARK_COLOR = 0x080a18;
const DARK_ALPHA = 0.8;
const LIGHT_RADIUS = 6_500;
const LIGHT_TEXTURE = 'lights-out';
const LIGHT_TEXTURE_PX = 256;
/** Above the ghosts and the player, under the star and the coin (raised while it is dark) and the HUD. */
const DARK_DEPTH = 3;
const LIT_DEPTH = 4;
/** Darker blots in the mud: offset (in radii) and size. */
const MUD_SPOTS: readonly (readonly [number, number, number])[] = [
  [-0.35, -0.2, 0.22],
  [0.3, 0.25, 0.18],
  [0.15, -0.45, 0.12],
  [-0.1, 0.45, 0.14],
];
/** One colour per portal pair: violet, orange, sky blue (told apart in the colour-blind palette too). */
const PORTAL_COLORS = [0xb05cff, 0xff8a3d, 0x2fb7ff];
const EDGE_COLOR = 0xff2d55;
const DASH_COLOR = 0xff8a3d;
/** Trail: up to this many points, one each time the player has moved this many px; a longer jump starts it again. */
const TRAIL_POINTS = 14;
const TRAIL_STEP_PX = 4;
/** Moving less than this in a frame is standing still. */
const TRAIL_STILL_PX = 0.5;
const TRAIL_JUMP = 3;
const RIVAL_COLOR = 0xffd54a;
const RIVAL_ALPHA = 0.55;
/** Frames of the dash streak. */
const DASH_TRAIL = 8;
const CHASER_RING_COLOR = 0xff3b5c;
const KILLER_COLOR = 0xff2d55;
const KILLER_EDGE_COLOR = 0xffffff;
const HUNTER_SPIKES = 8;
/** Colour-blind palette (Okabe-Ito): the reds become orange and vermillion, told apart from greens by every common type. */
const DANGER_COLOR = 0xff3b3b;
const COLOUR_BLIND: ReadonlyMap<number, number> = new Map([
  [TIMER_WARN_COLOR, 0xe69f00],
  [EDGE_COLOR, 0xd55e00],
  [KILLER_COLOR, 0xd55e00],
  [CHASER_RING_COLOR, 0xe69f00],
  [DANGER_COLOR, 0xd55e00],
]);
/** A warning colour, in the colour-blind palette when that is on. */
function colour(base: number): number {
  return access.colourBlind ? (COLOUR_BLIND.get(base) ?? base) : base;
}
const SPAWN_MARK_COLOR = 0x1b1530;
const DANGER_ALPHA = 0.8;
const SPAWN_MARK_ALPHA = 0.4;
const SPAWN_MARK_DASHES = 8;

export interface GhostView extends MutableVec {
  /** Can kill this tick; otherwise it is phasing in after (re)starting its path. */
  solid: boolean;
  /** Hunts the player instead of replaying its path. */
  chasing: boolean;
  /** How close it is to touching you, 0 to 1: a red glow under it (src/logic/feel.ts dangerLevel). */
  danger: number;
}

/** One dot of a ghost's path hint; `fade` is 1 for the nearest, less further ahead. */
export interface HintDot extends MutableVec {
  fade: number;
}

export interface ArenaView {
  readonly dot: Vec;
  /** Run time in ticks: where the spinning bars are. */
  readonly time: number;
  /** null once the round is cleared. */
  readonly spark: Vec | null;
  readonly ghosts: readonly GhostView[];
  /** Share of the loop's time left (1 to 0), drawn as a ring on the arena edge; null hides it. */
  readonly timeLeft: number | null;
  /** The last seconds before a missed spark: the ring turns red. */
  readonly warning: boolean;
  /** Shield grace after a revive: the player blinks. */
  readonly blink: boolean;
  /** Where the next echo will appear: a dashed ring. */
  readonly spawns: readonly Vec[];
  /** Path hints: the first `hintCount` dots are drawn. */
  readonly hints: readonly HintDot[];
  readonly hintCount: number;
  /** After a death by a ghost: its index, its whole path, and ms since the death. */
  readonly killer: number | null;
  readonly killerPath: readonly Vec[] | null;
  readonly killedMs: number;
  /** The superpower in use, if any. */
  readonly power: Power | null;
  /** Decoy: the fake the hunter chases, while it lasts. */
  readonly decoy: Vec | null;
  /** This loop's field coin, until it is picked up. */
  readonly coin: Vec | null;
  /** Race your best: where today's best try is at this tick, and how much of it shows (it fades out where it died). */
  readonly rival: (Vec & { readonly alpha: number }) | null;
  /** Closing walls (boss): how far the deadly edge has come in, in units. */
  readonly edgeInset: number;
}

export class Arena {
  private centerX = 0;
  private centerY = 0;
  private radius = 0;
  private readonly spark: Phaser.GameObjects.Image;
  /** The dot's and the ghosts' radius in arena units (the run's: smaller in rounds with many echoes). */
  private bodyRadius = DOT_RADIUS;
  private lastWidth = 0;
  private lastHeight = 0;
  private readonly player: PlayerLook;
  /** The worn trail (a trail cosmetic's id), or none. */
  private readonly trail: string | null;
  /** The echoes' texture: the worn echo skin's. */
  private readonly echoKey: string;
  /** Recent screen positions of the player for the trail, oldest first; reused, never reallocated while playing. */
  private readonly trailPoints: TrailPoint[] = [];
  /** Race your best: a gold ghost of the best try, harmless. */
  private readonly rival: Phaser.GameObjects.Image;
  /** The loop's field coin. */
  private readonly coin: Phaser.GameObjects.Image;
  /** The decoy: a blinking copy of the player. */
  private readonly decoyLook: PlayerLook;
  /** Dash: the player's last few screen positions, for its streak. */
  private readonly dashTrail: { x: number; y: number }[] = [];
  /** Pooled: one image per ghost, reused across rounds. */
  private readonly ghosts: Phaser.GameObjects.Image[] = [];
  private ghostTint = 0xffffff;
  private readonly timer: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly hazardLayer: Phaser.GameObjects.Graphics;
  private hazards: readonly Hazard[] = [];
  private field: FieldShape = 'oval';
  /** The timer's line on screen: the middle of the outer border. */
  private timerLine: Phaser.Math.Vector2[] = [];
  private readonly timerPart: Phaser.Math.Vector2[] = [];
  /** The killer path last converted to screen points, and those points. */
  private killerPathOf: readonly Vec[] | null = null;
  private killerLine: Phaser.Math.Vector2[] = [];
  private playerPx = 0;
  /** Scene time of the last catch pop, in ms. */
  private poppedAt = -Infinity;
  /** Lights out: a hole of light around the player and the dark filled in around it; made on first use. */
  private darkness: Phaser.GameObjects.Image | null = null;
  private darkFill: Phaser.GameObjects.Graphics | null = null;
  private lightsOut = false;

  constructor(
    private readonly scene: Phaser.Scene,
    look: Look,
  ) {
    // On the arena edge, under the ghosts.
    this.timer = scene.add.graphics().setDepth(-1);
    // On the floor, under the marks and ghosts.
    this.hazardLayer = scene.add.graphics().setDepth(-1.5);
    this.marks = scene.add.graphics().setDepth(-1);
    this.spark = scene.add.image(0, 0, SPARK_TEXTURE);
    // Above everything, including ghosts added later.
    this.trail = look.trail;
    this.echoKey = echoTexture(look.echo);
    this.coin = scene.add.image(0, 0, COIN_TEXTURE).setDepth(0.5).setVisible(false);
    this.rival = scene.add.image(0, 0, GHOST_TEXTURE).setTint(RIVAL_COLOR).setDepth(0.8).setVisible(false);
    this.decoyLook = new PlayerLook(scene, look, 0.9);
    this.decoyLook.setVisible(false);
    this.player = new PlayerLook(scene, look, 1);
  }

  /** The field box's half height on screen (ARENA_RADIUS units), in px. */
  get radiusPx(): number {
    return this.radius;
  }
  /** The field box's half width on screen, in px. */
  get halfWidthPx(): number {
    return (this.radius * FIELD_HALF_W) / ARENA_RADIUS;
  }
  /** Arena centre on screen, in px. */
  get centerXPx(): number {
    return this.centerX;
  }
  get centerYPx(): number {
    return this.centerY;
  }

  /** The lights-out boss: dark but for a soft light around the player; the star and the coin still show. */
  setLightsOut(on: boolean): void {
    this.lightsOut = on;
    if (on && !this.darkness) {
      if (!this.scene.textures.exists(LIGHT_TEXTURE)) {
        const texture = this.scene.textures.createCanvas(LIGHT_TEXTURE, LIGHT_TEXTURE_PX, LIGHT_TEXTURE_PX);
        const ctx = texture?.getContext();
        if (texture && ctx) {
          const c = LIGHT_TEXTURE_PX / 2;
          const rgb = `${(DARK_COLOR >> 16) & 0xff}, ${(DARK_COLOR >> 8) & 0xff}, ${DARK_COLOR & 0xff}`;
          const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
          glow.addColorStop(0, `rgba(${rgb}, 0)`);
          glow.addColorStop(0.55, `rgba(${rgb}, 0)`);
          glow.addColorStop(1, `rgba(${rgb}, ${DARK_ALPHA})`);
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, LIGHT_TEXTURE_PX, LIGHT_TEXTURE_PX);
          texture.refresh();
        }
      }
      this.darkness = this.scene.add.image(0, 0, LIGHT_TEXTURE).setDepth(DARK_DEPTH);
      this.darkFill = this.scene.add.graphics().setDepth(DARK_DEPTH);
    }
    this.darkness?.setVisible(on);
    this.darkFill?.setVisible(on);
    this.spark.setDepth(on ? LIT_DEPTH : 0);
    this.coin.setDepth(on ? LIT_DEPTH : 0.5);
  }

  /** Lights out: the light follows the player at (x, y) on screen; the rest of the screen is dark. */
  private drawDark(x: number, y: number): void {
    const darkness = this.darkness;
    const fill = this.darkFill;
    if (!this.lightsOut || !darkness || !fill) return;
    const size = this.toPx(LIGHT_RADIUS * 2);
    darkness.setPosition(x, y).setDisplaySize(size, size);
    const left = x - size / 2;
    const top = y - size / 2;
    const w = this.lastWidth;
    const h = this.lastHeight;
    fill.clear().fillStyle(DARK_COLOR, DARK_ALPHA);
    fill.fillRect(0, 0, w, Math.max(0, top));
    fill.fillRect(0, top + size, w, Math.max(0, h - top - size));
    fill.fillRect(0, top, Math.max(0, left), size);
    fill.fillRect(left + size, top, Math.max(0, w - left - size), size);
  }

  /** Fits the arena into the screen below the HUD band. */
  layout(width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    const free = Math.max(0, height - HUD_BAND_PX);
    // The wide field box fills the height, unless the width runs out first.
    this.radius = (Math.min((width * ARENA_RADIUS) / FIELD_HALF_W, free) * ARENA_SCREEN_FRACTION) / 2;
    this.centerX = width / 2;
    this.centerY = HUD_BAND_PX + free / 2;
    this.playerPx = this.ghostSizePx(this.bodyRadius * DOT_DRAW_SCALE);
    const ghostPx = this.ghostSizePx(this.bodyRadius * GHOST_DRAW_SCALE);
    for (const ghost of this.ghosts) ghost.setDisplaySize(ghostPx, ghostPx);
    this.rival.setDisplaySize(this.playerPx, this.playerPx);
    this.layoutTimer();
    this.killerPathOf = null;
  }

  /** The field's shape, for the timer line along its edge. */
  setHazards(hazards: readonly Hazard[]): void {
    this.hazards = hazards;
  }

  /** Pads (bright, with chevrons), mud (dark blots) and portal pairs (swirling rings, one colour per pair). */
  private drawHazards(timeMs: number, runTime: number): void {
    const g = this.hazardLayer.clear();
    for (const h of this.hazards) {
      const x = this.placeX(h);
      const y = this.placeY(h);
      const r = this.toPx(h.r);
      if (h.kind === 'ice') {
        // A pale sheet with a few glints.
        g.fillStyle(ICE_COLOR, 0.6).fillCircle(x, y, r);
        g.lineStyle(Math.max(2, r * 0.05), 0xffffff, 0.9).strokeCircle(x, y, r);
        g.lineStyle(Math.max(2, r * 0.06), 0xffffff, 0.75);
        for (const [dx, dy, s] of ICE_GLINTS) g.lineBetween(x + dx * r, y + dy * r, x + (dx + s) * r, y + (dy - s) * r);
      } else if (h.kind === 'wind') {
        // A faint zone with streaks drifting the way it blows.
        g.fillStyle(WIND_COLOR, 0.3).fillCircle(x, y, r);
        g.lineStyle(Math.max(2, r * 0.04), WIND_STREAK, 0.55).strokeCircle(x, y, r);
        const length = Math.hypot(h.push.x, h.push.y) || 1;
        const ux = h.push.x / length;
        const uy = h.push.y / length;
        for (let k = 0; k < 4; k++) {
          const t = ((timeMs / 1_100 + k / 4) % 1) * 1.4 - 0.7;
          const across = (k - 1.5) * r * 0.32;
          const cx = x + ux * t * r - uy * across;
          const cy = y + uy * t * r + ux * across;
          g.lineStyle(Math.max(3, r * 0.06), WIND_STREAK, 0.85 * (1 - Math.abs(t) / 0.7));
          g.lineBetween(cx - ux * r * 0.22, cy - uy * r * 0.22, cx + ux * r * 0.22, cy + uy * r * 0.22);
        }
      } else if (h.kind === 'bar') {
        // Where it sweeps (faint), the bar itself (where the rules have it) and its hub.
        const [a, b] = barEnds(h, runTime);
        const w = this.toPx(h.w);
        g.fillStyle(BAR_COLOR, 0.08).fillCircle(x, y, r + w);
        g.lineStyle(w * 2 + 4, BAR_DARK, 0.9).lineBetween(this.placeX(a), this.placeY(a), this.placeX(b), this.placeY(b));
        g.lineStyle(w * 2, BAR_COLOR, 1).lineBetween(this.placeX(a), this.placeY(a), this.placeX(b), this.placeY(b));
        g.fillStyle(BAR_COLOR, 1).fillCircle(this.placeX(a), this.placeY(a), w).fillCircle(this.placeX(b), this.placeY(b), w);
        g.fillStyle(BAR_DARK, 1).fillCircle(x, y, w * 1.4);
        g.fillStyle(0xffffff, 0.85).fillCircle(x, y, w * 0.6);
      } else if (h.kind === 'pad') {
        g.fillStyle(PAD_COLOR, 0.28).fillCircle(x, y, r);
        g.lineStyle(Math.max(2, r * 0.08), PAD_COLOR, 0.85).strokeCircle(x, y, r);
        // Chevrons sliding the way the pad pushes.
        const length = Math.hypot(h.push.x, h.push.y) || 1;
        const ux = h.push.x / length;
        const uy = h.push.y / length;
        // A point `along` the push and `across` it, from the centre.
        const px = (along: number, across: number): number => x + ux * along - uy * across;
        const py = (along: number, across: number): number => y + uy * along + ux * across;
        const w = r * 0.36;
        for (let k = 0; k < 3; k++) {
          const t = ((timeMs / 700 + k / 3) % 1) * 2 - 1;
          const c = t * r * 0.5;
          g.lineStyle(Math.max(3, r * 0.1), 0xffffff, 0.3 + 0.65 * (1 - Math.abs(t)));
          g.beginPath();
          g.moveTo(px(c - w * 0.4, -w), py(c - w * 0.4, -w));
          g.lineTo(px(c + w * 0.4, 0), py(c + w * 0.4, 0));
          g.lineTo(px(c - w * 0.4, w), py(c - w * 0.4, w));
          g.strokePath();
        }
      } else if (h.kind === 'mud') {
        g.fillStyle(MUD_COLOR, 0.78).fillCircle(x, y, r);
        g.fillStyle(MUD_DARK, 0.7);
        for (const [dx, dy, s] of MUD_SPOTS) g.fillCircle(x + dx * r, y + dy * r, r * s);
        g.lineStyle(Math.max(2, r * 0.05), MUD_DARK, 0.9).strokeCircle(x, y, r);
      } else if (h.kind === 'portal') {
        const color = PORTAL_COLORS[h.pair % PORTAL_COLORS.length] ?? 0xb98cff;
        g.fillStyle(color, 0.25).fillCircle(x, y, r);
        for (let k = 0; k < 3; k++) {
          const a = timeMs * 0.004 + (k * Math.PI * 2) / 3;
          g.lineStyle(Math.max(2, r * 0.12), color, 0.9);
          g.beginPath();
          g.arc(x, y, r * (0.45 + k * 0.2), a, a + Math.PI * 0.9, false);
          g.strokePath();
        }
        g.lineStyle(Math.max(2, r * 0.06), 0xffffff, 0.8).strokeCircle(x, y, r);
      }
    }
  }

  /** The closing walls: a red band from the edge in, with a bright line where it ends. */
  private drawEdge(inset: number, timeMs: number): void {
    if (inset <= 0) return;
    const g = this.hazardLayer;
    const pxPerUnit = this.radius / ARENA_RADIUS;
    const band = outlinesPx(this.field, inset / 2, this.centerX, this.centerY, pxPerUnit);
    const line = outlinesPx(this.field, inset, this.centerX, this.centerY, pxPerUnit);
    g.lineStyle(inset * pxPerUnit, colour(EDGE_COLOR), 0.32);
    for (const points of band) g.strokePoints(points, true, true);
    g.lineStyle(3, colour(EDGE_COLOR), 0.75 + 0.25 * Math.sin(timeMs * 0.012));
    for (const points of line) g.strokePoints(points, true, true);
  }

  setField(shape: FieldShape): void {
    if (shape === this.field) return;
    this.field = shape;
    this.layoutTimer();
  }

  private layoutTimer(): void {
    // On the middle of the Backdrop's border (7 % of the radius wide).
    const edge = Math.max(8, this.radius * 0.07);
    const pxPerUnit = this.radius / ARENA_RADIUS;
    if (pxPerUnit <= 0) return;
    this.timerLine = outlinesPx(this.field, -edge / 2 / pxPerUnit, this.centerX, this.centerY, pxPerUnit)[0] ?? [];
  }

  /** Colour multiplied into every ghost (white ghosts by default). */
  setGhostTint(tint: number): void {
    this.ghostTint = tint;
    for (const ghost of this.ghosts) ghost.setTint(tint);
  }

  /** The player swells for a moment, from `timeMs` (scene time). */
  popPlayer(timeMs: number): void {
    this.poppedAt = timeMs;
  }

  /** The run's body radius: the player and the ghosts are drawn at it. */
  setBodyRadius(radius: number): void {
    if (radius === this.bodyRadius) return;
    this.bodyRadius = radius;
    this.layout(this.lastWidth, this.lastHeight);
  }

  /** Screen position of a point in arena units. */
  /** Half the player's drawn size, in px. */
  get playerRadiusPx(): number {
    return this.playerPx / 2;
  }

  screenX(at: Vec): number {
    return this.placeX(at);
  }
  screenY(at: Vec): number {
    return this.placeY(at);
  }
  /** Screen length of a distance in arena units. */
  unitsToPx(units: number): number {
    return this.toPx(units);
  }

  /** `timeMs` drives the bob and pulse only; it never changes where anything is in the rules. */
  draw(view: ArenaView, timeMs: number): void {
    const x = this.placeX(view.dot);
    this.face(this.player.body, x);
    const pop = (timeMs - this.poppedAt) / POP_MS;
    const swell = pop >= 0 && pop < 1 ? 1 + POP_FRACTION * Math.sin(Math.PI * pop) : 1;
    const blinkAlpha = view.blink && Math.floor(timeMs / BLINK_MS) % 2 === 0 ? 0.35 : 1;
    // Ghost walk: the player shimmers, half there.
    const alpha = view.power === 'phase' ? 0.42 + 0.14 * Math.sin(timeMs * 0.02) : blinkAlpha;
    this.player.place(x, this.placeY(view.dot), this.playerPx * swell, this.player.body.flipX, alpha);
    this.drawDark(x, this.placeY(view.dot));
    this.coin.setVisible(view.coin !== null);
    if (view.coin) {
      // Drawn a little larger than its reach, so it reads at a glance.
      const size = this.toPx(COIN_RADIUS * 2.6);
      // It turns slowly, as a coin does (held still with reduced motion).
      const turn = access.reducedMotion ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(timeMs * 0.004));
      this.coin.setPosition(this.placeX(view.coin), this.placeY(view.coin)).setDisplaySize(size * turn, size);
    }
    this.rival.setVisible(view.rival !== null && view.rival.alpha > 0);
    if (view.rival) this.rival.setPosition(this.placeX(view.rival), this.placeY(view.rival)).setAlpha(RIVAL_ALPHA * view.rival.alpha);
    this.decoyLook.setVisible(view.decoy !== null);
    if (view.decoy) {
      const blink = 0.45 + 0.25 * Math.sin(timeMs * 0.015);
      this.decoyLook.place(this.placeX(view.decoy), this.placeY(view.decoy), this.playerPx, false, blink);
    }
    this.drawTimer(view.timeLeft, view.warning, timeMs);
    // Reduced motion: hazards hold still (no sliding arrows, no spinning portals).
    this.drawHazards(access.reducedMotion ? 0 : timeMs, view.time);
    this.drawEdge(view.edgeInset, timeMs);

    const pulse = 1 + PULSE_FRACTION * Math.sin(timeMs * PULSE_SPEED);
    const sparkPx = this.sparkSizePx();
    this.spark.setVisible(view.spark !== null);
    if (view.spark) {
      this.spark
        .setPosition(this.placeX(view.spark), this.placeY(view.spark))
        .setDisplaySize(sparkPx * pulse, sparkPx * pulse);
    }

    while (this.ghosts.length < view.ghosts.length) {
      const size = this.ghostSizePx(this.bodyRadius * GHOST_DRAW_SCALE);
      this.ghosts.push(this.scene.add.image(0, 0, this.echoKey).setDisplaySize(size, size).setTint(this.ghostTint));
    }
    this.drawSpawns(view.spawns);
    this.drawPlayerTrail(x, this.placeY(view.dot), timeMs);
    this.drawHints(view.hints, view.hintCount);
    this.drawKillerPath(view.killerPath, view.killedMs);
    if (view.power === 'magnet') this.drawMagnet(view.dot, timeMs);
    this.drawDash(view.power === 'dash', x, this.placeY(view.dot));
    const powerTint = view.power === 'freeze' ? FREEZE_TINT : view.power === 'slow' ? SLOW_TINT : null;
    // Frozen ghosts don't even bob.
    const bobPx = view.power === 'freeze' ? 0 : this.toPx(this.bodyRadius * GHOST_DRAW_SCALE) * GHOST_BOB_FRACTION;
    for (let i = 0; i < this.ghosts.length; i++) {
      const image = this.ghosts[i]!; // i is below the length
      const position = view.ghosts[i];
      image.setVisible(position !== undefined);
      if (!position) continue;
      const x = this.placeX(position);
      this.face(image, x);
      // Each ghost bobs on its own beat, so a crowd doesn't move in step.
      image
        .setPosition(x, this.placeY(position) + bobPx * Math.sin(timeMs * BOB_SPEED + i * 1.7))
        .setAlpha(position.solid ? GHOST_SOLID_ALPHA : GHOST_PHASE_IN_ALPHA)
        .setTint(powerTint ?? (position.chasing ? CHASER_TINT : this.ghostTint));
      if (position.danger > 0) this.drawDanger(x, this.placeY(position), position.danger, timeMs);
      if (position.chasing) this.drawHunterRing(x, this.placeY(position), position.solid, timeMs);
      if (i === view.killer) this.drawKillerRing(x, this.placeY(position), timeMs);
    }
  }

  private drawTimer(timeLeft: number | null, warning: boolean, timeMs: number): void {
    const g = this.timer.clear();
    if (timeLeft === null || this.timerLine.length === 0) return;
    const edge = Math.max(8, this.radius * 0.07);
    const width = Math.max(3, edge * 0.45) * (warning ? 1 + 0.25 * Math.abs(Math.sin(timeMs * 0.012)) : 1);
    g.lineJoin('round');
    g.lineStyle(width, TIMER_TRACK_COLOR, 0.3).strokePoints(this.timerLine, true, true);
    if (timeLeft <= 0) return;
    const part = partOfOutline(this.timerLine, timeLeft, this.timerPart);
    g.lineStyle(width, warning ? colour(TIMER_WARN_COLOR) : TIMER_COLOR, 0.95).strokePoints(part, false, false);
  }

  /** Small dots ahead of each replaying ghost: where it will be in the next second. */
  /** The worn trail: a point each TRAIL_STEP_PX the player moves, the oldest dropped each frame it stands still. */
  private drawPlayerTrail(x: number, y: number, timeMs: number): void {
    if (this.trail === null) return;
    const points = this.trailPoints;
    const last = points[points.length - 1];
    const step = last ? Math.hypot(x - last.x, y - last.y) : Infinity;
    if (last && step > this.playerPx * TRAIL_JUMP) {
      // A portal or a revive: the trail starts again where the player is now.
      points.length = 0;
    }
    if (!last || step >= TRAIL_STEP_PX) {
      const point = points.length >= TRAIL_POINTS ? points.shift() : undefined;
      if (point) {
        point.x = x;
        point.y = y;
        points.push(point);
      } else {
        points.push({ x, y });
      }
    } else if (step < TRAIL_STILL_PX && points.length > 0) {
      // Standing still: the trail winds in.
      points.shift();
    }
    // The newest point sits under the player: the trail shows behind it.
    drawTrail(this.marks, this.trail, points, this.playerPx, timeMs, access.reducedMotion, 1, points.length - 1);
  }

  /** Dash: fading copies of the player's outline behind it. */
  private drawDash(on: boolean, x: number, y: number): void {
    if (!on) {
      this.dashTrail.length = 0;
      return;
    }
    this.dashTrail.push({ x, y });
    if (this.dashTrail.length > DASH_TRAIL) this.dashTrail.shift();
    const radius = this.playerPx * 0.42;
    this.dashTrail.forEach((p, i) => {
      const fade = (i + 1) / (this.dashTrail.length + 1);
      this.marks.fillStyle(DASH_COLOR, 0.4 * fade).fillCircle(p.x, p.y, radius * (0.5 + 0.5 * fade));
    });
  }

  /** The magnet's reach around the player: stars inside it are caught. */
  private drawMagnet(dot: Vec, timeMs: number): void {
    const radius = this.toPx((this.bodyRadius + SPARK_RADIUS) * MAGNET_REACH);
    const pulse = 0.3 + 0.15 * Math.sin(timeMs * 0.01);
    this.marks.fillStyle(MAGNET_COLOR, pulse * 0.35).fillCircle(this.placeX(dot), this.placeY(dot), radius);
    this.marks.lineStyle(2.5, MAGNET_COLOR, pulse + 0.3).strokeCircle(this.placeX(dot), this.placeY(dot), radius);
  }

  private drawHints(dots: readonly HintDot[], count: number): void {
    const radius = Math.max(2, this.toPx(this.bodyRadius) * 0.28);
    for (let i = 0; i < count; i++) {
      const dot = dots[i];
      if (!dot) break;
      this.marks.fillStyle(SPAWN_MARK_COLOR, HINT_ALPHA * dot.fade).fillCircle(this.placeX(dot), this.placeY(dot), radius);
    }
  }

  /** The killer's whole path, fading out over KILLER_PATH_MS. */
  private drawKillerPath(path: readonly Vec[] | null, killedMs: number): void {
    if (!path || path.length < 2 || killedMs >= KILLER_PATH_MS) return;
    if (path !== this.killerPathOf) {
      this.killerPathOf = path;
      this.killerLine = path.map((p) => new Phaser.Math.Vector2(this.placeX(p), this.placeY(p)));
    }
    const fade = 1 - killedMs / KILLER_PATH_MS;
    this.marks.lineJoin('round');
    const width = Math.max(3, this.toPx(this.bodyRadius) * 0.45);
    this.marks.lineStyle(width * 1.8, KILLER_EDGE_COLOR, 0.5 * fade).strokePoints(this.killerLine, false, false);
    this.marks.lineStyle(width, colour(KILLER_COLOR), 0.9 * fade).strokePoints(this.killerLine, false, false);
    this.marks.lineJoin();
  }

  /** A bright ring around the ghost that caught the player. */
  private drawKillerRing(x: number, y: number, timeMs: number): void {
    const radius = this.toPx(this.bodyRadius * GHOST_DRAW_SCALE) * 1.3;
    const beat = 0.5 + 0.5 * Math.abs(Math.sin(timeMs * 0.01));
    const width = Math.max(3, radius * 0.22);
    this.marks.lineStyle(width * 1.8, KILLER_EDGE_COLOR, 0.8).strokeCircle(x, y, radius * (1 + 0.2 * beat));
    this.marks.lineStyle(width, colour(KILLER_COLOR), 1).strokeCircle(x, y, radius * (1 + 0.2 * beat));
  }

  /** A red glow under an echo about to touch you: stronger the closer it is, with a quick flicker (none with reduced motion). */
  private drawDanger(x: number, y: number, danger: number, timeMs: number): void {
    const radius = this.toPx(this.bodyRadius * GHOST_DRAW_SCALE);
    const flicker = access.reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(timeMs * 0.03);
    const alpha = DANGER_ALPHA * danger * flicker;
    // A soft halo wider than the echo, brighter towards it.
    this.marks.fillStyle(colour(DANGER_COLOR), alpha * 0.35).fillCircle(x, y, radius * 1.6);
    this.marks.fillStyle(colour(DANGER_COLOR), alpha * 0.6).fillCircle(x, y, radius * 1.3);
    this.marks.fillStyle(colour(DANGER_COLOR), alpha).fillCircle(x, y, radius * 1.05);
    this.marks.lineStyle(Math.max(2, radius * 0.12), colour(DANGER_COLOR), Math.min(1, alpha * 1.2)).strokeCircle(x, y, radius * 1.3);
  }

  /** A red ring under the chaser, pulsing while it can kill. */
  private drawHunterRing(x: number, y: number, solid: boolean, timeMs: number): void {
    const radius = this.toPx(this.bodyRadius * GHOST_DRAW_SCALE) * 0.8;
    const beat = solid ? 0.5 + 0.5 * Math.abs(Math.sin(timeMs * 0.008)) : 0.3;
    const ring = radius * (1 + 0.15 * beat);
    this.marks.lineStyle(Math.max(2, radius * 0.22), colour(CHASER_RING_COLOR), 0.35 + 0.45 * beat).strokeCircle(x, y, ring);
    if (access.colourBlind) {
      // A spiked ring: the hunter is told apart by shape, not only by colour.
      for (let k = 0; k < HUNTER_SPIKES; k++) {
        const a = (k / HUNTER_SPIKES) * Math.PI * 2;
        this.marks.lineBetween(x + Math.cos(a) * ring, y + Math.sin(a) * ring, x + Math.cos(a) * ring * 1.35, y + Math.sin(a) * ring * 1.35);
      }
    }
  }

  /** A dashed ring where each replaying ghost starts its path. */
  private drawSpawns(spawns: readonly Vec[]): void {
    const g = this.marks.clear();
    const radius = this.toPx(this.bodyRadius * GHOST_DRAW_SCALE) * 0.75;
    const dash = Math.PI / SPAWN_MARK_DASHES;
    g.lineStyle(Math.max(1.5, radius * 0.14), SPAWN_MARK_COLOR, SPAWN_MARK_ALPHA);
    for (const spawn of spawns) {
      const x = this.placeX(spawn);
      const y = this.placeY(spawn);
      for (let k = 0; k < SPAWN_MARK_DASHES; k++) {
        g.beginPath();
        g.arc(x, y, radius, k * 2 * dash, k * 2 * dash + dash, false);
        g.strokePath();
      }
      g.fillStyle(SPAWN_MARK_COLOR, SPAWN_MARK_ALPHA).fillCircle(x, y, Math.max(1.5, radius * 0.12));
    }
  }

  /** Turns an image to face its horizontal motion; it keeps its facing while moving straight up or down. */
  private face(image: Phaser.GameObjects.Image, x: number): void {
    const dx = x - image.x;
    if (Math.abs(dx) > TURN_PX) image.setFlipX(dx < 0);
  }

  private toPx(units: number): number {
    return (units * this.radius) / ARENA_RADIUS;
  }

  /** Displayed texture size for a ghost whose body fits a circle of `radiusUnits`. */
  private ghostSizePx(radiusUnits: number): number {
    return (this.toPx(radiusUnits) * GHOST_TEXTURE_PX) / GHOST_FIT_RADIUS_PX;
  }

  private sparkSizePx(): number {
    return (this.toPx(SPARK_RADIUS) * SPARK_TEXTURE_PX) / SPARK_STAR_RADIUS_PX;
  }

  private placeX(at: Vec): number {
    return this.centerX + this.toPx(at.x);
  }

  private placeY(at: Vec): number {
    return this.centerY + this.toPx(at.y);
  }
}
