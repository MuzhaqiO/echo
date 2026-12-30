// The one AccountSync the game shares, set up from src/online/firebaseConfig.ts.
import { storage } from '../storage';
import { firebaseCloud } from './cloud';
import { FIREBASE_CONFIG } from './firebaseConfig';
import { AccountSync, type SyncOptions } from './sync';

let shared: AccountSync | null = null;

/** The shared sync; the first call's options are kept. */
export function accountSync(options: SyncOptions = {}): AccountSync {
  const config = FIREBASE_CONFIG;
  shared ??= new AccountSync(storage(), config ? () => firebaseCloud(config) : null, options);
  return shared;
}
