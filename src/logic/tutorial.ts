// First-time hints: which one to show for a moment of play, once per save.

export type HintId = 'move' | 'echo' | 'hunter' | 'power';

/** What just happened in play that a hint may explain. */
export type TutorialEvent = 'first-round-start' | 'first-echo' | 'hunter-moves' | 'first-power';

export interface Hint {
  readonly id: HintId;
  readonly event: TutorialEvent;
  readonly text: string;
  /** How long it shows, in ms of real time; 0 until the player moves. */
  readonly ms: number;
}

export const HINTS: readonly Hint[] = [
  { id: 'move', event: 'first-round-start', text: 'Hold anywhere and steer, or use the arrows,\nto catch the star', ms: 0 },
  { id: 'echo', event: 'first-echo', text: "That's your echo: it replays your last run.\nDon't touch it!", ms: 3_200 },
  { id: 'hunter', event: 'hunter-moves', text: 'The dark one hunts you. Keep moving!', ms: 3_000 },
  { id: 'power', event: 'first-power', text: '3 quick stars in a row: a superpower!\nTap its button (or Space) when you need it.', ms: 3_800 },
];

export const HINT_IDS: readonly HintId[] = HINTS.map((hint) => hint.id);

/** The hint for `event` that this save has not seen yet, or null. */
export function nextHint(seen: readonly string[], event: TutorialEvent): Hint | null {
  return HINTS.find((hint) => hint.event === event && !seen.includes(hint.id)) ?? null;
}

/** `seen` with `id` added (no duplicates). */
export function markSeen(seen: readonly string[], id: HintId): string[] {
  return seen.includes(id) ? [...seen] : [...seen, id];
}
