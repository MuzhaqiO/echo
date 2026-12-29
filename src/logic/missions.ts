// Daily missions: three small goals a day, picked by the day, paid in coins once each.
import { MISSIONS_PER_DAY, TICKS_PER_SECOND } from './config';
import { createRng } from './rng';

export type MissionEvent = 'catch' | 'close' | 'quick' | 'clear' | 'clear-3-stars' | 'clear-5-no-shield' | 'daily' | 'hunter-tick';

export interface Mission {
  readonly id: string;
  readonly event: MissionEvent;
  readonly target: number;
  readonly coins: number;
  readonly text: string;
}

export const MISSIONS: readonly Mission[] = [
  { id: 'catch-15', event: 'catch', target: 15, coins: 15, text: 'Catch 15 stars' },
  { id: 'close-5', event: 'close', target: 5, coins: 20, text: 'Get 5 Close! pops' },
  { id: 'quick-4', event: 'quick', target: 4, coins: 20, text: 'Make 4 Quick! catches' },
  { id: 'clear-3', event: 'clear', target: 3, coins: 20, text: 'Clear 3 rounds' },
  { id: 'three-stars', event: 'clear-3-stars', target: 1, coins: 25, text: 'Clear a round with 3 stars' },
  { id: 'no-shield-5', event: 'clear-5-no-shield', target: 1, coins: 30, text: 'Clear round 5 or later without a shield' },
  { id: 'daily', event: 'daily', target: 1, coins: 15, text: "Play today's daily" },
  { id: 'hunter-10', event: 'hunter-tick', target: 10 * TICKS_PER_SECOND, coins: 25, text: 'Stay alive 10 s with a hunter out' },
];

export interface MissionState {
  /** UTC day key the missions are for, or null before the first one. */
  readonly day: string | null;
  readonly ids: readonly string[];
  readonly progress: readonly number[];
  readonly done: readonly boolean[];
}

export const NO_MISSIONS: MissionState = { day: null, ids: [], progress: [], done: [] };

export function findMission(id: string): Mission | undefined {
  return MISSIONS.find((mission) => mission.id === id);
}

/** FNV-1a of the day key, so each day has its own pick. */
function daySeed(day: string): number {
  let hash = 0x811c9dc5;
  for (const char of `missions-${day}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
}

/** The day's missions: MISSIONS_PER_DAY different ones, the same for everyone that day. */
export function missionsFor(day: string): Mission[] {
  const rng = createRng(daySeed(day));
  const pool = [...MISSIONS];
  const picked: Mission[] = [];
  while (picked.length < MISSIONS_PER_DAY && pool.length > 0) {
    const [mission] = pool.splice(rng.int(0, pool.length - 1), 1);
    if (mission) picked.push(mission);
  }
  return picked;
}

/** The state for `day`: unchanged on the same day, a fresh pick on a new one. */
export function missionsOn(state: MissionState, day: string): MissionState {
  if (state.day === day && state.ids.length === MISSIONS_PER_DAY) return state;
  const ids = missionsFor(day).map((mission) => mission.id);
  return { day, ids, progress: ids.map(() => 0), done: ids.map(() => false) };
}

/** Counts `n` of `event` on `day`; returns the new state and the missions it just completed. */
export function recordMission(state: MissionState, day: string, event: MissionEvent, n = 1): { state: MissionState; completed: Mission[] } {
  const today = missionsOn(state, day);
  const completed: Mission[] = [];
  const progress = [...today.progress];
  const done = [...today.done];
  today.ids.forEach((id, i) => {
    const mission = findMission(id);
    if (!mission || mission.event !== event || done[i] === true || n <= 0) return;
    const next = Math.min(mission.target, (progress[i] ?? 0) + n);
    progress[i] = next;
    if (next >= mission.target) {
      done[i] = true;
      completed.push(mission);
    }
  });
  if (completed.length === 0 && progress.every((p, i) => p === today.progress[i])) return { state: today, completed };
  return { state: { ...today, progress, done }, completed };
}

/** How a mission's progress reads, such as "3 / 5" or "4 / 10 s". */
export function progressText(mission: Mission, progress: number): string {
  if (mission.event === 'hunter-tick') return `${Math.floor(progress / TICKS_PER_SECOND)} / ${mission.target / TICKS_PER_SECOND} s`;
  return `${progress} / ${mission.target}`;
}
