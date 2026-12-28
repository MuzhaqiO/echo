// Tuning knobs from docs/GDD.md ("Rules in numbers"). Rule knobs only for now.
// Changing a rule knob invalidates saved replays and golden checksums.

export const TICKS_PER_SECOND = 60;
export const ROUND_TICKS = 480;
export const ARENA_RADIUS = 10_000;
export const START_X = 0;
export const START_Y = 0;
export const DOT_RADIUS = 320;
export const GHOST_RADIUS = 320;
export const SPARK_RADIUS = 420;
/** Longest input vector per tick, in units. */
export const SPEED_CAP = 110;
/** Ghosts are harmless during ticks 0 to GHOST_PHASE_IN_TICKS - 1. */
export const GHOST_PHASE_IN_TICKS = 20;
export const REAPPEAR_MARKER_TICKS = 60;
export const GHOST_LOOK_AHEAD_TICKS = 20;
export const SPARK_EDGE_MARGIN = 1_200;
export const SPARK_MIN_DISTANCE = 5_000;
export const SPARK_PLACEMENT_ATTEMPTS = 64;
export const DAILY_ATTEMPTS = 3;
export const DAILY_SEED_PREFIX = 'echo-v1-';
