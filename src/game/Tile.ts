import * as Phaser from 'phaser';
import {
  TILE_SIZE,
  TILE_FACE_WIDTH_RATIO,
  TILE_FACE_HEIGHT_RATIO,
  ACCESSIBLE_ALPHA,
  COLOR_SELECTED_BORDER,
  MATCH_ANIM_DURATION,
  PYRAMID_LAYERS,
  COLOR_ACCESSIBLE_TILE,
  SELECTED_BORDER_WIDTH,
  COLOR_COVERED_OVERLAY,
  COVERED_ALPHA,
  COLOR_MATCH_CONFIRM_BORDER,
  WHITE_BARRIER_APPEAR_DURATION,
} from '../config';
import type { ITileData } from '../types';

const ICON_MAX_WIDTH_RATIO = 0.66;
const ICON_MAX_HEIGHT_RATIO = 0.7;
const ICON_VERTICAL_OFFSET_RATIO = -0.03;
const BOTTOM_THICKNESS_RATIO = 0.11;
const RIGHT_THICKNESS_RATIO = 0.08;
const MIN_THICKNESS = 2;
const FACE_FILL_COLOR = 0xf6f1e8;
const SIDE_FILL_COLOR = 0x8b8173;
const SIDE_FILL_COLOR_ACCESSIBLE = 0xddd5c9;
const FRAME_COLOR = 0x171717;
const WHITE_BARRIER_ANIM_START_ALPHA = 0;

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
  private currentFaceWidth: number = Math.round(TILE_SIZE * TILE_FACE_WIDTH_RATIO);
  private currentFaceHeight: number = Math.round(TILE_SIZE * TILE_FACE_HEIGHT_RATIO);
  private currentTopX: number = 0;
  private currentTopY: number = 0;
  private currentBottomThickness: number = MIN_THICKNESS;
  private currentRightThickness: number = MIN_THICKNESS;
  private currentFrameWidth: number = 1;
  private showBottomExtrusion: boolean = true;
  private showRightExtrusion: boolean = true;

  private sideBottom: Phaser.GameObjects.Rectangle;
  private sideRight: Phaser.GameObjects.Rectangle;
  private sideJoinCover: Phaser.GameObjects.Rectangle;
  private sideBottomEdge: Phaser.GameObjects.Rectangle;
  private sideBottomLeftEdge: Phaser.GameObjects.Rectangle;
  private sideRightOuterEdge: Phaser.GameObjects.Rectangle;
  private sideRightTopEdge: Phaser.GameObjects.Rectangle;
  private faceBase: Phaser.GameObjects.Rectangle;
  private sprite: Phaser.GameObjects.Image;
  private coveredOverlay: Phaser.GameObjects.Rectangle;
  private whitePlate: Phaser.GameObjects.Rectangle;
  private frame: Phaser.GameObjects.Rectangle;
  private border: Phaser.GameObjects.Rectangle;
  private hitArea: Phaser.GameObjects.Rectangle;
  private scene: Phaser.Scene;
  private wrongShakeTween?: Phaser.Tweens.Tween;
  private matchConfirmTween?: Phaser.Tweens.Tween;
  private whitePlateTween?: Phaser.Tweens.Tween;
  private coveredOverlayTween?: Phaser.Tweens.Tween;
  private spriteFadeTween?: Phaser.Tweens.Tween;
  private whiteBarrierVisible: boolean = false;
  private coveredOverlayVisible: boolean = false;
  private iconVisible: boolean = true;

  constructor(scene: Phaser.Scene, data: Omit<ITileData, 'isRemoved' | 'isRevealed'>, worldX: number, worldY: number) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.layer = data.layer;
    this.gridX = data.gridX;
    this.gridY = data.gridY;

    const depthBase = (PYRAMID_LAYERS - 1 - this.layer) * 20;

    this.sideBottom = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, MIN_THICKNESS, SIDE_FILL_COLOR);
    // Keep bottom extrusion above right extrusion for consistent 3D layering on diagonal gaps.
    this.sideBottom.setDepth(depthBase + 2);

    this.sideRight = scene.add.rectangle(worldX, worldY, MIN_THICKNESS, this.currentFaceHeight, SIDE_FILL_COLOR);
    this.sideRight.setDepth(depthBase + 1);

    // Covers the inner seam between bottom and right side faces.
    this.sideJoinCover = scene.add.rectangle(worldX, worldY, 1, 1, SIDE_FILL_COLOR);
    // Place seam cover between right and bottom to avoid reintroducing right-over-bottom artifacts.
    this.sideJoinCover.setDepth(depthBase + 1.75);

    this.sideBottomEdge = scene.add.rectangle(worldX, worldY, 1, 1, FRAME_COLOR);
    this.sideBottomEdge.setDepth(depthBase + 2.6);

    this.sideBottomLeftEdge = scene.add.rectangle(worldX, worldY, 1, 1, FRAME_COLOR);
    this.sideBottomLeftEdge.setDepth(depthBase + 2.6);

    this.sideRightOuterEdge = scene.add.rectangle(worldX, worldY, 1, 1, FRAME_COLOR);
    this.sideRightOuterEdge.setDepth(depthBase + 2.6);

    this.sideRightTopEdge = scene.add.rectangle(worldX, worldY, 1, 1, FRAME_COLOR);
    this.sideRightTopEdge.setDepth(depthBase + 2.6);

    this.faceBase = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, FACE_FILL_COLOR);
    this.faceBase.setDepth(depthBase + 3);

    this.sprite = scene.add.image(worldX, worldY, this.type);
    this.sprite.setDepth(depthBase + 4);

    this.coveredOverlay = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, COLOR_COVERED_OVERLAY);
    this.coveredOverlay.setDepth(depthBase + 4.5);
    this.coveredOverlay.setAlpha(0);

    this.whitePlate = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, COLOR_ACCESSIBLE_TILE);
    this.whitePlate.setDepth(depthBase + 5);
    this.whitePlate.setAlpha(0);

    this.frame = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, 0x000000, 0);
    this.frame.setDepth(depthBase + 6);
    this.frame.setStrokeStyle(2, FRAME_COLOR, 1);

    this.border = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, 0x000000, 0);
    this.border.setDepth(depthBase + 7);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
    this.border.setAlpha(0);

    this.hitArea = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, 0x000000, 0);
    this.hitArea.setDepth(depthBase + 8);
    this.hitArea.setInteractive({ useHandCursor: true });

    this.setLayout(worldX, worldY, TILE_SIZE, 2);
    this.setAccessible(false);
  }

  get worldX(): number { return this.currentTopX; }
  get worldY(): number { return this.currentTopY; }
  get size(): number { return this.currentSize; }
  get width(): number { return this.currentFaceWidth; }
  get height(): number { return this.currentFaceHeight; }

  setLayout(worldX: number, worldY: number, size: number, borderWidth: number): void {
    if (this.isRemoved || !this.faceBase.active) return;

    this.currentSize = size;
    this.currentFaceWidth = Math.max(22, Math.round(size * TILE_FACE_WIDTH_RATIO));
    this.currentFaceHeight = Math.max(26, Math.round(size * TILE_FACE_HEIGHT_RATIO));
    this.currentBottomThickness = Math.max(MIN_THICKNESS, Math.round(this.currentFaceHeight * BOTTOM_THICKNESS_RATIO));
    this.currentRightThickness = Math.max(MIN_THICKNESS, Math.round(this.currentFaceWidth * RIGHT_THICKNESS_RATIO));
    // Snap to whole pixels to avoid sub-pixel seams on odd thickness values.
    this.currentTopX = Math.round(worldX - this.currentRightThickness / 2);
    this.currentTopY = Math.round(worldY - this.currentBottomThickness / 2);

    const frameWidth = Math.max(1, borderWidth);
    this.currentFrameWidth = frameWidth;
    // Bottom face should also extend under the right extrusion.
    const bottomWidth = this.currentFaceWidth + this.currentRightThickness;
    const rightHeight = this.currentFaceHeight + this.currentBottomThickness;

    this.sideBottom.setPosition(
      this.currentTopX + this.currentRightThickness / 2,
      this.currentTopY + this.currentFaceHeight / 2 + this.currentBottomThickness / 2,
    );
    this.sideBottom.setSize(bottomWidth, this.currentBottomThickness);
    this.sideBottom.setDisplaySize(bottomWidth, this.currentBottomThickness);

    this.sideRight.setPosition(
      this.currentTopX + this.currentFaceWidth / 2 + this.currentRightThickness / 2,
      this.currentTopY + this.currentBottomThickness / 2,
    );
    this.sideRight.setSize(this.currentRightThickness, rightHeight);
    this.sideRight.setDisplaySize(this.currentRightThickness, rightHeight);

    // Keep the seam cover at least 2px so corner joins stay closed at all scales.
    const seamWidth = Math.max(2, frameWidth + 1);
    const seamHeight = this.currentBottomThickness;
    this.sideJoinCover.setPosition(
      this.currentTopX + this.currentFaceWidth / 2,
      this.currentTopY + this.currentFaceHeight / 2 + this.currentBottomThickness / 2,
    );
    this.sideJoinCover.setSize(seamWidth, seamHeight);
    this.sideJoinCover.setDisplaySize(seamWidth, seamHeight);
    this.layoutSideEdges();

    this.faceBase.setPosition(this.currentTopX, this.currentTopY);
    this.faceBase.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.faceBase.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.sprite.setPosition(
      this.currentTopX,
      this.currentTopY + this.currentFaceHeight * ICON_VERTICAL_OFFSET_RATIO,
    );
    this.fitIconToFace();

    this.coveredOverlay.setPosition(this.currentTopX, this.currentTopY);
    this.coveredOverlay.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.coveredOverlay.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.whitePlate.setPosition(this.currentTopX, this.currentTopY);
    this.whitePlate.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.whitePlate.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.frame.setPosition(this.currentTopX, this.currentTopY);
    this.frame.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.frame.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);
    this.frame.setStrokeStyle(frameWidth, FRAME_COLOR, 1);

    this.border.setPosition(this.currentTopX, this.currentTopY);
    this.border.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.border.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);

    this.hitArea.setPosition(this.currentTopX, this.currentTopY);
    this.hitArea.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.hitArea.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);
  }

  setExtrusionVisibility(showBottom: boolean, showRight: boolean): void {
    this.showBottomExtrusion = showBottom;
    this.showRightExtrusion = showRight;
    this.layoutSideEdges();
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
    this.fitIconToFace();
    this.updateVisualState();
  }

  flashReveal(duration: number, onComplete: () => void): void {
    if (this.isRemoved || !this.faceBase.active) {
      onComplete();
      return;
    }

    this.isRevealed = true;
    this.updateVisualState();

    this.scene.time.delayedCall(duration, () => {
      if (this.isRemoved || !this.faceBase.active) {
        onComplete();
        return;
      }
      this.isRevealed = false;
      this.updateVisualState();
      onComplete();
    });
  }

  playWrongSelectionShake(duration: number): void {
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) return;

    this.wrongShakeTween?.remove();

    const amplitude = Math.max(2, Math.round(Math.min(this.currentFaceWidth, this.currentFaceHeight) * 0.05));
    const stepDuration = 52;
    const cycleDuration = stepDuration * 2;
    const cycles = Math.max(2, Math.round(duration / cycleDuration));
    const repeats = Math.max(0, cycles - 1);
    const targets = [
      this.sideBottom,
      this.sideRight,
      this.sideJoinCover,
      this.sideBottomEdge,
      this.sideBottomLeftEdge,
      this.sideRightOuterEdge,
      this.sideRightTopEdge,
      this.faceBase,
      this.sprite,
      this.coveredOverlay,
      this.whitePlate,
      this.frame,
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
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) {
      onComplete();
      return;
    }

    this.wrongShakeTween?.remove();
    this.wrongShakeTween = undefined;
    this.matchConfirmTween?.remove();

    const targets = [
      this.sideBottom,
      this.sideRight,
      this.sideJoinCover,
      this.sideBottomEdge,
      this.sideBottomLeftEdge,
      this.sideRightOuterEdge,
      this.sideRightTopEdge,
      this.faceBase,
      this.sprite,
      this.coveredOverlay,
      this.whitePlate,
      this.frame,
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
        if (!this.isRemoved && this.faceBase.active) {
          this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
        }
        onComplete();
      },
    });
  }

  playRemoveAnim(onComplete: () => void, onStart?: () => void): void {
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) {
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
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;
    this.hitArea.disableInteractive();
    this.border.setAlpha(0);
    onStart?.();

    this.scene.tweens.add({
      targets: [
        this.sideBottom,
        this.sideRight,
        this.sideJoinCover,
        this.sideBottomEdge,
        this.sideBottomLeftEdge,
        this.sideRightOuterEdge,
        this.sideRightTopEdge,
        this.faceBase,
        this.sprite,
        this.coveredOverlay,
        this.whitePlate,
        this.frame,
        this.border,
      ],
      alpha: 0,
      scaleX: 0.5,
      scaleY: 0.5,
      duration: MATCH_ANIM_DURATION,
      ease: 'Power2',
      onComplete: () => {
        this.sideBottom.destroy();
        this.sideRight.destroy();
        this.sideJoinCover.destroy();
        this.sideBottomEdge.destroy();
        this.sideBottomLeftEdge.destroy();
        this.sideRightOuterEdge.destroy();
        this.sideRightTopEdge.destroy();
        this.faceBase.destroy();
        this.sprite.destroy();
        this.coveredOverlay.destroy();
        this.whitePlate.destroy();
        this.frame.destroy();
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
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;
    this.sideBottom.destroy();
    this.sideRight.destroy();
    this.sideJoinCover.destroy();
    this.sideBottomEdge.destroy();
    this.sideBottomLeftEdge.destroy();
    this.sideRightOuterEdge.destroy();
    this.sideRightTopEdge.destroy();
    this.faceBase.destroy();
    this.sprite.destroy();
    this.coveredOverlay.destroy();
    this.whitePlate.destroy();
    this.frame.destroy();
    this.border.destroy();
    this.hitArea.destroy();
  }

  private fitIconToFace(): void {
    const frame = this.sprite.frame;
    const sourceWidth = frame.realWidth || frame.width || this.currentFaceWidth;
    const sourceHeight = frame.realHeight || frame.height || this.currentFaceHeight;
    const maxIconWidth = this.currentFaceWidth * ICON_MAX_WIDTH_RATIO;
    const maxIconHeight = this.currentFaceHeight * ICON_MAX_HEIGHT_RATIO;
    const scale = Math.min(maxIconWidth / sourceWidth, maxIconHeight / sourceHeight);
    const displayWidth = Math.max(8, Math.round(sourceWidth * scale));
    const displayHeight = Math.max(8, Math.round(sourceHeight * scale));

    this.sprite.setDisplaySize(displayWidth, displayHeight);
  }

  private updateVisualState(): void {
    const sideColor = this.isAccessible ? SIDE_FILL_COLOR_ACCESSIBLE : SIDE_FILL_COLOR;
    this.sideBottom.setFillStyle(sideColor, 1);
    this.sideRight.setFillStyle(sideColor, 1);
    this.sideJoinCover.setFillStyle(sideColor, 1);

    this.sideBottom.setAlpha(this.showBottomExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.sideRight.setAlpha(this.showRightExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.sideJoinCover.setAlpha((this.showBottomExtrusion && this.showRightExtrusion) ? ACCESSIBLE_ALPHA : 0);
    this.sideBottomEdge.setAlpha(this.showBottomExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.sideBottomLeftEdge.setAlpha(this.showBottomExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.sideRightOuterEdge.setAlpha(this.showRightExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.sideRightTopEdge.setAlpha(this.showRightExtrusion ? ACCESSIBLE_ALPHA : 0);
    this.faceBase.setAlpha(ACCESSIBLE_ALPHA);

    if (this.isRevealed) {
      this.setIconVisible(true, false);
      this.setCoveredOverlayVisible(false, true);
      this.setWhiteBarrierVisible(false, false);
      return;
    }

    if (this.isAccessible) {
      this.setIconVisible(false, true);
      this.setCoveredOverlayVisible(false, true);
      this.setWhiteBarrierVisible(true, true);
      return;
    }

    this.setIconVisible(true, false);
    this.setCoveredOverlayVisible(true, false);
    this.setWhiteBarrierVisible(false, false);
  }

  private setIconVisible(visible: boolean, animateOut: boolean): void {
    if (this.iconVisible === visible) return;

    this.iconVisible = visible;
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;

    if (visible) {
      this.sprite.setAlpha(ACCESSIBLE_ALPHA);
      return;
    }

    if (!animateOut) {
      this.sprite.setAlpha(0);
      return;
    }

    this.spriteFadeTween = this.scene.tweens.add({
      targets: this.sprite,
      alpha: 0,
      duration: WHITE_BARRIER_APPEAR_DURATION,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.spriteFadeTween = undefined;
      },
    });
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

  private layoutSideEdges(): void {
    const frameWidth = Math.max(1, this.currentFrameWidth);
    const faceLeft = this.currentTopX - this.currentFaceWidth / 2;
    const faceRight = this.currentTopX + this.currentFaceWidth / 2;
    const faceTop = this.currentTopY - this.currentFaceHeight / 2;
    const faceBottom = this.currentTopY + this.currentFaceHeight / 2;
    const outerRight = faceRight + this.currentRightThickness;
    const outerBottom = faceBottom + this.currentBottomThickness;
    const bottomRight = this.showRightExtrusion ? outerRight : faceRight;

    const bottomEdgeWidth = Math.max(frameWidth, bottomRight - faceLeft);
    const bottomDropHeight = Math.max(frameWidth, outerBottom - faceBottom);
    const rightEdgeHeight = Math.max(frameWidth, outerBottom - faceTop);
    const rightTopWidth = Math.max(frameWidth, outerRight - faceRight);

    this.sideBottomEdge.setPosition((faceLeft + bottomRight) / 2, outerBottom);
    this.sideBottomEdge.setSize(bottomEdgeWidth, frameWidth);
    this.sideBottomEdge.setDisplaySize(bottomEdgeWidth, frameWidth);

    this.sideBottomLeftEdge.setPosition(faceLeft, (faceBottom + outerBottom) / 2);
    this.sideBottomLeftEdge.setSize(frameWidth, bottomDropHeight);
    this.sideBottomLeftEdge.setDisplaySize(frameWidth, bottomDropHeight);

    this.sideRightOuterEdge.setPosition(outerRight, (faceTop + outerBottom) / 2);
    this.sideRightOuterEdge.setSize(frameWidth, rightEdgeHeight);
    this.sideRightOuterEdge.setDisplaySize(frameWidth, rightEdgeHeight);

    this.sideRightTopEdge.setPosition((faceRight + outerRight) / 2, faceTop);
    this.sideRightTopEdge.setSize(rightTopWidth, frameWidth);
    this.sideRightTopEdge.setDisplaySize(rightTopWidth, frameWidth);
  }
}
