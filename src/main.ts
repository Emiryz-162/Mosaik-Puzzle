import * as Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';

new Phaser.Game({
  type: Phaser.AUTO,
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#16213e',
  scene: [GameScene],
  parent: 'game-root',
  scale: {
    mode: Phaser.Scale.RESIZE,
    expandParent: true,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});
