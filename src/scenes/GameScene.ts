import * as Phaser from 'phaser';
import { Board } from '../game/Board';
import { SelectionManager } from '../game/SelectionManager';
import { CANVAS_WIDTH, CANVAS_HEIGHT } from '../config';

export class GameScene extends Phaser.Scene {
  private board!: Board;
  private selectionManager!: SelectionManager;
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    (window as any).gameScene = this;
    this.add.rectangle(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_WIDTH, CANVAS_HEIGHT, 0x16213e);

    this.board = new Board(this, (tile) => this.selectionManager.onTileClick(tile));
    this.board.build();
    this.selectionManager = new SelectionManager(this, this.board);

    this.statusText = this.add.text(CANVAS_WIDTH / 2, 20, 'Eslesen tilelari bul!', {
      fontSize: '16px',
      color: '#aabbcc',
      fontFamily: 'monospace',
    }).setOrigin(0.5, 0).setDepth(100);

    this.events.on('match:complete', () => {
      this.statusText.setText('Eslesme! Devam et...');
    });

    this.events.on('mismatch:reset', () => {
      this.statusText.setText('Eslesme yok. Tekrar dene.');
    });

    this.events.on('board:rebalanced', () => {
      this.statusText.setText('Hamle yoktu, karolar yeniden dengelendi.');
    });

    this.events.on('board:cleared', () => {
      this.statusText.setText('Tebrikler! Tum tilelar eslesti!');
      this.time.delayedCall(2000, () => this.scene.restart());
    });
  }
}
