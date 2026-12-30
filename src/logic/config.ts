// Tuning knobs from docs/GDD.md ("Rules in numbers"): rule knobs first, then input and display.
// Changing a rule knob invalidates saved replays and golden checksums.

export const TICKS_PER_SECOND = 60;
export const ROUND_TICKS = 480;
/** Units from the middle to the top edge of the field box; the screen fits the box (half sizes below). */
export const ARENA_RADIUS = 10_000;
/** Fields fit a box this wide and tall (half sizes): about the shape of a sideways phone. */
export const FIELD_HALF_W = 17_000;
export const FIELD_HALF_H = ARENA_RADIUS;
export const START_X = 0;
export const START_Y = 0;
export const DOT_RADIUS = 370;
export const GHOST_RADIUS = 370;
/** Round goals: round N needs N echoes up to this round, then they rise slowly to GOAL_MAX at GOAL_MAX_ROUND. */
export const GOAL_EASY_ROUNDS = 5;
export const GOAL_MAX = 25;
export const GOAL_MAX_ROUND = 50;
/** A round's body radius by its goal (index goal - 1): very big at first, smaller as the echoes grow in number. */
export const GOAL_RADII: readonly number[] = [
  700, 640, 590, 550, 515, 485, 460, 440, 420, 400, 388, 376, 365, 355, 345, 336, 328, 320, 313, 306, 300, 294, 288, 283, 278,
];
/** A ghost hits when the bodies overlap: closer than this share of the two radii, centre to centre (a little forgiving). */
export const HIT_PERCENT = 85;
export const SPARK_RADIUS = 420;
/** Longest input vector per tick, in units. */
export const SPEED_CAP = 140;
/** Ghosts are harmless during ticks 0 to GHOST_PHASE_IN_TICKS - 1. */
export const GHOST_PHASE_IN_TICKS = 20;
/** The reverse boss: an echo starts where you caught the star, so it waits twice as long to turn solid. */
export const REVERSE_PHASE_IN_TICKS = 40;
export const REAPPEAR_MARKER_TICKS = 60;
export const GHOST_LOOK_AHEAD_TICKS = 20;
/** A solid ghost passing this close (centre to centre) without a hit is a near miss. */
export const NEAR_MISS_DISTANCE = 1_250;
export const SPARK_EDGE_MARGIN = 1_200;
/** Field coins (src/logic/coins.ts): one a loop, this far from the star (a short detour), off the start and the edge. */
export const COIN_RADIUS = 380;
export const COIN_MIN_FROM_STAR = 2_500;
export const COIN_MAX_FROM_STAR = 7_000;
export const COIN_MIN_FROM_START = 2_000;
export const COIN_EDGE_MARGIN = 1_200;
/** Coins a field coin is worth. */
export const FIELD_COIN_VALUE = 2;
/** Clearing a round with every field coin picked up pays this on top. */
export const COLLECT_ALL_BONUS = 10;
/** When this many ghosts are on the field, one of them (picked by the seed) starts to chase you. */
export const CHASER_MIN_GHOSTS = 5;
/** Chaser speed in percent of SPEED_CAP: from 5 ghosts, from 10, and from 15 on. */
export const CHASER_SPEED_PERCENT = [60, 70, 80] as const;
export const CHASER_FASTER_AT = [10, 15] as const;
/** After a shield revive, ghosts cannot kill for this many ticks. */
export const REVIVE_GRACE_TICKS = 90;
/** The revive spot keeps away from where the ghosts will be over this many ticks. */
export const REVIVE_LOOK_AHEAD_TICKS = 60;
/** Revive candidates: a square grid with this spacing, inside SPARK_EDGE_MARGIN of the edge. */
export const REVIVE_GRID_STEP = 1_100;
export const SPARK_MIN_DISTANCE = 6_500;
/** On a winding corridor a spark is at most this far from the last one along the corridor (about 3.8 s at the cap). */
export const SPARK_MAX_WALK = 32_000;
export const SPARK_PLACEMENT_ATTEMPTS = 64;
export const DAILY_ATTEMPTS = 3;
export const DAILY_SEED_PREFIX = 'echo-v3-';
/** The weekly challenge's seed text before the week key. */
export const WEEKLY_SEED_PREFIX = 'echo-week-v1-';
/** Daily missions per UTC day. */
export const MISSIONS_PER_DAY = 3;
/** Hunter ticks are saved in batches of this many, not every tick. */
export const HUNTER_TICKS_FLUSH = 60;
/** Seed of the round campaign: every player sees the same sparks in round N (via roundSeed). */
export const CAMPAIGN_SEED = 0x4543_484f;

// Input and display knobs. These do not affect replays.

/** Arena units the dot moves per arena unit of finger motion, in percent. */
export const DRAG_GAIN_PERCENT = 100;
/** Touch joystick: the base's radius in screen px, and the still zone in percent of it. */
export const STICK_RADIUS_PX = 62;
export const STICK_DEAD_PERCENT = 14;
/** The resting stick's gap from the screen's bottom corner, in px. */
export const STICK_CORNER_GAP_PX = 26;
/** A touch this close to the player's ghost (px, at least) drags it instead of starting the stick. */
export const GRAB_MIN_PX = 56;
/** A slow frame runs at most this many ticks; the rest of its time is dropped. */
export const MAX_TICKS_PER_FRAME = 5;
/** The dot is drawn this much larger than its hitbox. */
export const DOT_DRAW_SCALE = 16 / 10;
/** Ghosts are drawn as big as the player: you can graze a ghost's edge and live. */
export const GHOST_DRAW_SCALE = DOT_DRAW_SCALE;
export const HUD_BAND_PX = 56;
/** The field box's height as a share of the screen below the HUD band (less if the width is short). */
export const ARENA_SCREEN_FRACTION = 0.92;
/** Banners, in ms of real time; no ticks run while one shows. */
export const ROUND_INTRO_MS = 1_400;
/** A round's intro with nothing new to say: just its number. */
export const ROUND_QUIET_INTRO_MS = 900;
/** The next round's field fades in this long once the player goes on from a clear. */
export const ROUND_FADE_MS = 600;
/** Ghost opacity once solid, and while phasing in (harmless). */
export const GHOST_SOLID_ALPHA = 0.85;
export const GHOST_PHASE_IN_ALPHA = 0.35;
/** Path hints: dots where each replaying ghost will be, every HINT_EVERY ticks up to HINT_TICKS ahead. */
export const HINT_TICKS = 60;
export const HINT_EVERY = 6;
export const HINT_ALPHA = 0.4;
/** After a death the killer's path shows this long, fading out. */
export const KILLER_PATH_MS = 1_600;
/** Ghosts bob up and down by this share of their radius (drawing only). */
export const GHOST_BOB_FRACTION = 0.08;
/** Star pickup pitch: this many Hz on the first catch of a round, one semitone higher per catch. */
export const SPARK_PITCH_HZ = 660;
export const SPARK_PITCH_MAX_SEMITONES = 12;
/** Loudness of all sound effects, 0 to 1. */
export const SFX_VOLUME = 0.3;
/** Background music: its volume, and how many echoes bring in each layer and tempo. */
/** Music gain at 100 % volume; the Settings volume scales it. */
export const MUSIC_VOLUME = 0.16;
export const DEFAULT_MUSIC_VOLUME = 70;
export const MUSIC_VOLUME_STEP = 10;
export const MUSIC_ARP_FROM = 2;
export const MUSIC_BASS_FROM = 5;
export const MUSIC_HATS_FROM = 10;
/** Tempo with fewer than 5 echoes, 5 to 9, and 10 or more. */
export const MUSIC_BPM = [92, 100, 108] as const;
/** The music dips to this share of its volume for a moment when you die. */
export const MUSIC_DUCK = 0.25;

// Progress and economy (docs/GDD.md "Progress and economy"). These do not affect replays.

/** 3 stars when a round's spark ticks are at most this many per catch (round N has N + 1 catches). */
export const PAR_TICKS_PER_CATCH = 240;
export const FIRST_CLEAR_COINS = 10;
export const FIRST_CLEAR_COINS_PER_ROUND = 2;
export const REPLAY_CLEAR_COINS = 3;
export const COINS_PER_NEW_STAR = 5;
/** The first clear of every round that is a multiple of this gives a free shield. */
export const FREE_SHIELD_EVERY = 5;
export const MAX_SHIELDS = 9;
export const SHIELD_PRICE = 60;
/** Daily coins: this many per catch, plus DAILY_STREAK_COINS per streak day up to DAILY_STREAK_CAP. */
export const DAILY_COINS_PER_CATCH = 1;
export const DAILY_STREAK_COINS = 5;
export const DAILY_STREAK_CAP = 7;
/** Endless coins per catch, before the difficulty's share (src/logic/endless.ts). */
export const ENDLESS_COINS_PER_CATCH = 2;
/** Endless: extra coins for each modifier switched on, in percent of the usual. */
export const MODIFIER_COIN_PERCENT = 25;
/** Chapters: rounds in each, and the coins for earning all of a chapter's stars (once). */
export const CHAPTER_ROUNDS = 10;
export const CHAPTER_REWARD = 100;


// Game feel (docs/GDD.md "Progress and economy" and T19). Drawing and sound only.

/** A catch within this many ticks of the loop start is "Quick!" (+1 coin). */
export const QUICK_CATCH_TICKS = 90;
/** Danger glow: an echo glows from this many percent of the hit distance (centre to centre) and fully red at the hit. */
export const DANGER_FROM_PERCENT = 190;
/** Catch combo: the most extra coins one catch of a quick streak pays. */
export const COMBO_MAX_BONUS = 4;
export const POP_COINS = 1;
/** The timer ring turns red, and beeps every WARN_BEEP_EVERY ticks, for this many ticks before a missed spark. */
export const WARN_TICKS = 120;
export const WARN_BEEP_EVERY = 30;
export const HIT_STOP_MS = 100;
export const SHAKE_MS = 250;
export const SHAKE_INTENSITY = 0.012;
export const VIBRATE_CATCH_MS = 15;
export const VIBRATE_DEATH_MS = 120;
/** A tap skips a clear or death banner once it has shown this long. */
export const BANNER_SKIP_AFTER_MS = 250;

/** Catches in a row, without dying, that earn a superpower. */
export const POWER_STREAK = 5;
/** Share squares: a catch within this many ticks of its loop is yellow, slower is orange (4 s). */
export const SHARE_STEADY_TICKS = 240;
/** How long each power lasts, in ticks, in the order of POWERS: freeze, ghost walk, slow-mo, magnet, dash, decoy. */
export const POWER_TICKS: readonly number[] = [180, 180, 300, 300, 30, 180];
/** Each upgrade level adds this many ticks, per power in POWERS order (0.6 s, 0.6 s, 1 s, 1 s, 1/6 s, 0.6 s). */
export const POWER_LEVEL_TICKS: readonly number[] = [36, 36, 60, 60, 10, 36];
/** Dash: the dot moves this many units a tick (2.2x the speed cap) the way it is steered, or last went. */
export const DASH_SPEED = 308;
export const POWER_MAX_LEVEL = 3;
/** The price of upgrade level 1, 2 and 3. */
export const POWER_UPGRADE_PRICES: readonly number[] = [60, 120, 200];
/** A power charge: a round attempt starts holding a power; spent when that power is used. */
export const CHARGE_PRICE = 50;
export const MAX_CHARGES = 3;
/** The magnet multiplies the star's pickup distance by this. */
export const MAGNET_REACH = 3;

/** Field hazards: the first round with speed pads, with mud, with portals. */
export const HAZARDS_FROM: readonly number[] = [7, 13, 19, 25, 31, 37];
/** Ice (from round 31): you keep ICE_KEEP of your last move each tick, so you slide a little. */
export const ICE_RADIUS = 1_500;
export const ICE_KEEP: readonly [number, number] = [3, 4];
/** Wind (from round 37): a soft push, well under top speed, so walking against it always works. */
export const WIND_RADIUS = 1_700;
export const WIND_PUSH = 55;
/** Spinning bars: half length and half thickness, and ticks for one slow turn (10 s). */
export const BAR_HALF_LENGTH = 2_600;
export const BAR_HALF_WIDTH = 300;
export const BAR_TURN_TICKS = 600;
export const PAD_RADIUS = 1_100;
export const MUD_RADIUS = 1_400;
export const PORTAL_RADIUS = 800;
/** Movement on a pad and in mud, as a fraction [numerator, denominator]. */
/** A pad pushes everything on it this many units a tick its way: more than SPEED_CAP, so walking against it loses ground. */
export const PAD_PUSH = 165;
/** The fastest anything moves on a pad, running with the push. */
export const PAD_MAX_SPEED = 250;
export const MUD_SPEED: readonly [number, number] = [1, 2];

/** Every this many rounds is a boss round (src/logic/boss.ts), cleared for BOSS_COIN_MULTIPLIER times the coins. */
export const BOSS_EVERY = 10;
export const BOSS_COIN_MULTIPLIER = 2;
/** Drift boss: the star's speed, in units per tick. */
export const STAR_DRIFT_SPEED = 32;
/** Closing walls: the deadly edge starts closing after this many ticks of a loop, up to SHRINK_MAX by its end. */
export const SHRINK_START_TICKS = 60;
export const SHRINK_MAX = 2_600;
/** Rush boss: echoes replay this much faster, as a fraction. */
export const RUSH_SPEED: readonly [number, number] = [3, 2];

/** "Watch replay": the attempt plays again this many times as fast, and holds on its end this long. */
export const REPLAY_SPEED = 2;
export const REPLAY_END_MS = 900;
