import { describe, expect, it } from 'vitest';
import { HINT_IDS, markSeen, nextHint } from '../../src/logic/tutorial';

describe('tutorial hints', () => {
  it('gives each event its hint once', () => {
    expect(nextHint([], 'first-round-start')?.id).toBe('move');
    expect(nextHint([], 'first-echo')?.id).toBe('echo');
    expect(nextHint([], 'hunter-moves')?.id).toBe('hunter');
    expect(nextHint(['move'], 'first-round-start')).toBeNull();
    expect(nextHint(['move'], 'first-echo')?.id).toBe('echo');
  });

  it('waits for the player on the move hint only', () => {
    expect(nextHint([], 'first-round-start')?.ms).toBe(0);
    expect(nextHint([], 'first-echo')?.ms).toBeGreaterThan(0);
  });

  it('adds a seen hint without duplicates', () => {
    expect(markSeen([], 'echo')).toEqual(['echo']);
    expect(markSeen(['echo'], 'echo')).toEqual(['echo']);
    expect(HINT_IDS).toEqual(['move', 'echo', 'hunter', 'power']);
  });
});
