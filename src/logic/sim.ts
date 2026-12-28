// Deterministic core simulation: one `step` per tick (docs/GDD.md, "Core loop / Exact rules").
import {
  DOT_RADIUS,
  GHOST_PHASE_IN_TICKS,
  GHOST_RADIUS,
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
   * Ghosts to survive with: the run is cleared when a loop that started with this many
   * ghosts ends with its spark. Without it the run is endless.
   */
  readonly goal?: number;
}

export interface StepResult {
  /** Loop and tick that were just simulated. */
  readonly loop: number;
  readonly tick: number;
  /** True only on the tick the spark is picked up. */
  readonly pickedSpark: boolean;
  /** True when the loop was completed; unless cleared, the run is now at tick 0 of the next one. */
  readonly loopEnded: boolean;
  /** True when the loop just completed was the goal loop: the run is over, won. */
  readonly cleared: boolean;
  readonly death: Death | null;
}

const PATH_LENGTH = ROUND_TICKS * 2;
const GHOST_HIT_SQ = (DOT_RADIUS + GHOST_RADIUS) ** 2;
const SPARK_PICKUP_SQ = (DOT_RADIUS + SPARK_RADIUS) ** 2;

/** State of one run. Read it through the getters; only `step` changes it. */
export class Run {
  #dot: Vec = { x: START_X, y: START_Y };
  #loop = 1;
  #tick = 0;
  #spark: Vec;
  #sparkTick: number | null = null;
  #sparkTicks = 0;
  #death: Death | null = null;
  #cleared = false;
  #path = new Int32Array(PATH_LENGTH);
  readonly #ghosts: Int32Array[] = [];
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
  /** Next tick to simulate (0 to 479). After a death it stays at the fatal tick. */
  get tick(): number {
    return this.#tick;
  }
  /** Spark of the current loop; check `sparkCollected` before drawing it. */
  get spark(): Vec {
    return this.#spark;
  }
  /** Preview of the next loop's spark. */
  get nextSpark(): Vec {
    return this.#sparkFor(this.#loop + 1);
  }
  get sparkCollected(): boolean {
    return this.#sparkTick !== null;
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
  /** The goal loop was completed: the run is over, won. */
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

  /**
   * Position of ghost `index` (0 is the loop 1 ghost) at a tick of any later loop.
   * Writes into `out` and returns it when given.
   */
  ghostPosition(index: number, tick: number, out?: MutableVec): Vec {
    const path = this.#ghosts[index];
    const x = path?.[tick * 2];
    const y = path?.[tick * 2 + 1];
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
    let loopEnded = false;
    if (this.#hitsGhost(tick)) {
      this.#death = { cause: 'ghost', loop, tick };
    } else {
      if (this.#sparkTick === null && distanceSq(this.#dot, this.#spark) <= SPARK_PICKUP_SQ) {
        this.#sparkTick = tick;
        pickedSpark = true;
      }
      if (tick < ROUND_TICKS - 1) {
        this.#tick = tick + 1;
      } else if (this.#sparkTick === null) {
        this.#death = { cause: 'missed-spark', loop, tick };
      } else if (this.#ghosts.length === this.#goal) {
        this.#sparkTicks += this.#sparkTick;
        this.#cleared = true;
        loopEnded = true;
      } else {
        this.#endLoop(this.#sparkTick);
        loopEnded = true;
      }
    }
    return { loop, tick, pickedSpark, loopEnded, cleared: this.#cleared, death: this.#death };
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
    add(this.#sparkTick ?? -1);
    add(this.#sparkTicks);
    add(this.#cleared ? 3 : this.#death === null ? 0 : this.#death.cause === 'ghost' ? 1 : 2);
    for (const path of this.#ghosts) path.forEach(add);
    this.#path.forEach(add);
    return hash;
  }

  #hitsGhost(tick: number): boolean {
    if (!ghostsSolidAt(tick)) return false;
    return this.#ghosts.some((_, i) => distanceSq(this.#dot, this.ghostPosition(i, tick)) < GHOST_HIT_SQ);
  }

  #endLoop(sparkTick: number): void {
    this.#ghosts.push(this.#path);
    this.#path = new Int32Array(PATH_LENGTH);
    this.#sparkTicks += sparkTick;
    this.#sparkTick = null;
    this.#loop += 1;
    this.#tick = 0;
    this.#spark = this.#sparkFor(this.#loop);
  }
}

/** Ghosts can kill from tick GHOST_PHASE_IN_TICKS of every loop; before that they are phasing in. */
export function ghostsSolidAt(tick: number): boolean {
  return tick >= GHOST_PHASE_IN_TICKS;
}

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
