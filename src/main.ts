// Entry point: builds the Phaser game config and starts the first scene.
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { PlayScene } from './scenes/PlayScene';

new Phaser.Game({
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
