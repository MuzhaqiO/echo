// Picks up a new release in a tab left open (phones keep tabs alive for days): when the page comes
// back into view, and every few minutes, it asks the server which build is current. A newer one
// reloads the page, but never mid-round: it waits until no round is being played.
const CHECK_EVERY_MS = 5 * 60 * 1000;
const RETRY_MS = 15 * 1000;

/** The build's entry script name (index-<hash>.js) in an HTML page, or null. */
export function entryScript(html: string): string | null {
  return /assets\/(index-[\w-]+\.js)/.exec(html)?.[1] ?? null;
}

export function watchForUpdates(playing: () => boolean): void {
  const current = entryScript(document.documentElement.outerHTML);
  if (current === null) return;
  let newer = false;
  let checking = false;
  const reloadWhenFree = (): void => {
    if (playing()) setTimeout(reloadWhenFree, RETRY_MS);
    else window.location.reload();
  };
  const check = async (): Promise<void> => {
    if (newer || checking) return;
    checking = true;
    try {
      const response = await fetch('./', { cache: 'no-store' });
      const latest = response.ok ? entryScript(await response.text()) : null;
      if (latest !== null && latest !== current) {
        newer = true;
        reloadWhenFree();
      }
    } catch {
      // Offline: try again later.
    } finally {
      checking = false;
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
  setInterval(() => void check(), CHECK_EVERY_MS);
}
