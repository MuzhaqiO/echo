// First-time hints: which one to show for a moment of play, once per save.

export type HintId = 'move' | 'echo' | 'hunter' | 'power' | 'pad' | 'mud' | 'portal' | 'bar' | 'ice' | 'wind' | 'winding' | 'shop-powers';

/** What just happened in play (or the menu) that a hint may explain. */
export type TutorialEvent =
  | 'first-round-start'
  | 'first-echo'
  | 'hunter-moves'
  | 'first-power'
  | 'meet-pad'
  | 'meet-mud'
  | 'meet-portal'
  | 'meet-bar'
  | 'meet-ice'
  | 'meet-wind'
  | 'winding-field'
  | 'shop-powers';

export interface Hint {
  readonly id: HintId;
  readonly event: TutorialEvent;
  readonly text: string;
  /** How long it shows, in ms of real time; 0 until the player moves. */
  readonly ms: number;
}

export const HINTS: readonly Hint[] = [
  { id: 'move', event: 'first-round-start', text: 'Drag your ghost, or steer with the joystick,\nto catch the star', ms: 0 },
  { id: 'echo', event: 'first-echo', text: "That's your echo: it replays your last run.\nDon't touch it!", ms: 3_200 },
  { id: 'hunter', event: 'hunter-moves', text: 'The dark one hunts you. Keep moving!', ms: 3_000 },
  { id: 'power', event: 'first-power', text: '5 stars in a row: a superpower!\nTap its button (or Space) when you need it.', ms: 3_800 },
  { id: 'pad', event: 'meet-pad', text: 'Pads push you the way their arrows point', ms: 3_200 },
  { id: 'mud', event: 'meet-mud', text: 'Mud slows you down', ms: 2_800 },
  { id: 'portal', event: 'meet-portal', text: 'Step in a portal to come out of its twin', ms: 3_200 },
  { id: 'bar', event: 'meet-bar', text: "Spinning bars push you aside.\nThey can't hurt you", ms: 3_200 },
  { id: 'ice', event: 'meet-ice', text: 'Ice: you slide a little', ms: 2_800 },
  { id: 'wind', event: 'meet-wind', text: 'Wind gives you a soft push', ms: 2_800 },
  { id: 'winding', event: 'winding-field', text: 'A winding path: the star may be round the bend', ms: 3_200 },
  { id: 'shop-powers', event: 'shop-powers', text: 'Upgrades make a power last longer.\nA charge starts a round holding one.', ms: 0 },
];

/** The hazard kinds, in the order a run's start explains them, and their events. */
const MEET: readonly (readonly ['pad' | 'mud' | 'portal' | 'bar' | 'ice' | 'wind', TutorialEvent])[] = [
  ['pad', 'meet-pad'],
  ['mud', 'meet-mud'],
  ['portal', 'meet-portal'],
  ['bar', 'meet-bar'],
  ['ice', 'meet-ice'],
  ['wind', 'meet-wind'],
];

/**
 * The one hint a run's start shows, for what is new on its field: the first unseen hazard kind
 * on it, else a winding path seen for the first time. Null when nothing is new.
 */
export function fieldHint(seen: readonly string[], kinds: readonly string[], winding: boolean): Hint | null {
  for (const [kind, event] of MEET) {
    if (!kinds.includes(kind)) continue;
    const hint = nextHint(seen, event);
    if (hint) return hint;
  }
  return winding ? nextHint(seen, 'winding-field') : null;
}

export const HINT_IDS: readonly HintId[] = HINTS.map((hint) => hint.id);

/** The hint for `event` that this save has not seen yet, or null. */
export function nextHint(seen: readonly string[], event: TutorialEvent): Hint | null {
  return HINTS.find((hint) => hint.event === event && !seen.includes(hint.id)) ?? null;
}

/** `seen` with `id` added (no duplicates). */
export function markSeen(seen: readonly string[], id: HintId): string[] {
  return seen.includes(id) ? [...seen] : [...seen, id];
}
