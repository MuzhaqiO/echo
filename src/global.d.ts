// Flags the smoke test and scripted playthroughs read from the page.
export {};

/** Plain snapshot of the Play scene, updated every tick. */
interface PlayState {
  scene: 'Play';
  mode: 'rounds' | 'daily' | 'practice' | 'endless' | 'weekly';
  /** Endless mode's difficulty, else null. */
  difficulty: 'easy' | 'normal' | 'hard' | null;
  /** This loop's field coin (arena units), null once picked up; coins picked up this run. */
  coin: { x: number; y: number } | null;
  coinsPicked: number;
  /** Ticks to catch each star in this run. */
  loopTicks: number;
  /** Race your best (daily): the best try's catches so far, its next input and whether it lives. */
  race: { catches: number; index: number; alive: boolean } | null;
  seed: number;
  /** Game round (level), from 1. */
  round: number;
  /** 480-tick loop inside the round, from 1. */
  loop: number;
  /** Ghosts to survive with to clear the round. */
  goal: number;
  phase: 'intro' | 'playing' | 'cleared' | 'dead' | 'choice' | 'paused' | 'replay';
  /** The current round's intro banner: title, then its lines (empty when there is nothing new). */
  intro: readonly [string, string];
  /** Background music: making notes now, and which layers. */
  music: { running: boolean; layers: string; mood: { transpose: number; tempoPercent: number } };
  /** The "Rotate your phone" cover shows (a phone held upright). */
  rotate: boolean;
  /** Superpowers: the held one, catches in a row toward the next, and the one in use. */
  power: { held: string | null; streak: number; active: string | null };
  /** Next tick to simulate in this loop. */
  tick: number;
  ghosts: number;
  alive: boolean;
  /** Highest round cleared (saved). */
  score: number;
  coins: number;
  shields: number;
  /** This loop's spark in arena units, null once collected. */
  spark: { x: number; y: number } | null;
  /** Dot center in arena units. */
  dot: { x: number; y: number };
  /** The player's ghost on screen, in px (where a finger can grab it). */
  dotPx: { x: number; y: number };
  /** Each ghost's position, path frame and whether it can kill, this tick. */
  echoes: { x: number; y: number; frame: number; solid: boolean }[];
}

/** The Menu, with the saved progress it shows. */
interface MenuState {
  scene: 'Menu';
  /** Round "Play" continues at. */
  nextRound: number;
  coins: number;
  shields: number;
  stars: number;
  /** Panel on show over the menu. */
  panel: 'none' | 'rounds' | 'shop' | 'settings' | 'missions' | 'stats' | 'badges' | 'endless' | 'weekly' | 'help' | 'welcome' | 'profile';
  /** The player's name, whether they passed the welcome panel, and the account's sync status. */
  profile: { name: string; welcomed: boolean; online: 'offline' | 'connecting' | 'synced' | 'error' };
  /** Today's missions: their ids, progress, and how many are done. */
  missions: { ids: string[]; progress: number[]; done: number };
  music: { running: boolean; layers: string };
}

type GameState = PlayState | MenuState;

declare global {
  /** The commit this build was made from (vite.config.ts), shown in Settings. */
  const __BUILD_ID__: string;
  interface Window {
    /** Set to true by the first playable scene; tests/smoke waits for it. */
    __GAME_READY__?: boolean;
    __GAME_STATE__?: GameState;
  }
}
