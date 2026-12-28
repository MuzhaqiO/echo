// Flags the smoke test and scripted playthroughs read from the page.
export {};

/** Plain snapshot of the running game, updated every tick. */
interface GameState {
  scene: string;
  mode: 'daily' | 'practice' | 'replay';
  seed: number;
  round: number;
  /** Next tick to simulate in this round. */
  tick: number;
  ghosts: number;
  sparkCollected: boolean;
  alive: boolean;
  /** Rounds survived. */
  score: number;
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
