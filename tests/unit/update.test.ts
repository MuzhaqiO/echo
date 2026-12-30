import { describe, expect, it } from 'vitest';
import { entryScript } from '../../src/update';

describe('entryScript', () => {
  it('finds the build entry in a page', () => {
    expect(entryScript('<script type="module" crossorigin src="./assets/index-wq5e1pRT.js"></script>')).toBe('index-wq5e1pRT.js');
    expect(entryScript('<script type="module" src="/src/main.ts"></script>')).toBeNull();
  });
});
