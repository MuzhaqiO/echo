// The text a player shares after the daily: the day, the score, and one square per catch.
import { POWER_CATCH_TICKS, QUICK_CATCH_TICKS } from './config';

export type DailyEnd = 'echo' | 'hunter' | 'time';

export interface DailyResult {
  /** The UTC day key, YYYY-MM-DD. */
  readonly day: string;
  readonly catches: number;
  readonly streak: number;
  /** The loop tick of each catch, in order. */
  readonly catchTicks: readonly number[];
  readonly end: DailyEnd;
  readonly powers: number;
  readonly url: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const END_MARK: Record<DailyEnd, string> = { echo: '💀', hunter: '👹', time: '⏰' };
const PER_LINE = 10;
const MAX_SQUARES = 40;

/** "2026-12-29" as "29 Dec 2026". */
export function shareDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return `${date ?? ''} ${MONTHS[(month ?? 1) - 1] ?? ''} ${year ?? ''}`;
}

/** A square per catch: green under the Quick! time, yellow within the power streak time, orange slower. */
export function catchSquare(tick: number): string {
  if (tick < QUICK_CATCH_TICKS) return '🟩';
  return tick < POWER_CATCH_TICKS ? '🟨' : '🟧';
}

export function shareText(result: DailyResult): string {
  const squares = result.catchTicks.slice(0, MAX_SQUARES).map(catchSquare);
  if (result.catchTicks.length > MAX_SQUARES) squares.push('…');
  squares.push(END_MARK[result.end]);
  const lines: string[] = [];
  for (let i = 0; i < squares.length; i += PER_LINE) lines.push(squares.slice(i, i + PER_LINE).join(''));
  const plural = result.catches === 1 ? 'catch' : 'catches';
  const extras = [`🔥 ${result.streak}-day streak`, ...(result.powers > 0 ? [`⚡ ${result.powers} ${result.powers === 1 ? 'power' : 'powers'}`] : [])];
  return [`Echo daily · ${shareDay(result.day)}`, `⭐ ${result.catches} ${plural} · ${extras.join(' · ')}`, ...lines, result.url].join('\n');
}
