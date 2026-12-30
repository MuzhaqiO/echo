// Entry point: builds the Phaser game config and starts the first scene.
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { PlayScene } from './scenes/PlayScene';
import { accountSync } from './online/account';
import { ACCOUNT_EVENT } from './online/events';
import { watchForUpdates } from './update';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Theme 1's field, so the page doesn't flash dark before the first backdrop.
  backgroundColor: '#6fbf4a',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  input: { activePointers: 2 },
  // A long press or right-button drag must not open the browser menu.
  disableContextMenu: true,
  // Sound effects use their own WebAudio context (src/objects/Sfx.ts).
  audio: { noAudio: true },
  scene: [BootScene, MenuScene, PlayScene],
});

// The account: the save syncs with the player's Firebase copy (src/online). Without a project
// configured, or before the welcome panel, it does nothing and the game saves on this device only.
const sync = accountSync({
  // The account's copy won: the menu shows its coins and looks.
  onCloudWin: () => {
    if (game.scene.isActive('Menu')) game.scene.getScene('Menu')?.scene.restart();
  },
  onStatus: (status) => game.events.emit(ACCOUNT_EVENT, status),
});
void sync.start();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void sync.flush();
});
window.addEventListener('pagehide', () => void sync.flush());

// A tab left open picks up a new release, between rounds.
if (import.meta.env.PROD) watchForUpdates(() => game.scene.isActive('Play'));

// Offline play and "Add to Home Screen" (public/sw.js); not on the dev server, which it would cache.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
