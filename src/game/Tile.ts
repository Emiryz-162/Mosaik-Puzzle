import * as Phaser from 'phaser';
import {
  TILE_SIZE, ACCESSIBLE_ALPHA,
  COLOR_SELECTED_BORDER, SELECTED_BORDER_WIDTH, MATCH_ANIM_DURATION,
  PYRAMID_LAYERS, COLOR_ACCESSIBLE_TILE,
} from '../config';
import type { ITileData } from '../types';

export class Tile implements ITileData {
  id: number;
  type: string;
  layer: number;
  gridX: number;
  gridY: number;
  isRemoved: boolean = false;
  isRevealed: boolean = false;
  private isAccessible: boolean = false;
  private currentSize: number = TILE_SIZE;

  private sprite: Phaser.GameObjects.Image;
  private whitePlate: Phaser.GameObjects.Rectangle;
  private border: Phaser.GameObjects.Rectangle;
  private hitArea: Phaser.GameObjects.Rectangle;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, data: Omit<ITileData, 'isRemoved' | 'isRevealed'>, worldX: number, worldY: number) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.layer = data.layer;
    this.gridX = data.gridX;
    this.gridY = data.gridY;

    const depthBase = (PYRAMID_LAYERS - 1 - this.layer) * 10;

    this.sprite = scene.add.image(worldX, worldY, this.type);
    this.sprite.setDepth(depthBase + 1);
    this.sprite.setDisplaySize(TILE_SIZE, TILE_SIZE);

    this.whitePlate = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE, COLOR_ACCESSIBLE_TILE);
    this.whitePlate.setDepth(depthBase + 2);
    this.whitePlate.setAlpha(0);

    this.border = scene.add.rectangle(
      worldX,
      worldY,
      TILE_SIZE + SELECTED_BORDER_WIDTH * 2,
      TILE_SIZE + SELECTED_BORDER_WIDTH * 2,
      COLOR_SELECTED_BORDER
    );
    this.border.setDepth(depthBase + 3);
    this.border.setAlpha(0);

    this.hitArea = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE, 0x000000, 0);
    this.hitArea.setDepth(depthBase + 4);
    this.hitArea.setInteractive({ useHandCursor: true });

    this.setAccessible(false);
  }

  get worldX(): number { return this.sprite.x; }
  get worldY(): number { return this.sprite.y; }
  get size(): number { return this.currentSize; }

  setLayout(worldX: number, worldY: number, size: number, borderWidth: number): void {
    if (this.isRemoved || !this.sprite.active) return;

    this.currentSize = size;

    this.sprite.setPosition(worldX, worldY);
    this.sprite.setDisplaySize(size, size);

    this.whitePlate.setPosition(worldX, worldY);
    this.whitePlate.setSize(size, size);
    this.whitePlate.setDisplaySize(size, size);

    const borderSize = size + borderWidth * 2;
    this.border.setPosition(worldX, worldY);
    this.border.setSize(borderSize, borderSize);
    this.border.setDisplaySize(borderSize, borderSize);

    this.hitArea.setPosition(worldX, worldY);
    this.hitArea.setSize(size, size);
    this.hitArea.setDisplaySize(size, size);
  }

  setAccessible(accessible: boolean): void {
    this.isAccessible = accessible;
    this.updateVisualState();
    if (!accessible) this.border.setAlpha(0);
    if (!accessible) this.hitArea.disableInteractive();
    else this.hitArea.setInteractive({ useHandCursor: true });
  }

  setSelected(selected: boolean): void {
    this.border.setAlpha(selected ? 1 : 0);
  }

  setType(type: string): void {
    this.type = type;
    this.sprite.setTexture(type);
    this.updateVisualState();
  }

  flashReveal(duration: number, onComplete: () => void): void {
    if (this.isRemoved || !this.sprite.active) {
      onComplete();
      return;
    }

    this.isRevealed = true;
    this.updateVisualState();

    this.scene.time.delayedCall(duration, () => {
      if (this.isRemoved || !this.sprite.active) {
        onComplete();
        return;
      }
      this.isRevealed = false;
      this.updateVisualState();
      onComplete();
    });
  }

  playRemoveAnim(onComplete: () => void): void {
    this.hitArea.disableInteractive();
    this.border.setAlpha(0);
    this.scene.tweens.add({
      targets: [this.sprite, this.whitePlate, this.border],
      alpha: 0,
      scaleX: 0.5,
      scaleY: 0.5,
      duration: MATCH_ANIM_DURATION,
      ease: 'Power2',
      onComplete: () => {
        this.sprite.destroy();
        this.whitePlate.destroy();
        this.border.destroy();
        this.hitArea.destroy();
        this.isRemoved = true;
        onComplete();
      },
    });
  }

  on(event: string, fn: (pointer: Phaser.Input.Pointer) => void): void {
    this.hitArea.on(event, fn);
  }

  destroy(): void {
    this.sprite.destroy();
    this.whitePlate.destroy();
    this.border.destroy();
    this.hitArea.destroy();
  }

  private updateVisualState(): void {
    if (this.isRevealed) {
      this.sprite.setAlpha(ACCESSIBLE_ALPHA);
      this.whitePlate.setAlpha(0);
      return;
    }

    if (this.isAccessible) {
      this.sprite.setAlpha(0);
      this.whitePlate.setAlpha(1);
      return;
    }

    this.sprite.setAlpha(ACCESSIBLE_ALPHA);
    this.whitePlate.setAlpha(0);
  }
}
