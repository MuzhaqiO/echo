import { describe, expect, it } from 'vitest';
import { findMission, MISSIONS, missionsFor, missionsOn, NO_MISSIONS, progressText, recordMission, type Mission } from '../../src/logic/missions';

const DAY = '2026-12-29';

/** A day whose missions include `id`, searched from DAY on. */
function dayWith(id: string): string {
  for (let d = 1; d <= 300; d++) {
    const day = `2027-${String(Math.ceil(d / 28)).padStart(2, '0')}-${String(((d - 1) % 28) + 1).padStart(2, '0')}`;
    if (missionsFor(day).some((m) => m.id === id)) return day;
  }
  throw new Error(`no day with ${id}`);
}

describe('daily missions', () => {
  it('picks 3 different missions per day, the same every time', () => {
    const picked = missionsFor(DAY);
    expect(picked).toHaveLength(3);
    expect(new Set(picked.map((m) => m.id)).size).toBe(3);
    expect(missionsFor(DAY)).toEqual(picked);
    const days = Array.from({ length: 20 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
    expect(new Set(days.map((d) => missionsFor(d).map((m) => m.id).join())).size).toBeGreaterThan(5);
  });

  it('starts each day fresh', () => {
    const today = missionsOn(NO_MISSIONS, DAY);
    expect(today).toMatchObject({ day: DAY, progress: [0, 0, 0], done: [false, false, false] });
    expect(missionsOn(today, DAY)).toBe(today);
    expect(missionsOn(today, '2026-12-30').day).toBe('2026-12-30');
  });

  it('counts events toward their missions and completes each once', () => {
    const day = dayWith('catch-15');
    const catchMission = findMission('catch-15') as Mission;
    let state = missionsOn(NO_MISSIONS, day);
    const slot = state.ids.indexOf('catch-15');
    let completed: Mission[] = [];
    for (let i = 0; i < 14; i++) ({ state, completed } = recordMission(state, day, 'catch'));
    expect([state.progress[slot], state.done[slot], completed]).toEqual([14, false, []]);
    ({ state, completed } = recordMission(state, day, 'catch'));
    expect(completed).toEqual([catchMission]);
    expect(state.done[slot]).toBe(true);
    ({ state, completed } = recordMission(state, day, 'catch', 5));
    expect([state.progress[slot], completed]).toEqual([15, []]);
  });

  it('counts hunter time in ticks, shown in seconds', () => {
    const day = dayWith('hunter-10');
    let state = missionsOn(NO_MISSIONS, day);
    const slot = state.ids.indexOf('hunter-10');
    ({ state } = recordMission(state, day, 'hunter-tick', 300));
    const mission = findMission('hunter-10') as Mission;
    expect(progressText(mission, state.progress[slot] ?? 0)).toBe('5 / 10 s');
    expect(recordMission(state, day, 'hunter-tick', 400).completed).toEqual([mission]);
  });

  it('ignores events of no mission today, and resets on a new day', () => {
    const today = missionsOn(NO_MISSIONS, DAY);
    const unused = MISSIONS.find((m) => !today.ids.includes(m.id));
    if (!unused) throw new Error('every mission is picked');
    expect(recordMission(today, DAY, unused.event).state).toBe(today);
    const next = recordMission(today, '2026-12-30', 'catch').state;
    expect(next.day).toBe('2026-12-30');
  });
});
