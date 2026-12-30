// Deterministic core simulation: one `step` per tick (docs/GDD.md, "Core loop / Exact rules").
import {
  DOT_RADIUS,
  GHOST_PHASE_IN_TICKS,
  REVERSE_PHASE_IN_TICKS,
  GHOST_RADIUS,
  MAGNET_REACH,
  NEAR_MISS_DISTANCE,
  POWER_STREAK,
  REVIVE_GRACE_TICKS,
  REVIVE_LOOK_AHEAD_TICKS,
  COIN_RADIUS,
  DASH_SPEED,
  HIT_PERCENT,
  RUSH_SPEED,
  SHRINK_MAX,
  SPARK_RADIUS,
  SPEED_CAP,
} from './config';
import { chaseStep, chaserSpeed, pickChaser } from './chaser';
import { placeCoin } from './coins';
import { DIFFICULTIES, NORMAL_TUNE, TUNES, type Difficulty, type DifficultyTune } from './endless';
import { pingPongFrame } from './ghostTime';
import {
  activePower,
  ghostsStill,
  ghostTime,
  NO_LEVELS,
  pickPower,
  powerTicks,
  POWERS,
  type ActivePower,
  type Power,
  type PowerLevels,
  type PowerWindow,
} from './powers';
import { FIELD_ORDER, fieldStart, insideField, moveInField, type FieldShape } from './fields';
import { BOSS_ORDER, driftFor, driftStep, pullInside, shrinkInset, type Boss } from './boss';
import { barPush, clearOfPortals, hazardAt, hazardMove, hazardSpeed, iceMove, nearBar, onIce, padPushAt, type Hazard } from './hazards';
import { safeSpot } from './safeSpot';
import { createSparkSequence } from './sparks';
import { capInput, distanceSq, limitLength, type MutableVec, type Vec } from './vec';

/** 'edge': the closing walls of a boss round caught the dot. */
export type DeathCause = 'ghost' | 'missed-spark' | 'edge';

export interface Death {
  readonly cause: DeathCause;
  readonly loop: number;
  readonly tick: number;
  /** The ghost that touched the dot; null for a missed spark. */
  readonly ghost: number | null;
}

/** A shield revive: where in the run it happened. */
export interface Revive {
  readonly loop: number;
  /** The tick the death happened on. */
  readonly tick: number;
  /** Index in the input log of the first input after the revive. */
  readonly input: number;
}

export interface RunOptions {
  /** Test override for the seeded sparks: position of a loop (from 1). Must be pure. */
  readonly sparkFor?: (loop: number) => Vec;
  /**
   * Ghosts to survive with: the run is cleared when the spark is picked up in a loop with
   * this many ghosts. Without it the run is endless.
   */
  readonly goal?: number;
  /** The field's shape (default the circle). */
  readonly field?: FieldShape;
  /** Test switch: no ghost ever chases. */
  readonly noChaser?: boolean;
  /** Shop upgrade level of each power: they last longer. */
  readonly powerLevels?: PowerLevels;
  /** A power held from the start (a power charge). */
  readonly startPower?: Power | null;
  /** Speed pads, mud and portals on the field (src/logic/hazards.ts). */
  readonly hazards?: readonly Hazard[];
  /** A boss round's twist (src/logic/boss.ts). */
  readonly boss?: Boss | null;
  /** Catches in a row (without dying) that earn a power; POWER_STREAK by default. */
  readonly powerStreak?: number;
  /** Endless mode's difficulty: the loop's length, the echoes' and the hunter's pace. Rounds leave it out. */
  readonly difficulty?: Difficulty;
  /** The dot's and every ghost's radius (rounds: by their goal, src/logic/rounds.ts); DOT_RADIUS by default. */
  readonly radius?: number;
  /** A coin a loop on the field to pick up (src/logic/coins.ts); none by default. */
  readonly fieldCoins?: boolean;
  /** Endless modifiers: left and right swapped; echoes replay at rush speed (as the rush boss). */
  readonly mirror?: boolean;
  readonly rush?: boolean;
}

export interface StepResult {
  /** Loop and tick that were just simulated. */
  readonly loop: number;
  readonly tick: number;
  /**
   * True on the tick the spark is picked up. That ends the loop: unless the run is cleared,
   * it is now at tick 0 of the next loop, with one more ghost.
   */
  readonly pickedSpark: boolean;
  /** True when the spark was picked up in the goal loop: the run is over, won. */
  readonly cleared: boolean;
  readonly death: Death | null;
  /**
   * A solid ghost came within the near-miss distance without a hit: true once per ghost per pass
   * of its path. Feedback only; it does not change the run.
   */
  readonly nearMiss: boolean;
  /** The superpower this tick's catch earned. */
  readonly earned: Power | null;
  /** The dot went through a portal this tick. */
  readonly teleported: boolean;
  /** A field coin was picked up this tick. */
  readonly coin: boolean;
  /** The dot stepped onto a speed pad this tick (it was off one the tick before). */
  readonly onPad: boolean;
}


/** State of one run. Read it through the getters; only `step` changes it. */
export class Run {
  #dot: Vec;
  #loop = 1;
  #tick = 0;
  #spark: Vec;
  #sparkTicks = 0;
  #death: Death | null = null;
  #cleared = false;
  #path: Int32Array;
  /** Path frames of the current loop right after a revive teleport. */
  #pathJumps: number[] = [];
  /**
   * Per ghost, 1 for frames in which it is harmless because it just replayed a revive teleport
   * (GHOST_PHASE_IN_TICKS from the jump), as after a restart: a jump never lands on you solid.
   */
  readonly #ghostCalm: Uint8Array[] = [];
  /** One path per ghost, 2 numbers (x, y) per tick, as long as its loop lasted. */
  readonly #ghosts: Int32Array[] = [];
  /** 1 while ghost i has already given a near miss in its current pass. */
  #nearMissed = new Uint8Array(0);
  /** Ticks left in which ghosts cannot kill, after a revive. */
  #graceLeft = 0;
  readonly #revives: Revive[] = [];
  readonly #inputLog: Vec[] = [];
  readonly #sparkFor: (loop: number) => Vec;
  readonly #goal: number | null;
  readonly #field: FieldShape;
  readonly #chaserAllowed: boolean;
  /** Index of the ghost that chases instead of replaying, once there are CHASER_MIN_GHOSTS. */
  #chaser: number | null = null;
  /** The chaser's position at each tick of the current loop (x, y per tick). */
  #trail: Int32Array;
  /** Where the chaser is now. */
  #chaserPos: Vec = { x: 0, y: 0 };
  /** Run time the chaser was picked: it waits GHOST_PHASE_IN_TICKS from then. */
  #chaserSince = 0;
  /** Run time (ticks since the run started, never reset) of tick 0 of the current loop. */
  #loopStart = 0;
  /** Run time each ghost appeared: the first tick of the loop after its catch. */
  readonly #born: number[] = [];
  /** Quick catches in a row toward the next power (only counted while none is held). */
  #streak = 0;
  #held: Power | null = null;
  /** Powers earned so far: picks the next one. */
  #earned = 0;
  /** Each power used, from the run time of the tick after it was used. */
  readonly #windows: PowerWindow[] = [];
  /** Input indexes (the inputLog length) at which a power was used, for replays. */
  readonly #powerUses: number[] = [];
  readonly #powerLevels: PowerLevels;
  /** The held power came with the run (a power charge), not from a streak. */
  #heldFromStart = false;
  readonly #hazards: readonly Hazard[];
  readonly #boss: Boss | null;
  readonly #difficulty: Difficulty | null;
  /** Field coins: on or off, the coin on the field (null once picked up, until the next loop) and how many were picked up. */
  readonly #coinsOn: boolean;
  /** Endless modifiers. */
  readonly #mirror: boolean;
  readonly #rushOn: boolean;
  /** How fast echoes replay: the difficulty's speed, times the rush speed with rush on. */
  readonly #echoSpeed: readonly [number, number];
  readonly #coinSq: number;
  #coin: Vec | null = null;
  #coinsPicked = 0;
  /** On a pad at the end of the last tick (for StepResult.onPad; not part of the rules). */
  #wasOnPad = false;
  /** The last move, which carries on on ice. */
  #slide: Vec = { x: 0, y: 0 };
  /** The dot's and the ghosts' radius. */
  readonly #radius: number;
  readonly #radiusSet: boolean;
  /** A ghost hits closer than this, centre to centre, squared: HIT_PERCENT of the drawn bodies touching. */
  readonly #hitSq: number;
  /** The hit distance, centre to centre. */
  readonly hitDistance: number;
  readonly #nearSq: number;
  readonly #pickupSq: number;
  readonly #tune: DifficultyTune;
  /** Ticks to catch each star: ROUND_TICKS, unless the difficulty changes it. */
  readonly #loopTicks: number;
  readonly #powerStreak: number;
  /** The last move that went somewhere (a dash with no steering keeps going that way). */
  #lastMove: Vec = { x: SPEED_CAP, y: 0 };
  /** Where the decoy was left. */
  #decoyAt: Vec | null = null;
  /** The drifting star's velocity (drift boss). */
  #drift: Vec = { x: 0, y: 0 };
  /** The dot is on a portal it arrived by (or revived onto): it must step off before the next one. */
  #portalLock = false;

  constructor(
    readonly seed: number,
    options: RunOptions = {},
  ) {
    this.#difficulty = options.difficulty ?? null;
    this.#radiusSet = options.radius !== undefined;
    this.#radius = Math.max(1, Math.trunc(options.radius ?? DOT_RADIUS));
    const hit = Math.trunc((this.#radius * 2 * HIT_PERCENT) / 100);
    this.#hitSq = hit * hit;
    this.hitDistance = hit;
    // A near miss keeps the default's margin outside a hit.
    const near = hit + NEAR_MISS_DISTANCE - DOT_RADIUS - GHOST_RADIUS;
    this.#nearSq = near * near;
    this.#pickupSq = (this.#radius + SPARK_RADIUS) ** 2;
    this.#tune = this.#difficulty === null ? NORMAL_TUNE : TUNES[this.#difficulty];
    this.#loopTicks = this.#tune.loopTicks;
    this.#path = new Int32Array(this.#loopTicks * 2);
    this.#trail = new Int32Array(this.#loopTicks * 2);
    this.#field = options.field ?? 'oval';
    this.#chaserAllowed = options.noChaser !== true;
    this.#dot = fieldStart(this.#field);
    this.#hazards = options.hazards ?? [];
    const sparkFor = options.sparkFor ?? createSparkSequence(seed, this.#field);
    const field = this.#field;
    // A star inside a portal could never be reached.
    this.#sparkFor = this.#hazards.some((h) => h.kind === 'portal')
      ? (loop) => clearOfPortals(this.#hazards, sparkFor(loop), SPARK_RADIUS + this.#radius + 300, (p) => insideField(field, p.x, p.y, SPARK_RADIUS))
      : sparkFor;
    this.#boss = options.boss ?? null;
    this.#powerStreak = Math.max(1, Math.trunc(options.powerStreak ?? POWER_STREAK));
    if (this.#boss === 'shrink') {
      // Stars sit inside the walls' last line, or they could not be reached late in a loop.
      const placed = this.#sparkFor;
      this.#sparkFor = (loop) => pullInside(field, placed(loop), SHRINK_MAX + SPARK_RADIUS + this.#radius);
    }
    this.#spark = this.#sparkFor(1);
    this.#coinsOn = options.fieldCoins === true && this.#boss !== 'shrink';
    this.#mirror = options.mirror === true;
    this.#rushOn = options.rush === true;
    const [tn, td] = this.#tune.echoSpeed;
    const [rn, rd] = RUSH_SPEED;
    this.#echoSpeed = this.#boss === 'rush' || this.#rushOn ? [rn * tn, rd * td] : [tn, td];
    this.#coinSq = (this.#radius + COIN_RADIUS) ** 2;
    this.#coin = this.#placeCoin(1);
    this.#drift = driftFor(seed, 1);
    this.#goal = options.goal ?? null;
    this.#powerLevels = options.powerLevels ?? NO_LEVELS;
    this.#held = options.startPower ?? null;
    this.#heldFromStart = this.#held !== null;
  }

  get field(): FieldShape {
    return this.#field;
  }
  /** The chasing ghost's index, or null while every ghost replays its path. */
  get chaser(): number | null {
    return this.#chaser;
  }
  /**
   * Where the next echo will appear when the spark is caught: the start of this loop's path.
   * Null when no echo will follow (the run is over, or this is the goal loop) and when that echo
   * will be the chaser, which is not given away.
   */
  nextEchoSpot(): Vec | null {
    const count = this.#ghosts.length;
    if (this.over || count === this.#goal) return null;
    const becomesChaser =
      this.#chaser === null && this.#chaserAllowed && count === this.#tune.chaserFrom - 1 && pickChaser(this.seed, this.#tune.chaserFrom) === count;
    if (becomesChaser) return null;
    // Reverse: the echo will start where this loop ends, at the star.
    if (this.#boss === 'reverse') return this.#spark;
    return this.#tick > 0 ? { x: this.#path[0] ?? 0, y: this.#path[1] ?? 0 } : this.#dot;
  }

  get dot(): Vec {
    return this.#dot;
  }
  /** Current loop, starting at 1. */
  get loop(): number {
    return this.#loop;
  }
  /** Next tick to simulate (0 to 479). After the run ends it stays at the last tick. */
  get tick(): number {
    return this.#tick;
  }
  /** Spark of the current loop. After a clear it is the one that was picked up. */
  get spark(): Vec {
    return this.#spark;
  }
  /** Sum of the pickup tick indexes over completed loops (tiebreak, lower wins). */
  get sparkTicks(): number {
    return this.#sparkTicks;
  }
  /** Loops completed. */
  get loopsSurvived(): number {
    return this.#ghosts.length + Number(this.#cleared);
  }
  get alive(): boolean {
    return this.#death === null;
  }
  get death(): Death | null {
    return this.#death;
  }
  /** Ghosts to survive with, or null for an endless run. */
  get goal(): number | null {
    return this.#goal;
  }
  /** The spark of the goal loop was picked up: the run is over, won. */
  get cleared(): boolean {
    return this.#cleared;
  }
  /** Dead or cleared: `step` does nothing more. */
  get over(): boolean {
    return this.#death !== null || this.#cleared;
  }
  get ghostCount(): number {
    return this.#ghosts.length;
  }
  /** Ticks left in which ghosts cannot kill, after a shield revive. */
  get graceLeft(): number {
    return this.#graceLeft;
  }
  get revives(): readonly Revive[] {
    return this.#revives;
  }
  /** One capped vector per simulated tick, for replays. */
  get inputLog(): readonly Vec[] {
    return this.#inputLog;
  }

  /** The power waiting to be used. */
  get heldPower(): Power | null {
    return this.#held;
  }

  /** Quick catches in a row toward the next power. */
  get streak(): number {
    return this.#streak;
  }

  /** The held power came with the run (a power charge). */
  get heldFromStart(): boolean {
    return this.#heldFromStart;
  }

  /** The power in use at the next tick, and its ticks left. */
  get activePower(): ActivePower | null {
    return activePower(this.#windows, this.#loopStart + this.#tick);
  }

  get powerUses(): readonly number[] {
    return this.#powerUses;
  }

  /**
   * Uses the held power from the next tick on. Only while alive, holding one and with none in
   * use; returns whether it was used.
   */
  usePower(): boolean {
    const held = this.#held;
    if (this.over || held === null || this.activePower !== null) return false;
    this.#windows.push({ power: held, start: this.#loopStart + this.#tick, ticks: powerTicks(held, this.#powerLevels[held]) });
    // The hunter goes for a fake left here instead.
    if (held === 'decoy') this.#decoyAt = this.#dot;
    this.#powerUses.push(this.#inputLog.length);
    this.#held = null;
    this.#heldFromStart = false;
    return true;
  }

  /** Ticks in ghost `index`'s path (0 is the loop 1 ghost): its loop's length. */
  ghostLength(index: number): number {
    const path = this.#ghosts[index];
    if (!path) throw new RangeError(`no ghost ${index}`);
    return index === this.#chaser ? this.#loopTicks : path.length / 2;
  }

  /**
   * Ghost `index`'s whole path, frame by frame; for the chaser, where it went this loop up to the
   * current tick. For showing a killer: it allocates.
   */
  ghostPath(index: number): Vec[] {
    if (index === this.#chaser) {
      const upTo = Math.min(this.#tick, this.#loopTicks - 1);
      return Array.from({ length: upTo + 1 }, (_, t) => ({ x: this.#trail[t * 2] ?? 0, y: this.#trail[t * 2 + 1] ?? 0 }));
    }
    const path = this.#ghosts[index];
    if (!path) throw new RangeError(`no ghost ${index}`);
    return Array.from({ length: path.length / 2 }, (_, f) => ({ x: path[f * 2] ?? 0, y: path[f * 2 + 1] ?? 0 }));
  }

  /** Ticks since ghost `index` appeared, at `tick` of the current loop (later ticks too). */
  ghostAge(index: number, tick: number): number {
    const age = this.#ghostTime(this.#loopStart + tick) - this.#ghostTime(this.#born[index] ?? 0);
    // Rush, or the difficulty: echoes replay faster (or slower).
    const [num, den] = this.#echoSpeed;
    return num === den ? age : Math.floor((age * num) / den);
  }

  /** How far the closing walls have come in at the next tick (0 outside that boss). */
  get edgeInset(): number {
    return this.#boss === 'shrink' ? shrinkInset(this.#tick) : 0;
  }

  get boss(): Boss | null {
    return this.#boss;
  }

  /** Endless mode's difficulty, or null in rounds and the daily. */
  get difficulty(): Difficulty | null {
    return this.#difficulty;
  }

  /** Ticks of run time so far (what spinning bars turn by). */
  get time(): number {
    return this.#loopStart + this.#tick;
  }

  /** This loop's field coin, until it is picked up. */
  get coin(): Vec | null {
    return this.#coin;
  }

  /** Field coins picked up in the whole run. */
  get coinsPicked(): number {
    return this.#coinsPicked;
  }

  /** The loop's coin, where the dot starts it (only with field coins on). */
  #placeCoin(loop: number): Vec | null {
    if (!this.#coinsOn) return null;
    const hazards = this.#hazards;
    return placeCoin(this.#field, this.seed, loop, this.#dot, this.#spark, (p) => hazards.length === 0 || (hazardAt(hazards, p) === null && !nearBar(hazards, p, COIN_RADIUS)));
  }

  /** The dot's and the ghosts' radius. */
  get radius(): number {
    return this.#radius;
  }

  /** Ticks to catch each star. */
  get loopTicks(): number {
    return this.#loopTicks;
  }

  /** Run time with the ticks frozen or slowed by powers taken out: the clock ghosts live on. */
  #ghostTime(runTime: number): number {
    return this.#windows.length === 0 ? runTime : ghostTime(this.#windows, runTime);
  }

  /**
   * Which tick of its path ghost `index` shows at `tick` of the current loop (later ticks too).
   * It walks its path forward from when it appeared, then back, and again: it never jumps, and
   * a catch does not send it back. The chaser's frame is just the tick.
   */
  ghostFrame(index: number, tick: number): number {
    if (index === this.#chaser) return tick;
    const length = this.ghostLength(index);
    const frame = pingPongFrame(this.ghostAge(index, tick), length);
    // Reverse: it starts at its path's end (where that loop's star was caught) and walks it back.
    return this.#boss === 'reverse' ? length - 1 - frame : frame;
  }

  /**
   * Ghost `index` can kill at `tick`: not in its first ticks after it appears (or, for the
   * chaser, after it is picked), nor next to a revive teleport it replays.
   */
  ghostSolid(index: number, tick: number): boolean {
    if (index === this.#chaser) return this.#ghostTime(this.#loopStart + tick) - this.#ghostTime(this.#chaserSince) >= GHOST_PHASE_IN_TICKS;
    const phaseIn = this.#boss === 'reverse' ? REVERSE_PHASE_IN_TICKS : GHOST_PHASE_IN_TICKS;
    return this.ghostAge(index, tick) >= phaseIn && this.#ghostCalm[index]?.[this.ghostFrame(index, tick)] !== 1;
  }

  /**
   * Position of ghost `index` at `tick` of the current loop. Replaying ghosts may be asked about
   * later ticks; the chaser, from the next tick on, answers where it is now. Writes into `out`
   * and returns it when given.
   */
  ghostPosition(index: number, tick: number, out?: MutableVec): Vec {
    let x: number | undefined;
    let y: number | undefined;
    if (index === this.#chaser) {
      const now = !this.over && tick >= this.#tick;
      x = now ? this.#chaserPos.x : this.#trail[tick * 2];
      y = now ? this.#chaserPos.y : this.#trail[tick * 2 + 1];
    } else {
      const path = this.#ghosts[index];
      const frame = path ? this.ghostFrame(index, tick) : 0;
      x = path?.[frame * 2];
      y = path?.[frame * 2 + 1];
    }
    if (x === undefined || y === undefined) throw new RangeError(`no ghost ${index} at tick ${tick}`);
    if (!out) return { x, y };
    out.x = x;
    out.y = y;
    return out;
  }

  /** Simulates one tick. Does nothing and returns null once the run is over. */
  step(input: Vec): StepResult | null {
    if (this.over) return null;
    const loop = this.#loop;
    const tick = this.#tick;

    const raw = capInput({ x: toUnits(input.x), y: toUnits(input.y) });
    this.#inputLog.push(raw);
    // Mirror: left and right swapped (the log keeps what was pressed).
    const move = this.#mirror ? { x: -raw.x + 0, y: raw.y } : raw;
    const power = this.#windows.length === 0 ? null : activePower(this.#windows, this.#loopStart + tick)?.power;
    if (move.x !== 0 || move.y !== 0) this.#lastMove = move;
    // Dash: full speed and more, the way it is steered (or last went).
    const steer = power === 'dash' ? dashMove(move.x !== 0 || move.y !== 0 ? move : this.#lastMove) : move;
    // Ice: the last move carries on for a while, so you slide a little.
    const slid = this.#hazards.length > 0 && onIce(this.#hazards, this.#dot) ? iceMove(this.#slide, steer) : steer;
    this.#slide = slid;
    const moved = moveInField(this.#field, this.#dot, hazardMove(this.#hazards, this.#dot, slid), this.#radius);
    let teleported = false;
    const zone = this.#hazards.length === 0 ? null : hazardAt(this.#hazards, moved);
    if (zone?.kind === 'portal') {
      // Through it, unless it was just used: the far end is a portal too, left only by walking off.
      this.#dot = this.#portalLock ? moved : zone.to;
      teleported = !this.#portalLock;
      this.#portalLock = true;
      // The ghost replaying this path is harmless around the jump, as around a revive's.
      if (teleported) this.#pathJumps.push(tick);
    } else {
      this.#dot = moved;
      this.#portalLock = false;
    }
    // Spinning bars push the dot out of their way (never a death).
    const barShove = this.#hazards.length === 0 ? null : barPush(this.#hazards, this.#dot, this.#loopStart + tick, this.#radius);
    if (barShove) this.#dot = moveInField(this.#field, this.#dot, barShove, this.#radius);
    this.#path[tick * 2] = this.#dot.x;
    this.#path[tick * 2 + 1] = this.#dot.y;
    this.#moveChaser(tick);
    const padNow = this.#hazards.length > 0 && padPushAt(this.#hazards, this.#dot) !== null;
    const onPad = padNow && !this.#wasOnPad;
    this.#wasOnPad = padNow;
    const coin = this.#coin !== null && distanceSq(this.#dot, this.#coin) <= this.#coinSq;
    if (coin) {
      this.#coin = null;
      this.#coinsPicked += 1;
    }

    let pickedSpark = false;
    let earned: Power | null = null;
    const graced = this.#graceLeft > 0;
    if (graced) this.#graceLeft -= 1;
    // Ghost walk: ghosts pass through the dot.
    const contact = graced || power === 'phase' ? NONE : this.#touchGhosts(tick);
    const nearMiss = contact === NEAR;
    const pickup = power === 'magnet' ? this.#pickupSq * MAGNET_REACH * MAGNET_REACH : this.#pickupSq;
    if (this.#boss === 'drift') {
      const drifted = driftStep(this.#field, this.#spark, this.#drift, SPARK_RADIUS + this.#radius);
      this.#spark = drifted.at;
      this.#drift = drifted.drift;
    }
    const caughtByEdge = this.#boss === 'shrink' && !graced && !insideField(this.#field, this.#dot.x, this.#dot.y, this.#radius + shrinkInset(tick));
    if (contact >= 0) {
      this.#death = { cause: 'ghost', loop, tick, ghost: contact };
    } else if (caughtByEdge) {
      this.#death = { cause: 'edge', loop, tick, ghost: null };
    } else if (distanceSq(this.#dot, this.#spark) <= pickup) {
      pickedSpark = true;
      this.#sparkTicks += tick;
      earned = this.#countCatch();
      if (this.#ghosts.length === this.#goal) this.#cleared = true;
      else this.#endLoop(tick);
    } else if (tick < this.#loopTicks - 1) {
      this.#tick = tick + 1;
    } else {
      this.#death = { cause: 'missed-spark', loop, tick, ghost: null };
    }
    return { loop, tick, pickedSpark, cleared: this.#cleared, death: this.#death, nearMiss, earned, teleported, coin, onPad };
  }

  /** A catch builds the streak (a death ends it, in revive); its last catch earns a power. Held: it waits. */
  #countCatch(): Power | null {
    if (this.#held !== null) return null;
    this.#streak += 1;
    if (this.#streak < this.#powerStreak) return null;
    this.#streak = 0;
    this.#held = pickPower(this.seed, this.#earned);
    this.#earned += 1;
    return this.#held;
  }

  /**
   * Shield revive, only while dead. The dot moves to the safest spot and ghosts cannot kill for
   * the grace ticks. After a ghost death the loop goes on at the next tick; after a missed spark,
   * or a death on the last tick, the loop clock starts again at tick 0 with an empty path.
   */
  revive(): void {
    const death = this.#death;
    if (death === null) throw new Error(this.#cleared ? 'cannot revive a cleared run' : 'cannot revive a live run');
    const restart = death.cause === 'missed-spark' || death.tick >= this.#loopTicks - 1;
    const from = restart ? 0 : death.tick + 1;
    this.#revives.push({ loop: death.loop, tick: death.tick, input: this.#inputLog.length });
    this.#death = null;
    this.#streak = 0;
    if (restart) {
      // The loop clock starts again; the ghosts carry on in run time.
      this.#loopStart += death.tick + 1;
      this.#path = new Int32Array(this.#loopTicks * 2);
      this.#pathJumps = [];
    } else {
      this.#pathJumps.push(from);
    }
    // Grace skips the ghost checks, so passes that start during it would miss their reset.
    this.#nearMissed.fill(0);
    this.#tick = from;
    // Each ghost's next positions (the chaser: where it stands now) decide the safe spot.
    const threats = this.#ghosts.map((_, i) => {
      const ahead = new Int32Array(REVIVE_LOOK_AHEAD_TICKS * 2);
      const at: MutableVec = { x: 0, y: 0 };
      for (let k = 0; k < REVIVE_LOOK_AHEAD_TICKS; k++) {
        this.ghostPosition(i, from + k, at);
        ahead[k * 2] = at.x;
        ahead[k * 2 + 1] = at.y;
      }
      return ahead;
    });
    this.#dot = safeSpot(threats, 0, REVIVE_LOOK_AHEAD_TICKS, this.#dot, this.#field);
    this.#slide = { x: 0, y: 0 };
    this.#graceLeft = REVIVE_GRACE_TICKS;
    // A safe spot on a portal does not send the dot through it.
    this.#portalLock = hazardAt(this.#hazards, this.#dot)?.kind === 'portal';
  }

  /** 32-bit FNV-1a over the whole rule state, to compare replays. */
  checksum(): number {
    let hash = 0x811c9dc5;
    const add = (value: number): void => {
      for (let shift = 0; shift < 32; shift += 8) {
        hash = Math.imul(hash ^ ((value >>> shift) & 0xff), 0x01000193) >>> 0;
      }
    };
    add(this.seed);
    add(this.#loop);
    add(this.#tick);
    add(this.#dot.x);
    add(this.#dot.y);
    add(this.#spark.x);
    add(this.#spark.y);
    add(this.#sparkTicks);
    add(this.#cleared ? 3 : this.#death === null ? 0 : this.#death.cause === 'ghost' ? 1 : 2);
    // Runs without a revive keep the checksums recorded before revives existed.
    if (this.#revives.length > 0) {
      add(this.#revives.length);
      add(this.#graceLeft);
    }
    // Likewise runs on the circle without a chaser.
    if (this.#field !== 'oval') add(FIELD_ORDER.indexOf(this.#field));
    if (this.#chaser !== null) {
      add(this.#chaser);
      add(this.#chaserPos.x);
      add(this.#chaserPos.y);
    }
    add(this.#loopStart);
    // Likewise runs without the endless modifiers.
    if (this.#mirror) add(17);
    if (this.#rushOn) add(19);
    // Likewise runs without field coins.
    if (this.#coinsOn) {
      add(this.#coinsPicked);
      add(this.#coin === null ? -1 : this.#coin.x);
      add(this.#coin === null ? -1 : this.#coin.y);
    }
    // Likewise runs at the default size.
    if (this.#radiusSet) add(this.#radius);
    // Likewise runs outside endless mode.
    if (this.#difficulty !== null) add(DIFFICULTIES.indexOf(this.#difficulty) + 1);
    // Likewise ordinary rounds.
    if (this.#boss !== null) {
      add(BOSS_ORDER.indexOf(this.#boss) + 1);
      add(this.#drift.x);
      add(this.#drift.y);
    }
    // Likewise runs without hazards.
    if (this.#hazards.length > 0) {
      add(this.#hazards.length);
      for (const h of this.#hazards) if (h.kind === 'pad') add(h.push.x * 7 + h.push.y);
      add(this.#portalLock ? 1 : 0);
    }
    // Likewise runs that never earned a power.
    if (this.#earned > 0 || this.#windows.length > 0 || this.#heldFromStart) {
      add(this.#earned);
      add(this.#streak);
      add(this.#held === null ? -1 : POWERS.indexOf(this.#held));
      for (const w of this.#windows) {
        add(POWERS.indexOf(w.power));
        add(w.start);
        add(w.ticks);
      }
    }
    for (const path of this.#ghosts) {
      add(path.length);
      path.forEach(add);
    }
    this.#path.forEach(add);
    return hash;
  }

  /**
   * The index of a solid ghost that touches the dot, else NEAR when a solid ghost comes close for
   * the first time in its pass, else NONE. Reads the stored paths directly: nothing is allocated.
   */
  #touchGhosts(tick: number): Contact {
    const { x, y } = this.#dot;
    let near = false;
    for (let i = 0; i < this.#ghosts.length; i++) {
      let gx: number;
      let gy: number;
      if (i === this.#chaser) {
        if (!this.ghostSolid(i, tick)) continue;
        gx = this.#chaserPos.x;
        gy = this.#chaserPos.y;
      } else {
        const path = this.#ghosts[i]!; // i is below the length
        const length = path.length / 2;
        const frame = this.ghostFrame(i, tick);
        const atEnd = length > 1 && (frame === 0 || frame === length - 1);
        if (atEnd || !this.ghostSolid(i, tick)) {
          // At either end of its path a new pass begins: it may give a near miss again.
          this.#nearMissed[i] = 0;
          if (!this.ghostSolid(i, tick)) continue;
        }
        gx = path[frame * 2] ?? 0;
        gy = path[frame * 2 + 1] ?? 0;
      }
      const dx = x - gx;
      const dy = y - gy;
      const distSq = dx * dx + dy * dy;
      if (distSq < this.#hitSq) return i;
      if (distSq < this.#nearSq && this.#nearMissed[i] === 0) {
        this.#nearMissed[i] = 1;
        near = true;
      }
    }
    return near ? NEAR : NONE;
  }

  /** The path so far (ticks 0 to `tick`) becomes a ghost and the next loop starts. */
  #endLoop(tick: number): void {
    this.#ghosts.push(this.#path.slice(0, (tick + 1) * 2));
    const calm = new Uint8Array(tick + 1);
    // Both sides of a jump: the ghost walks across it forward and, later, back.
    for (const jump of this.#pathJumps) calm.fill(1, Math.max(0, jump - GHOST_PHASE_IN_TICKS), jump + GHOST_PHASE_IN_TICKS);
    this.#ghostCalm.push(calm);
    this.#nearMissed = new Uint8Array(this.#ghosts.length);
    this.#path = new Int32Array(this.#loopTicks * 2);
    this.#pathJumps = [];
    this.#loopStart += tick + 1;
    this.#born.push(this.#loopStart);
    this.#loop += 1;
    this.#tick = 0;
    this.#spark = this.#sparkFor(this.#loop);
    // A coin not yet picked up stays where it is; once picked up, the next loop brings a new one.
    if (this.#coin === null) this.#coin = this.#placeCoin(this.#loop);
    this.#drift = driftFor(this.seed, this.#loop);
    if (this.#chaser === null && this.#chaserAllowed && this.#ghosts.length >= this.#tune.chaserFrom) {
      const chaser = pickChaser(this.seed, this.#tune.chaserFrom);
      // It stops where its replay has it now and waits there through the phase-in.
      this.#chaserPos = this.ghostPosition(chaser, 0);
      this.#chaser = chaser;
      this.#chaserSince = this.#loopStart;
    }
  }

  /** What the hunter chases at `tick`: the decoy while it lasts, else the dot. */
  #chaseGoal(tick: number): Vec {
    const decoy = this.#decoyAt !== null && activePower(this.#windows, this.#loopStart + tick)?.power === 'decoy';
    return decoy && this.#decoyAt ? this.#decoyAt : this.#dot;
  }

  /** The decoy the hunter chases now, if one is out. */
  get decoy(): Vec | null {
    return this.activePower?.power === 'decoy' ? this.#decoyAt : null;
  }

  /** The chaser's position at `tick`: still while it waits, then a step toward the dot each tick. */
  #moveChaser(tick: number): void {
    const chaser = this.#chaser;
    if (chaser === null) return;
    const still = this.#windows.length > 0 && ghostsStill(this.#windows, this.#loopStart + tick);
    if (!still && this.ghostSolid(chaser, tick)) {
      const speed = hazardSpeed(this.#hazards, this.#chaserPos, Math.trunc((chaserSpeed(this.#ghosts.length) * this.#tune.chaserPercent) / 100));
      this.#chaserPos = chaseStep(this.#field, this.#chaserPos, this.#chaseGoal(tick), speed, this.#radius);
      // A pad carries the hunter its way too.
      const push = padPushAt(this.#hazards, this.#chaserPos);
      if (push) this.#chaserPos = moveInField(this.#field, this.#chaserPos, push, this.#radius);
    }
    this.#trail[tick * 2] = this.#chaserPos.x;
    this.#trail[tick * 2 + 1] = this.#chaserPos.y;
  }
}

const NONE = -2;
const NEAR = -1;
/** A ghost index when one touched the dot. */
type Contact = number;

/** Live input may be fractional or broken; the rules only take integers. */
/** A move stretched to DASH_SPEED, the same way (integers, at most DASH_SPEED long). */
function dashMove(move: Vec): Vec {
  const length = Math.sqrt(move.x * move.x + move.y * move.y);
  if (length === 0) return move;
  return limitLength({ x: Math.trunc((move.x * DASH_SPEED) / length) + 0, y: Math.trunc((move.y * DASH_SPEED) / length) + 0 }, DASH_SPEED);
}

function toUnits(value: number): number {
  return Number.isFinite(value) ? Math.trunc(value) + 0 : 0;
}

export function createRun(seed: number, options?: RunOptions): Run {
  return new Run(seed, options);
}

export function step(run: Run, input: Vec): StepResult | null {
  return run.step(input);
}

export type SimResult =
  | {
      readonly valid: true;
      readonly loop: number;
      readonly tick: number;
      readonly loopsSurvived: number;
      readonly sparkTicks: number;
      readonly cleared: boolean;
      readonly death: Death | null;
      readonly checksum: number;
    }
  | { readonly valid: false; readonly reason: string; readonly index: number };

function isLegalInput(v: Vec): boolean {
  return Number.isInteger(v.x) && Number.isInteger(v.y) && v.x * v.x + v.y * v.y <= SPEED_CAP * SPEED_CAP;
}

/** Re-runs a recorded input log. Logs that live play could not have produced are invalid. */
export function simulate(
  seed: number,
  log: readonly Vec[],
  options?: RunOptions,
  /** Input indexes (`Revive.input`) at which the run was revived. */
  revives: readonly number[] = [],
  /** Input indexes (`Run.powerUses`) at which a power was used. */
  powerUses: readonly number[] = [],
): SimResult {
  const run = createRun(seed, options);
  const reviveAt = new Set(revives);
  const powerAt = new Set(powerUses);
  for (const [index, input] of log.entries()) {
    if (!isLegalInput(input)) return { valid: false, reason: 'illegal input vector', index };
    if (reviveAt.has(index)) {
      if (run.alive) return { valid: false, reason: 'revive while alive', index };
      run.revive();
    }
    if (powerAt.has(index) && !run.usePower()) return { valid: false, reason: 'power not available', index };
    if (!step(run, input)) return { valid: false, reason: 'input after the run ended', index };
  }
  const { loop, tick, loopsSurvived, sparkTicks, cleared, death } = run;
  return { valid: true, loop, tick, loopsSurvived, sparkTicks, cleared, death, checksum: run.checksum() };
}
