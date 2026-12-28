// Flags the smoke test and scripted playthroughs read from the page.
export {};

declare global {
  interface Window {
    /** Set to true by the first playable scene; tests/smoke waits for it. */
    __GAME_READY__?: boolean;
    /** Optional snapshot of game state for scripted playthroughs (references/playthrough.md). */
    __GAME_STATE__?: unknown;
  }
}
