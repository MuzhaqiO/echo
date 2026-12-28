// Tuning knobs from docs/GDD.md ("Rules in numbers"): rule knobs first, then input and display.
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

// Input and display knobs. These do not affect replays.

/** Arena units the dot moves per arena unit of finger motion, in percent. */
export const DRAG_GAIN_PERCENT = 100;
/** A slow frame runs at most this many ticks; the rest of its time is dropped. */
export const MAX_TICKS_PER_FRAME = 5;
/** The dot is drawn this much larger than its hitbox. */
export const DOT_DRAW_SCALE = 16 / 10;
/** Ghosts are drawn as big as the player: you can graze a ghost's edge and live. */
export const GHOST_DRAW_SCALE = DOT_DRAW_SCALE;
export const HUD_BAND_PX = 56;
/** Arena diameter as a share of min(width, height minus the HUD band). */
export const ARENA_SCREEN_FRACTION = 0.92;
/** Banners, in ms of real time; no ticks run while one shows. */
export const ROUND_INTRO_MS = 900;
export const ROUND_CLEAR_MS = 1_800;
export const DEATH_PAUSE_MS = 700;
/** Ghost opacity once solid, and while phasing in (harmless). */
export const GHOST_SOLID_ALPHA = 0.85;
export const GHOST_PHASE_IN_ALPHA = 0.35;
/** Ghosts bob up and down by this share of their radius (drawing only). */
export const GHOST_BOB_FRACTION = 0.08;
/** Star pickup pitch: this many Hz on the first catch of a round, one semitone higher per catch. */
export const SPARK_PITCH_HZ = 660;
export const SPARK_PITCH_MAX_SEMITONES = 12;
/** Loudness of all sound effects, 0 to 1. */
export const SFX_VOLUME = 0.3;

// Progress and economy (docs/GDD.md "Progress and economy"). These do not affect replays.

/** 3 stars when a round's spark ticks are at most this many per catch (round N has N + 1 catches). */
export const PAR_TICKS_PER_CATCH = 180;
export const FIRST_CLEAR_COINS = 10;
export const FIRST_CLEAR_COINS_PER_ROUND = 2;
export const REPLAY_CLEAR_COINS = 3;
export const COINS_PER_NEW_STAR = 5;
/** The first clear of every round that is a multiple of this gives a free shield. */
export const FREE_SHIELD_EVERY = 5;
export const MAX_SHIELDS = 9;
export const SHIELD_PRICE = 60;
