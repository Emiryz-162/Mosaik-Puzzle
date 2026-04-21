import * as Phaser from 'phaser';
import {
  TILE_SIZE, TILE_COLORS, ACCESSIBLE_ALPHA, COVERED_ALPHA,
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
  private baseColor: number;

  private rect: Phaser.GameObjects.Rectangle;
  private border: Phaser.GameObjects.Rectangle;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, data: Omit<ITileData, 'isRemoved' | 'isRevealed'>, worldX: number, worldY: number) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.layer = data.layer;
    this.gridX = data.gridX;
    this.gridY = data.gridY;

    const color = TILE_COLORS[this.type];
    this.baseColor = color;
    // Layer 0 (top) must render ON TOP → highest depth value
    const depth = PYRAMID_LAYERS - 1 - this.layer;

    // Selection border (hidden by default)
    this.border = scene.add.rectangle(worldX, worldY, TILE_SIZE + SELECTED_BORDER_WIDTH * 2, TILE_SIZE + SELECTED_BORDER_WIDTH * 2, COLOR_SELECTED_BORDER);
    this.border.setDepth(depth);
    this.border.setAlpha(0);

    // Main tile body
    this.rect = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE, color);
    this.rect.setDepth(depth);
    this.rect.setInteractive({ useHandCursor: true });

    this.setAccessible(false); // covered by default until Board resolves
  }

  get worldX(): number { return this.rect.x; }
  get worldY(): number { return this.rect.y; }

  // Called by Board when coverage state changes
  setAccessible(accessible: boolean): void {
    this.isAccessible = accessible;
    this.updateVisualState();
    if (!accessible) this.border.setAlpha(0);
    if (!accessible) this.rect.disableInteractive();
    else this.rect.setInteractive({ useHandCursor: true });
  }

  setSelected(selected: boolean): void {
    this.border.setAlpha(selected ? 1 : 0);
  }

  setType(type: string): void {
    const color = TILE_COLORS[type];
    if (color === undefined) return;

    this.type = type;
    this.baseColor = color;
    this.updateVisualState();
  }

  // Brief flash for memory reveal
  flashReveal(duration: number, onComplete: () => void): void {
    if (this.isRemoved || !this.rect.active) {
      onComplete();
      return;
    }

    this.isRevealed = true;
    this.updateVisualState();

    this.scene.time.delayedCall(duration, () => {
      if (this.isRemoved || !this.rect.active) {
        onComplete();
        return;
      }
      this.isRevealed = false;
      this.updateVisualState();
      onComplete();
    });
  }

  // Animate removal (scale + fade)
  playRemoveAnim(onComplete: () => void): void {
    this.rect.disableInteractive();
    this.border.setAlpha(0);
    this.scene.tweens.add({
      targets: [this.rect, this.border],
      alpha: 0,
      scaleX: 0.5,
      scaleY: 0.5,
      duration: MATCH_ANIM_DURATION,
      ease: 'Power2',
      onComplete: () => {
        this.rect.destroy();
        this.border.destroy();
        this.isRemoved = true;
        onComplete();
      },
    });
  }

  on(event: string, fn: (pointer: Phaser.Input.Pointer) => void): void {
    this.rect.on(event, fn);
  }

  destroy(): void {
    this.rect.destroy();
    this.border.destroy();
  }

  private updateVisualState(): void {
    if (this.isRevealed) {
      this.rect.setFillStyle(this.baseColor);
      this.rect.setAlpha(ACCESSIBLE_ALPHA);
      return;
    }

    if (this.isAccessible) {
      this.rect.setFillStyle(COLOR_ACCESSIBLE_TILE);
      this.rect.setAlpha(ACCESSIBLE_ALPHA);
      return;
    }

    this.rect.setFillStyle(this.baseColor);
    this.rect.setAlpha(COVERED_ALPHA);
  }
}
