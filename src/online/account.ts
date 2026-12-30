// The one AccountSync the game shares, set up from src/online/firebaseConfig.ts.
import { storage } from '../storage';
import { firebaseCloud } from './cloud';
import { FIREBASE_CONFIG } from './firebaseConfig';
import { AccountSync, type SyncOptions } from './sync';

let shared: AccountSync | null = null;

/** Test browsers (CI's smoke tests) make no accounts, unless the page asks with ?online. */
function automated(): boolean {
  return typeof navigator !== 'undefined' && navigator.webdriver && !new URLSearchParams(window.location.search).has('online');
}

/** The shared sync; the first call's options are kept. */
export function accountSync(options: SyncOptions = {}): AccountSync {
  const config = automated() ? null : FIREBASE_CONFIG;
  shared ??= new AccountSync(storage(), config ? () => firebaseCloud(config) : null, options);
  return shared;
}
