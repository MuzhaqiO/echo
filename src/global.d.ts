// Flags the smoke test and scripted playthroughs read from the page.
export {};

/** Plain snapshot of the running game, updated every tick. */
interface GameState {
  scene: string;
  mode: 'rounds' | 'daily' | 'practice';
  seed: number;
  /** Game round (level), from 1. */
  round: number;
  /** 480-tick loop inside the round, from 1. */
  loop: number;
  /** Ghosts to survive with to clear the round. */
  goal: number;
  phase: 'intro' | 'playing' | 'cleared' | 'dead' | 'choice';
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
}

declare global {
  interface Window {
    /** Set to true by the first playable scene; tests/smoke waits for it. */
    __GAME_READY__?: boolean;
    __GAME_STATE__?: GameState;
  }
}
