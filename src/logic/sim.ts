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
  readonly round: number;
  readonly tick: number;
}

export interface RunOptions {
  /** Test override for the seeded sparks: position of a round (from 1). Must be pure. */
  readonly sparkFor?: (round: number) => Vec;
}

export interface StepResult {
  /** Round and tick that were just simulated. */
  readonly round: number;
  readonly tick: number;
  /** True only on the tick the spark is picked up. */
  readonly pickedSpark: boolean;
  /** True when the round was completed; the run is now at tick 0 of the next one. */
  readonly roundEnded: boolean;
  readonly death: Death | null;
}

const PATH_LENGTH = ROUND_TICKS * 2;
const GHOST_HIT_SQ = (DOT_RADIUS + GHOST_RADIUS) ** 2;
const SPARK_PICKUP_SQ = (DOT_RADIUS + SPARK_RADIUS) ** 2;

/** State of one run. Read it through the getters; only `step` changes it. */
export class Run {
  #dot: Vec = { x: START_X, y: START_Y };
  #round = 1;
  #tick = 0;
  #spark: Vec;
  #sparkTick: number | null = null;
  #sparkTicks = 0;
  #death: Death | null = null;
  #path = new Int32Array(PATH_LENGTH);
  readonly #ghosts: Int32Array[] = [];
  readonly #inputLog: Vec[] = [];
  readonly #sparkFor: (round: number) => Vec;

  constructor(
    readonly seed: number,
    options: RunOptions = {},
  ) {
    this.#sparkFor = options.sparkFor ?? createSparkSequence(seed);
    this.#spark = this.#sparkFor(1);
  }

  get dot(): Vec {
    return this.#dot;
  }
  /** Current round, starting at 1. */
  get round(): number {
    return this.#round;
  }
  /** Next tick to simulate (0 to 479). After a death it stays at the fatal tick. */
  get tick(): number {
    return this.#tick;
  }
  /** Spark of the current round; check `sparkCollected` before drawing it. */
  get spark(): Vec {
    return this.#spark;
  }
  /** Preview of the next round's spark. */
  get nextSpark(): Vec {
    return this.#sparkFor(this.#round + 1);
  }
  get sparkCollected(): boolean {
    return this.#sparkTick !== null;
  }
  /** Sum of the pickup tick indexes over completed rounds (tiebreak, lower wins). */
  get sparkTicks(): number {
    return this.#sparkTicks;
  }
  get roundsSurvived(): number {
    return this.#ghosts.length;
  }
  get alive(): boolean {
    return this.#death === null;
  }
  get death(): Death | null {
    return this.#death;
  }
  get ghostCount(): number {
    return this.#ghosts.length;
  }
  /** One capped vector per simulated tick, for replays. */
  get inputLog(): readonly Vec[] {
    return this.#inputLog;
  }

  /**
   * Position of ghost `index` (0 is the round 1 ghost) at a tick of any later round.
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
    if (this.#death) return null;
    const round = this.#round;
    const tick = this.#tick;

    const move = capInput({ x: toUnits(input.x), y: toUnits(input.y) });
    this.#inputLog.push(move);
    this.#dot = clampToArena({ x: this.#dot.x + move.x, y: this.#dot.y + move.y });
    this.#path[tick * 2] = this.#dot.x;
    this.#path[tick * 2 + 1] = this.#dot.y;

    let pickedSpark = false;
    let roundEnded = false;
    if (this.#hitsGhost(tick)) {
      this.#death = { cause: 'ghost', round, tick };
    } else {
      if (this.#sparkTick === null && distanceSq(this.#dot, this.#spark) <= SPARK_PICKUP_SQ) {
        this.#sparkTick = tick;
        pickedSpark = true;
      }
      if (tick < ROUND_TICKS - 1) {
        this.#tick = tick + 1;
      } else if (this.#sparkTick === null) {
        this.#death = { cause: 'missed-spark', round, tick };
      } else {
        this.#endRound(this.#sparkTick);
        roundEnded = true;
      }
    }
    return { round, tick, pickedSpark, roundEnded, death: this.#death };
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
    add(this.#round);
    add(this.#tick);
    add(this.#dot.x);
    add(this.#dot.y);
    add(this.#spark.x);
    add(this.#spark.y);
    add(this.#sparkTick ?? -1);
    add(this.#sparkTicks);
    add(this.#death === null ? 0 : this.#death.cause === 'ghost' ? 1 : 2);
    for (const path of this.#ghosts) path.forEach(add);
    this.#path.forEach(add);
    return hash;
  }

  #hitsGhost(tick: number): boolean {
    if (tick < GHOST_PHASE_IN_TICKS) return false;
    return this.#ghosts.some((_, i) => distanceSq(this.#dot, this.ghostPosition(i, tick)) < GHOST_HIT_SQ);
  }

  #endRound(sparkTick: number): void {
    this.#ghosts.push(this.#path);
    this.#path = new Int32Array(PATH_LENGTH);
    this.#sparkTicks += sparkTick;
    this.#sparkTick = null;
    this.#round += 1;
    this.#tick = 0;
    this.#spark = this.#sparkFor(this.#round);
  }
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
      readonly round: number;
      readonly tick: number;
      readonly roundsSurvived: number;
      readonly sparkTicks: number;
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
    if (!step(run, input)) return { valid: false, reason: 'input after death', index };
  }
  const { round, tick, roundsSurvived, sparkTicks, death } = run;
  return { valid: true, round, tick, roundsSurvived, sparkTicks, death, checksum: run.checksum() };
}
