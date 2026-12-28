// Deterministic core simulation: one `step` per tick (docs/GDD.md, "Core loop / Exact rules").
import {
  DOT_RADIUS,
  GHOST_PHASE_IN_TICKS,
  GHOST_RADIUS,
  NEAR_MISS_DISTANCE,
  ROUND_TICKS,
  SPARK_RADIUS,
  SPEED_CAP,
  START_X,
  START_Y,
} from './config';
import { createSparkSequence } from './sparks';
import { capInput, clampToArena, distanceSq, type MutableVec, type Vec } from './vec';

export type DeathCause = 'ghost' | 'missed-spark';

export interface Death {
  readonly cause: DeathCause;
  readonly loop: number;
  readonly tick: number;
}

export interface RunOptions {
  /** Test override for the seeded sparks: position of a loop (from 1). Must be pure. */
  readonly sparkFor?: (loop: number) => Vec;
  /**
   * Ghosts to survive with: the run is cleared when the spark is picked up in a loop with
   * this many ghosts. Without it the run is endless.
   */
  readonly goal?: number;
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
}

const PATH_LENGTH = ROUND_TICKS * 2;
const GHOST_HIT_SQ = (DOT_RADIUS + GHOST_RADIUS) ** 2;
const SPARK_PICKUP_SQ = (DOT_RADIUS + SPARK_RADIUS) ** 2;
const NEAR_MISS_SQ = NEAR_MISS_DISTANCE ** 2;

/** State of one run. Read it through the getters; only `step` changes it. */
export class Run {
  #dot: Vec = { x: START_X, y: START_Y };
  #loop = 1;
  #tick = 0;
  #spark: Vec;
  #sparkTicks = 0;
  #death: Death | null = null;
  #cleared = false;
  #path = new Int32Array(PATH_LENGTH);
  /** One path per ghost, 2 numbers (x, y) per tick, as long as its loop lasted. */
  readonly #ghosts: Int32Array[] = [];
  /** 1 while ghost i has already given a near miss in its current pass. */
  #nearMissed = new Uint8Array(0);
  readonly #inputLog: Vec[] = [];
  readonly #sparkFor: (loop: number) => Vec;
  readonly #goal: number | null;

  constructor(
    readonly seed: number,
    options: RunOptions = {},
  ) {
    this.#sparkFor = options.sparkFor ?? createSparkSequence(seed);
    this.#spark = this.#sparkFor(1);
    this.#goal = options.goal ?? null;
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
  /** One capped vector per simulated tick, for replays. */
  get inputLog(): readonly Vec[] {
    return this.#inputLog;
  }

  /** Ticks in ghost `index`'s path (0 is the loop 1 ghost): its loop's length. */
  ghostLength(index: number): number {
    const path = this.#ghosts[index];
    if (!path) throw new RangeError(`no ghost ${index}`);
    return path.length / 2;
  }

  /**
   * Which tick of its path ghost `index` replays at `tick` of a later loop. A ghost whose
   * path is shorter than the loop so far starts it again from the beginning.
   */
  ghostFrame(index: number, tick: number): number {
    return tick % this.ghostLength(index);
  }

  /** Ghost `index` can kill at `tick`: not during the first ticks after it (re)starts its path. */
  ghostSolid(index: number, tick: number): boolean {
    return this.ghostFrame(index, tick) >= GHOST_PHASE_IN_TICKS;
  }

  /** Position of ghost `index` at `tick` of a later loop. Writes into `out` and returns it when given. */
  ghostPosition(index: number, tick: number, out?: MutableVec): Vec {
    const path = this.#ghosts[index];
    const frame = path ? tick % (path.length / 2) : 0;
    const x = path?.[frame * 2];
    const y = path?.[frame * 2 + 1];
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

    const move = capInput({ x: toUnits(input.x), y: toUnits(input.y) });
    this.#inputLog.push(move);
    this.#dot = clampToArena({ x: this.#dot.x + move.x, y: this.#dot.y + move.y });
    this.#path[tick * 2] = this.#dot.x;
    this.#path[tick * 2 + 1] = this.#dot.y;

    let pickedSpark = false;
    const contact = this.#touchGhosts(tick);
    const nearMiss = contact === NEAR;
    if (contact === HIT) {
      this.#death = { cause: 'ghost', loop, tick };
    } else if (distanceSq(this.#dot, this.#spark) <= SPARK_PICKUP_SQ) {
      pickedSpark = true;
      this.#sparkTicks += tick;
      if (this.#ghosts.length === this.#goal) this.#cleared = true;
      else this.#endLoop(tick);
    } else if (tick < ROUND_TICKS - 1) {
      this.#tick = tick + 1;
    } else {
      this.#death = { cause: 'missed-spark', loop, tick };
    }
    return { loop, tick, pickedSpark, cleared: this.#cleared, death: this.#death, nearMiss };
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
    for (const path of this.#ghosts) {
      add(path.length);
      path.forEach(add);
    }
    this.#path.forEach(add);
    return hash;
  }

  /**
   * HIT when a solid ghost touches the dot, else NEAR when a solid ghost comes close for the
   * first time in its pass, else NONE. Reads the stored paths directly: nothing is allocated.
   */
  #touchGhosts(tick: number): Contact {
    const { x, y } = this.#dot;
    let near = false;
    for (let i = 0; i < this.#ghosts.length; i++) {
      const path = this.#ghosts[i]!; // i is below the length
      const frame = tick % (path.length / 2);
      if (frame < GHOST_PHASE_IN_TICKS) {
        // A new pass of its path: it may give a near miss again.
        this.#nearMissed[i] = 0;
        continue;
      }
      const dx = x - (path[frame * 2] ?? 0);
      const dy = y - (path[frame * 2 + 1] ?? 0);
      const distSq = dx * dx + dy * dy;
      if (distSq < GHOST_HIT_SQ) return HIT;
      if (distSq < NEAR_MISS_SQ && this.#nearMissed[i] === 0) {
        this.#nearMissed[i] = 1;
        near = true;
      }
    }
    return near ? NEAR : NONE;
  }

  /** The path so far (ticks 0 to `tick`) becomes a ghost and the next loop starts. */
  #endLoop(tick: number): void {
    this.#ghosts.push(this.#path.slice(0, (tick + 1) * 2));
    this.#nearMissed = new Uint8Array(this.#ghosts.length);
    this.#path = new Int32Array(PATH_LENGTH);
    this.#loop += 1;
    this.#tick = 0;
    this.#spark = this.#sparkFor(this.#loop);
  }
}

const NONE = 0;
const NEAR = 1;
const HIT = 2;
type Contact = typeof NONE | typeof NEAR | typeof HIT;

/** Live input may be fractional or broken; the rules only take integers. */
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
export function simulate(seed: number, log: readonly Vec[], options?: RunOptions): SimResult {
  const run = createRun(seed, options);
  for (const [index, input] of log.entries()) {
    if (!isLegalInput(input)) return { valid: false, reason: 'illegal input vector', index };
    if (!step(run, input)) return { valid: false, reason: 'input after the run ended', index };
  }
  const { loop, tick, loopsSurvived, sparkTicks, cleared, death } = run;
  return { valid: true, loop, tick, loopsSurvived, sparkTicks, cleared, death, checksum: run.checksum() };
}
