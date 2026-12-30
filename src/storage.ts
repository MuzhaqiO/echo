// Keeps the save in localStorage under one key. Never throws: without storage the game plays unsaved.
import { parseSave, type Save } from './logic/save';

export const SAVE_KEY = 'echo.v1';

/** The part of the Web Storage API used here; tests pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStore(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Some browsers throw on access when storage is disabled.
    return null;
  }
}

export class SaveStore {
  #save: Save;
  readonly #listeners: ((save: Save) => void)[] = [];

  constructor(
    private readonly store: KeyValueStore | null = defaultStore(),
    /** The clock that stamps `savedAt`; tests pass their own. */
    private readonly now: () => number = Date.now,
  ) {
    let text: string | null = null;
    try {
      text = store?.getItem(SAVE_KEY) ?? null;
    } catch {
      text = null;
    }
    this.#save = parseSave(text);
  }

  get save(): Save {
    return this.#save;
  }

  /** Replaces the save, stamped with the time, and writes it. Returns false when writing failed (quota, disabled storage). */
  write(save: Save): boolean {
    // Never back in time, so the newest change always wins a sync.
    const ok = this.#put({ ...save, savedAt: Math.max(Math.trunc(this.now()), this.#save.savedAt + 1) });
    for (const listener of this.#listeners) listener(this.#save);
    return ok;
  }

  /** Puts in a save as it is (the account's copy, which won a sync): its stamp kept, no listeners told. */
  replace(save: Save): boolean {
    return this.#put(save);
  }

  /** Calls `listener` after every write (not after replace). */
  onWrite(listener: (save: Save) => void): void {
    this.#listeners.push(listener);
  }

  #put(save: Save): boolean {
    this.#save = save;
    try {
      this.store?.setItem(SAVE_KEY, JSON.stringify(save));
      return this.store !== null;
    } catch {
      return false;
    }
  }

  /** Applies a change to the save and writes it. */
  update(change: (save: Save) => Save): Save {
    this.write(change(this.#save));
    return this.#save;
  }
}

let shared: SaveStore | null = null;

/** The one store the scenes share. */
export function storage(): SaveStore {
  shared ??= new SaveStore();
  return shared;
}
