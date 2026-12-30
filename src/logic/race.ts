// Race your best: today's best daily try, saved as its inputs, re-simulated beside the player as a
// harmless gold ghost (docs/GDD.md "Race your best"). The rules are deterministic, so the inputs are enough.
import { SPEED_CAP } from './config';
import type { Vec } from './vec';

export interface BestRun {
  /** The UTC day (YYYY-MM-DD) of the try: the daily seed is the day's. */
  readonly day: string;
  /** Every tick's input, packed (packInputs). */
  readonly inputs: string;
  /** Input indexes at which a power was used (`Run.powerUses`). */
  readonly powerUses: readonly number[];
  readonly catches: number;
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const SPAN = SPEED_CAP * 2 + 1;

/** Three characters per input: x and y, each shifted to 0..2*SPEED_CAP, as one base-64 number. */
export function packInputs(log: readonly Vec[]): string {
  let out = '';
  for (const v of log) {
    const x = Math.min(SPAN - 1, Math.max(0, Math.trunc(v.x) + SPEED_CAP));
    const y = Math.min(SPAN - 1, Math.max(0, Math.trunc(v.y) + SPEED_CAP));
    const n = x * SPAN + y;
    out += (DIGITS[n >> 12] ?? 'A') + (DIGITS[(n >> 6) & 63] ?? 'A') + (DIGITS[n & 63] ?? 'A');
  }
  return out;
}

/** The inputs back, or null when the text is not packed inputs. */
export function unpackInputs(text: string): Vec[] | null {
  if (text.length % 3 !== 0) return null;
  const out: Vec[] = [];
  for (let i = 0; i < text.length; i += 3) {
    const a = DIGITS.indexOf(text[i] ?? '');
    const b = DIGITS.indexOf(text[i + 1] ?? '');
    const c = DIGITS.indexOf(text[i + 2] ?? '');
    if (a < 0 || b < 0 || c < 0) return null;
    const n = (a << 12) | (b << 6) | c;
    const x = Math.floor(n / SPAN);
    const y = n % SPAN;
    if (x >= SPAN) return null;
    out.push({ x: x - SPEED_CAP, y: y - SPEED_CAP });
  }
  return out;
}

/** A try replaces the saved best when that is from another day, or it caught more stars. */
export function beatsBest(catches: number, day: string, best: BestRun | null): boolean {
  return best === null || best.day !== day || catches > best.catches;
}

/** Ahead (1), level (0) or behind (-1) of the best try, by catches at the same tick. */
export function raceLead(mine: number, theirs: number): -1 | 0 | 1 {
  return mine > theirs ? 1 : mine < theirs ? -1 : 0;
}

/** A saved best try, or null when it is missing or broken. */
export function parseBestRun(value: unknown): BestRun | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const { day, inputs, powerUses, catches } = raw;
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  if (typeof inputs !== 'string' || unpackInputs(inputs) === null) return null;
  if (typeof catches !== 'number' || !Number.isInteger(catches) || catches < 0) return null;
  const ticks = inputs.length / 3;
  if (!Array.isArray(powerUses)) return null;
  const uses = powerUses.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= ticks);
  if (uses.length !== powerUses.length || uses.some((n, i) => i > 0 && n <= (uses[i - 1] ?? -1))) return null;
  return { day, inputs, powerUses: uses, catches };
}
