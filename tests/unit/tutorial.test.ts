import { describe, expect, it } from 'vitest';
import { fieldHint, HINT_IDS, markSeen, nextHint } from '../../src/logic/tutorial';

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
    expect(HINT_IDS).toEqual(['move', 'echo', 'hunter', 'power', 'pad', 'mud', 'portal', 'bar', 'ice', 'wind', 'winding', 'shop-powers']);
  });

  it("explains a field's first unseen hazard, then a winding path, once each", () => {
    expect(fieldHint([], ['mud', 'pad', 'portal'], true)?.id).toBe('pad');
    expect(fieldHint(['pad'], ['mud', 'pad', 'portal'], true)?.id).toBe('mud');
    expect(fieldHint(['pad', 'mud'], ['mud', 'pad', 'portal'], true)?.id).toBe('portal');
    expect(fieldHint(['pad', 'mud', 'portal'], ['mud', 'pad', 'portal', 'bar'], true)?.id).toBe('bar');
    expect(fieldHint(['pad', 'mud', 'portal', 'bar'], ['mud', 'pad', 'portal', 'bar'], true)?.id).toBe('winding');
    expect(fieldHint(['pad', 'mud', 'portal', 'winding'], ['pad'], true)).toBeNull();
    expect(fieldHint([], [], false)).toBeNull();
    expect(fieldHint(['pad'], ['pad'], false)).toBeNull();
  });
});
