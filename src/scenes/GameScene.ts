import * as Phaser from 'phaser';
import { Board } from '../game/Board';
import { SelectionManager } from '../game/SelectionManager';
import { TILE_TYPES } from '../config';

export class GameScene extends Phaser.Scene {
  private board!: Board;
  private selectionManager!: SelectionManager;
  private background!: Phaser.GameObjects.Rectangle;

  constructor() {
    super({ key: 'GameScene' });
  }

  preload(): void {
    for (const type of TILE_TYPES) {
      if (!this.textures.exists(type)) {
        this.load.image(type, `/assets/tiles/mosaik/${type}.png`);
      }
    }
  }

  create(): void {
    (window as any).gameScene = this;
    this.cameras.main.roundPixels = true;

    const { width, height } = this.scale.gameSize;
    this.background = this.add.rectangle(width / 2, height / 2, width, height, 0x16213e).setDepth(-100);

    this.board = new Board(this, (tile) => this.selectionManager.onTileClick(tile));
    this.selectionManager = new SelectionManager(this, this.board);
    this.board.build(width, height);

    this.layout(width, height);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    });

    this.events.on('board:cleared', () => {
      this.time.delayedCall(2000, () => this.scene.restart());
    });
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    const width = gameSize.width;
    const height = gameSize.height;
    this.layout(width, height);
    this.board.resize(width, height);
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.background.setPosition(width / 2, height / 2);
    this.background.setSize(width, height);
    this.background.setDisplaySize(width, height);

  }
}
