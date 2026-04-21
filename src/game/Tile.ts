import * as Phaser from 'phaser';
import {
  TILE_SIZE, ACCESSIBLE_ALPHA,
  COLOR_SELECTED_BORDER, MATCH_ANIM_DURATION,
  PYRAMID_LAYERS, COLOR_ACCESSIBLE_TILE, SELECTED_BORDER_WIDTH,
  COLOR_COVERED_OVERLAY, COVERED_ALPHA,
  COLOR_MATCH_CONFIRM_BORDER,
  WHITE_BARRIER_APPEAR_DURATION,
} from '../config';
import type { ITileData } from '../types';

const FACE_SQUASH_Y = 1;
const THICKNESS_RATIO = 0.12;
const MIN_THICKNESS = 2;
const SIDE_FILL_COLOR = 0x8d8d8d;
const FRAME_COLOR = 0x111111;
const WHITE_BARRIER_ANIM_START_ALPHA = 0.35;

export class Tile implements ITileData {
  id: number;
  type: string;
  layer: number;
  gridX: number;
  gridY: number;
  isRemoved: boolean = false;
  isRevealed: boolean = false;
  isRemoving: boolean = false;
  private isAccessible: boolean = false;
  private currentSize: number = TILE_SIZE;
  private showBottomExtrusion: boolean = true;
  private showRightExtrusion: boolean = false;

  private sprite: Phaser.GameObjects.Image;
  private coveredOverlay: Phaser.GameObjects.Rectangle;
  private whitePlate: Phaser.GameObjects.Rectangle;
  private frame: Phaser.GameObjects.Rectangle;
  private sideBottom: Phaser.GameObjects.Rectangle;
  private sideRight: Phaser.GameObjects.Rectangle;
  private border: Phaser.GameObjects.Rectangle;
  private hitArea: Phaser.GameObjects.Rectangle;
  private scene: Phaser.Scene;
  private wrongShakeTween?: Phaser.Tweens.Tween;
  private matchConfirmTween?: Phaser.Tweens.Tween;
  private whitePlateTween?: Phaser.Tweens.Tween;
  private coveredOverlayTween?: Phaser.Tweens.Tween;
  private whiteBarrierVisible: boolean = false;
  private coveredOverlayVisible: boolean = false;

  constructor(scene: Phaser.Scene, data: Omit<ITileData, 'isRemoved' | 'isRevealed'>, worldX: number, worldY: number) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.layer = data.layer;
    this.gridX = data.gridX;
    this.gridY = data.gridY;

    const depthBase = (PYRAMID_LAYERS - 1 - this.layer) * 20;

    this.sideBottom = scene.add.rectangle(worldX, worldY, TILE_SIZE, MIN_THICKNESS, SIDE_FILL_COLOR);
    this.sideBottom.setDepth(depthBase + 1);

    this.sideRight = scene.add.rectangle(worldX, worldY, MIN_THICKNESS, TILE_SIZE, SIDE_FILL_COLOR);
    this.sideRight.setDepth(depthBase + 2);

    this.sprite = scene.add.image(worldX, worldY, this.type);
    this.sprite.setDepth(depthBase + 3);
    this.sprite.setDisplaySize(TILE_SIZE, TILE_SIZE * FACE_SQUASH_Y);

    this.coveredOverlay = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE * FACE_SQUASH_Y, COLOR_COVERED_OVERLAY);
    this.coveredOverlay.setDepth(depthBase + 3.5);
    this.coveredOverlay.setAlpha(0);

    this.whitePlate = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE * FACE_SQUASH_Y, COLOR_ACCESSIBLE_TILE);
    this.whitePlate.setDepth(depthBase + 4);
    this.whitePlate.setAlpha(0);

    this.frame = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE * FACE_SQUASH_Y, 0x000000, 0);
    this.frame.setDepth(depthBase + 5);
    this.frame.setStrokeStyle(2, FRAME_COLOR, 1);

    this.border = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE * FACE_SQUASH_Y, 0x000000, 0);
    this.border.setDepth(depthBase + 6);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
    this.border.setAlpha(0);

    this.hitArea = scene.add.rectangle(worldX, worldY, TILE_SIZE, TILE_SIZE * FACE_SQUASH_Y, 0x000000, 0);
    this.hitArea.setDepth(depthBase + 7);
    this.hitArea.setInteractive({ useHandCursor: true });

    this.setLayout(worldX, worldY, TILE_SIZE, 2);
    this.setAccessible(false);
  }

  get worldX(): number { return this.sprite.x; }
  get worldY(): number { return this.sprite.y; }
  get size(): number { return this.currentSize; }

  setLayout(worldX: number, worldY: number, size: number, borderWidth: number): void {
    if (this.isRemoved || !this.sprite.active) return;

    this.currentSize = size;

    const thickness = Math.max(MIN_THICKNESS, Math.round(size * THICKNESS_RATIO));
    const faceHeight = Math.max(14, Math.round(size * FACE_SQUASH_Y));
    const topX = worldX;
    const topY = worldY - thickness / 2;

    const frameWidth = Math.max(1, borderWidth);

    this.sideBottom.setPosition(topX, topY + faceHeight / 2 + thickness / 2);
    this.sideBottom.setSize(size, thickness);
    this.sideBottom.setDisplaySize(size, thickness);
    this.sideBottom.setStrokeStyle(frameWidth, FRAME_COLOR, 1);

    this.sideRight.setPosition(topX + size / 2 + thickness / 2, topY);
    this.sideRight.setSize(thickness, faceHeight);
    this.sideRight.setDisplaySize(thickness, faceHeight);
    this.sideRight.setStrokeStyle(frameWidth, FRAME_COLOR, 1);

    this.sprite.setPosition(topX, topY);
    this.sprite.setDisplaySize(size, faceHeight);

    this.coveredOverlay.setPosition(topX, topY);
    this.coveredOverlay.setSize(size, faceHeight);
    this.coveredOverlay.setDisplaySize(size, faceHeight);

    this.whitePlate.setPosition(topX, topY);
    this.whitePlate.setSize(size, faceHeight);
    this.whitePlate.setDisplaySize(size, faceHeight);

    this.frame.setPosition(topX, topY);
    this.frame.setSize(size, faceHeight);
    this.frame.setDisplaySize(size, faceHeight);
    this.frame.setStrokeStyle(frameWidth, FRAME_COLOR, 1);

    this.border.setPosition(topX, topY);
    this.border.setSize(size, faceHeight);
    this.border.setDisplaySize(size, faceHeight);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);

    this.hitArea.setPosition(topX, topY);
    this.hitArea.setSize(size, faceHeight);
    this.hitArea.setDisplaySize(size, faceHeight);
  }

  setExtrusionVisibility(showBottom: boolean, showRight: boolean): void {
    this.showBottomExtrusion = showBottom;
    this.showRightExtrusion = showRight;
    this.updateVisualState();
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

  playWrongSelectionShake(duration: number): void {
    if (this.isRemoved || this.isRemoving || !this.sprite.active) return;

    this.wrongShakeTween?.remove();

    const amplitude = Math.max(2, Math.round(this.currentSize * 0.045));
    const stepDuration = 52;
    const cycleDuration = stepDuration * 2;
    const cycles = Math.max(2, Math.round(duration / cycleDuration));
    const repeats = Math.max(0, cycles - 1);
    const targets = [
      this.sprite,
      this.coveredOverlay,
      this.whitePlate,
      this.frame,
      this.sideBottom,
      this.sideRight,
      this.border,
      this.hitArea,
    ];

    this.wrongShakeTween = this.scene.tweens.add({
      targets,
      x: `+=${amplitude}`,
      yoyo: true,
      repeat: repeats,
      duration: stepDuration,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.wrongShakeTween = undefined;
      },
    });
  }

  playMatchConfirmPop(duration: number, onComplete: () => void): void {
    if (this.isRemoved || this.isRemoving || !this.sprite.active) {
      onComplete();
      return;
    }

    this.wrongShakeTween?.remove();
    this.wrongShakeTween = undefined;
    this.matchConfirmTween?.remove();

    const targets = [
      this.sprite,
      this.coveredOverlay,
      this.whitePlate,
      this.frame,
      this.sideBottom,
      this.sideRight,
      this.border,
    ];
    const popScale = 1.08;
    const popDuration = Math.max(70, Math.round(duration * 0.52));

    this.border.setAlpha(1);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_MATCH_CONFIRM_BORDER, 1);

    this.matchConfirmTween = this.scene.tweens.add({
      targets,
      scaleX: `*=${popScale}`,
      scaleY: `*=${popScale}`,
      yoyo: true,
      repeat: 0,
      duration: popDuration,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.matchConfirmTween = undefined;
        if (!this.isRemoved && this.sprite.active) {
          this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
        }
        onComplete();
      },
    });
  }

  playRemoveAnim(onComplete: () => void, onStart?: () => void): void {
    if (this.isRemoved || this.isRemoving || !this.sprite.active) {
      onComplete();
      return;
    }

    this.isRemoving = true;
    this.wrongShakeTween?.remove();
    this.wrongShakeTween = undefined;
    this.matchConfirmTween?.remove();
    this.matchConfirmTween = undefined;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;
    this.coveredOverlayTween?.remove();
    this.coveredOverlayTween = undefined;
    this.hitArea.disableInteractive();
    this.border.setAlpha(0);
    onStart?.();

    this.scene.tweens.add({
      targets: [this.sprite, this.coveredOverlay, this.whitePlate, this.frame, this.sideBottom, this.sideRight, this.border],
      alpha: 0,
      scaleX: 0.5,
      scaleY: 0.5,
      duration: MATCH_ANIM_DURATION,
      ease: 'Power2',
      onComplete: () => {
        this.sprite.destroy();
        this.coveredOverlay.destroy();
        this.whitePlate.destroy();
        this.frame.destroy();
        this.sideBottom.destroy();
        this.sideRight.destroy();
        this.border.destroy();
        this.hitArea.destroy();
        this.isRemoving = false;
        this.isRemoved = true;
        onComplete();
      },
    });
  }

  on(event: string, fn: (pointer: Phaser.Input.Pointer) => void): void {
    this.hitArea.on(event, fn);
  }

  destroy(): void {
    this.wrongShakeTween?.remove();
    this.wrongShakeTween = undefined;
    this.matchConfirmTween?.remove();
    this.matchConfirmTween = undefined;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;
    this.coveredOverlayTween?.remove();
    this.coveredOverlayTween = undefined;
    this.sprite.destroy();
    this.coveredOverlay.destroy();
    this.whitePlate.destroy();
    this.frame.destroy();
    this.sideBottom.destroy();
    this.sideRight.destroy();
    this.border.destroy();
    this.hitArea.destroy();
  }

  private updateVisualState(): void {
    this.sideBottom.setAlpha(this.showBottomExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.sideRight.setAlpha(this.showRightExtrusion ? ACCESSIBLE_ALPHA : 0);

    if (this.isRevealed) {
      this.sprite.setAlpha(ACCESSIBLE_ALPHA);
      this.setCoveredOverlayVisible(false, true);
      this.setWhiteBarrierVisible(false, false);
      return;
    }

    if (this.isAccessible) {
      this.sprite.setAlpha(0);
      this.setCoveredOverlayVisible(false, false);
      this.setWhiteBarrierVisible(true, true);
      return;
    }

    this.sprite.setAlpha(ACCESSIBLE_ALPHA);
    this.setCoveredOverlayVisible(true, false);
    this.setWhiteBarrierVisible(false, false);
  }

  private setWhiteBarrierVisible(visible: boolean, animateIn: boolean): void {
    if (this.whiteBarrierVisible === visible) return;

    this.whiteBarrierVisible = visible;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;

    if (!visible) {
      this.whitePlate.setAlpha(0);
      return;
    }

    if (!animateIn) {
      this.whitePlate.setAlpha(1);
      return;
    }

    this.whitePlate.setAlpha(WHITE_BARRIER_ANIM_START_ALPHA);
    this.whitePlateTween = this.scene.tweens.add({
      targets: this.whitePlate,
      alpha: 1,
      duration: WHITE_BARRIER_APPEAR_DURATION,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.whitePlateTween = undefined;
      },
    });
  }

  private setCoveredOverlayVisible(visible: boolean, animateOut: boolean): void {
    if (this.coveredOverlayVisible === visible) return;

    this.coveredOverlayVisible = visible;
    this.coveredOverlayTween?.remove();
    this.coveredOverlayTween = undefined;

    if (visible) {
      this.coveredOverlay.setAlpha(COVERED_ALPHA);
      return;
    }

    if (!animateOut) {
      this.coveredOverlay.setAlpha(0);
      return;
    }

    this.coveredOverlayTween = this.scene.tweens.add({
      targets: this.coveredOverlay,
      alpha: 0,
      duration: WHITE_BARRIER_APPEAR_DURATION,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.coveredOverlayTween = undefined;
      },
    });
  }
}
