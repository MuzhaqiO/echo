// Keeps the save on this device and the account's copy in step. The device's copy is always the
// one played: the cloud is read once at start (the newer copy wins, src/logic/account.ts pickSave)
// and then written a few seconds after each change, and when the page is hidden.
import { isWelcomed, pickSave } from '../logic/account';
import { parseSave } from '../logic/save';
import type { SaveStore } from '../storage';
import type { Cloud } from './cloud';

/** offline: no account (no Firebase project, or not welcomed yet); error: the last try failed. */
export type SyncStatus = 'offline' | 'connecting' | 'synced' | 'error';

export const SYNC_DEBOUNCE_MS = 4000;

export interface SyncOptions {
  readonly debounceMs?: number;
  /** Called when the account's copy replaced the device's (the menu redraws). */
  readonly onCloudWin?: () => void;
  /** Called whenever the status changes. */
  readonly onStatus?: (status: SyncStatus) => void;
}

export class AccountSync {
  #status: SyncStatus = 'offline';
  #uid: string | null = null;
  #cloud: Cloud | null = null;
  #starting: Promise<void> | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #dirty = false;
  #pushing: Promise<void> | null = null;
  readonly #debounceMs: number;

  constructor(
    private readonly store: SaveStore,
    /** Makes the Cloud (Firebase, loaded lazily); null when there is no project. */
    private readonly makeCloud: (() => Promise<Cloud>) | null,
    private readonly options: SyncOptions = {},
  ) {
    this.#debounceMs = options.debounceMs ?? SYNC_DEBOUNCE_MS;
    store.onWrite(() => this.#changed());
  }

  get status(): SyncStatus {
    return this.#status;
  }

  /** There is a Firebase project to sync with. */
  get available(): boolean {
    return this.makeCloud !== null;
  }

  /** Signs in and syncs once; does nothing before the welcome panel or without a project. */
  start(): Promise<void> {
    if (!this.makeCloud || !isWelcomed(this.store.save)) return Promise.resolve();
    if (this.#uid !== null) return this.flush();
    this.#starting ??= this.#start(this.makeCloud).finally(() => {
      this.#starting = null;
    });
    return this.#starting;
  }

  /** Writes any change now (the page is being hidden). */
  async flush(): Promise<void> {
    this.#clearTimer();
    if (this.#dirty) await this.#push();
    else if (this.#pushing) await this.#pushing;
  }

  async #start(makeCloud: () => Promise<Cloud>): Promise<void> {
    this.#setStatus('connecting');
    try {
      this.#cloud ??= await makeCloud();
      const uid = await this.#cloud.signIn();
      const doc = await this.#cloud.load(uid);
      const cloudSave = doc ? parseSave(doc.save) : null;
      this.#uid = uid;
      if (cloudSave && pickSave(this.store.save, cloudSave) === 'cloud') {
        this.store.replace(cloudSave);
        this.#dirty = false;
        this.#setStatus('synced');
        this.options.onCloudWin?.();
      } else {
        this.#dirty = true;
      }
      if (this.#dirty) await this.#push();
      else this.#setStatus('synced');
    } catch {
      this.#setStatus('error');
    }
  }

  #changed(): void {
    this.#dirty = true;
    if (!this.makeCloud || !isWelcomed(this.store.save)) return;
    this.#clearTimer();
    this.#timer = setTimeout(() => {
      this.#timer = null;
      // Not signed in yet (or the last try failed): try again from the start.
      if (this.#uid === null) void this.start();
      else void this.#push();
    }, this.#debounceMs);
  }

  async #push(): Promise<void> {
    const cloud = this.#cloud;
    const uid = this.#uid;
    if (!cloud || uid === null) return;
    if (this.#pushing) await this.#pushing;
    if (!this.#dirty) return;
    this.#dirty = false;
    const save = this.store.save;
    this.#pushing = cloud
      .store(uid, { name: save.profile.name, save: JSON.stringify(save), savedAt: save.savedAt })
      .then(() => this.#setStatus(this.#dirty ? 'connecting' : 'synced'))
      .catch(() => {
        this.#dirty = true;
        this.#setStatus('error');
      })
      .finally(() => {
        this.#pushing = null;
      });
    await this.#pushing;
  }

  #clearTimer(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
  }

  #setStatus(status: SyncStatus): void {
    if (status === this.#status) return;
    this.#status = status;
    this.options.onStatus?.(status);
  }
}
