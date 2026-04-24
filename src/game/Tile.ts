import * as Phaser from 'phaser';
import {
  TILE_SIZE,
  TILE_FACE_WIDTH_RATIO,
  TILE_FACE_HEIGHT_RATIO,
  ACCESSIBLE_ALPHA,
  COLOR_SELECTED_BORDER,
  MATCH_ANIM_DURATION,
  LAYER_SHADOW_X,
  LAYER_SHADOW_Y,
  COLOR_ACCESSIBLE_TILE,
  SELECTED_BORDER_WIDTH,
  COLOR_MATCH_CONFIRM_BORDER,
  WHITE_BARRIER_APPEAR_DURATION,
  TILE_BASE_TEXTURE_KEY,
} from '../config';
import type { ITileData } from '../types';

type TileTemplateMetrics = {
  faceWidth: number;
  faceHeight: number;
  bottomThickness: number;
  rightThickness: number;
  frameWidth: number;
};

type IconContentMetrics = {
  frameWidth: number;
  frameHeight: number;
  contentWidth: number;
  contentHeight: number;
  centerOffsetX: number;
  centerOffsetY: number;
};

const ICON_MAX_WIDTH_RATIO = 0.58;
const ICON_MAX_HEIGHT_RATIO = 0.62;
const ICON_VERTICAL_OFFSET_RATIO = -0.03;
const ICON_ALPHA_BOUNDS_THRESHOLD = 12;

const BOTTOM_THICKNESS_RATIO = 0.11;
const RIGHT_THICKNESS_RATIO = 0.08;
const MIN_THICKNESS = 2;
const COVERED_TILE_TINT = 0x8d8680;
const COVERED_ICON_TINT = 0x6f6a65;
const SELECTED_TILE_TINT = 0xefe8d5;
const SELECTED_ICON_TINT = 0xe8e2d1;
const SELECTED_SCALE_BOOST = 0.022;
const SELECTED_ANIM_DURATION = 120;

const FACE_FILL_COLOR = 0xf6f1e8;
const SIDE_FILL_COLOR = 0x8b8173;
const SIDE_FILL_COLOR_ACCESSIBLE = 0xddd5c9;
const FRAME_COLOR = 0x171717;
const WHITE_BARRIER_ANIM_START_ALPHA = 0;
const WHITE_BARRIER_ALPHA = 0.96;
const WHITE_BARRIER_PADDING_X = 6;
const WHITE_BARRIER_PADDING_Y = 5;

const MATCH_FLASH_COLOR = 0xdff2c6;
const MATCH_FLASH_ALPHA = 0.34;
const REWIND_POP_START_SCALE = 0.86;
const REWIND_POP_MIN_DURATION = 90;
const REWIND_POP_MAX_DURATION = 160;
const REMOVE_DROP_MIN = 2;
const REMOVE_DURATION_MIN = 140;
const REMOVE_DURATION_MAX = 180;
const MATCH_COLLIDE_DURATION_MIN = 95;
const MATCH_COLLIDE_DURATION_MAX = 150;
const MATCH_FALL_DURATION_MIN = 360;
const MATCH_FALL_DURATION_MAX = 520;
const MATCH_FALL_Y_MULTIPLIER = 3.6;
const MATCH_FALL_DRIFT_X_MULTIPLIER = 1.45;
const MATCH_FALL_ROTATE_MIN = 260;
const MATCH_FALL_ROTATE_MAX = 520;
const MATCH_COLLISION_FRONT_DEPTH_BASE = 100000;

const WRONG_FLASH_COLOR = 0xf2b5b5;
const WRONG_TILE_TINT = 0xe3c3c3;
const WRONG_ICON_TINT = 0xdcb4b4;
const WRONG_NUDGE_MIN = 2;
const WRONG_NUDGE_MAX = 3;
const WRONG_NUDGE_DURATION = 65;
const WRONG_FLASH_DURATION = 90;
const LAYER_SHADOW_COLOR = 0x000000;
const LAYER_SHADOW_ALPHA = 0.28;
const LAYER_SHADOW_SOFT_ALPHA = 0.08;
const IS_COARSE_POINTER = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const ENABLE_LAYER_SHADOW_BLUR = !IS_COARSE_POINTER;
const ENABLE_LAYER_SHADOW_SOFT_PASS = !IS_COARSE_POINTER;
const LAYER_SHADOW_SIZE_MULTIPLIER = IS_COARSE_POINTER ? 1.75 : 2.5;
const LAYER_SHADOW_BLUR_QUALITY = 0; // 0: low, 1: medium, 2: high
const LAYER_SHADOW_BLUR_RADIUS = 2.4; // CSS blur radius gibi dusunulebilir
const LAYER_SHADOW_BLUR_STRENGTH = 0.5;
const LAYER_SHADOW_BLUR_STEPS = 4;

export class Tile implements ITileData {
  private static iconContentMetricsCache = new Map<string, IconContentMetrics>();

  id: number;
  type: string;
  layer: number;
  gridX: number;
  gridY: number;
  private totalLayers: number = 1;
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
  private currentIconOffsetX: number = 0;
  private currentIconOffsetY: number = 0;
  private baseTileShellDisplayWidth: number = this.currentFaceWidth + this.currentRightThickness;
  private baseTileShellDisplayHeight: number = this.currentFaceHeight + this.currentBottomThickness;
  private baseIconDisplayWidth: number = Math.max(8, Math.round(this.currentFaceWidth * ICON_MAX_WIDTH_RATIO));
  private baseIconDisplayHeight: number = Math.max(8, Math.round(this.currentFaceHeight * ICON_MAX_HEIGHT_RATIO));

  private showBottomExtrusion: boolean = true;
  private showRightExtrusion: boolean = true;
  private showRightTopEdge: boolean = true;
  private showRightOuterEdge: boolean = true;

  // Empty tile template model:
  // - front (top) face
  // - bottom face
  // - thin right face
  private layerShadow: Phaser.GameObjects.Graphics;
  private layerShadowBlur?: Phaser.Filters.Blur;
  private sideMesh: Phaser.GameObjects.Graphics;
  private faceBase: Phaser.GameObjects.Rectangle;
  private tileShell: Phaser.GameObjects.Image;
  private sprite: Phaser.GameObjects.Image;
  private whitePlate: Phaser.GameObjects.Rectangle;
  private matchFlashOverlay: Phaser.GameObjects.Rectangle;
  private wrongFlashOverlay: Phaser.GameObjects.Rectangle;
  private frame: Phaser.GameObjects.Rectangle;
  private border: Phaser.GameObjects.Rectangle;
  private hitArea: Phaser.GameObjects.Rectangle;

  private scene: Phaser.Scene;
  private wrongShakeTween?: Phaser.Tweens.Tween;
  private wrongFlashTween?: Phaser.Tweens.Tween;
  private matchConfirmTween?: Phaser.Tweens.Tween;
  private layerShadowFadeTween?: Phaser.Tweens.Tween;
  private whitePlateTween?: Phaser.Tweens.Tween;
  private spriteFadeTween?: Phaser.Tweens.Tween;
  private hintPulseTween?: Phaser.Tweens.Tween;
  private selectedVisualTween?: Phaser.Tweens.Tween;

  private whiteBarrierVisible: boolean = false;
  private coveredOverlayVisible: boolean = false;
  private iconVisible: boolean = true;
  private isSelected: boolean = false;
  private selectedVisualIntensity: number = 0;
  private wrongVisualIntensity: number = 0;

  static getTemplateMetrics(size: number, borderWidth: number = 1): TileTemplateMetrics {
    const faceWidth = Math.max(22, Math.round(size * TILE_FACE_WIDTH_RATIO));
    const faceHeight = Math.max(26, Math.round(size * TILE_FACE_HEIGHT_RATIO));
    const bottomThickness = Math.max(MIN_THICKNESS, Math.round(faceHeight * BOTTOM_THICKNESS_RATIO));
    const rightThickness = Math.max(MIN_THICKNESS, Math.round(faceWidth * RIGHT_THICKNESS_RATIO));
    const frameWidth = Math.max(1, borderWidth);
    return {
      faceWidth,
      faceHeight,
      bottomThickness,
      rightThickness,
      frameWidth,
    };
  }

  constructor(scene: Phaser.Scene, data: Omit<ITileData, 'isRemoved' | 'isRevealed'>, worldX: number, worldY: number) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.layer = data.layer;
    this.gridX = data.gridX;
    this.gridY = data.gridY;

    const fallbackTexture = this.resolveInitialTexture(data.type);
    this.type = fallbackTexture;

    this.layerShadow = scene.add.graphics();
    if (ENABLE_LAYER_SHADOW_BLUR) {
      this.layerShadow.enableFilters();
      this.layerShadowBlur = this.layerShadow.filters?.internal.addBlur(
        LAYER_SHADOW_BLUR_QUALITY,
        LAYER_SHADOW_BLUR_RADIUS,
        LAYER_SHADOW_BLUR_RADIUS,
        LAYER_SHADOW_BLUR_STRENGTH,
        LAYER_SHADOW_COLOR,
        LAYER_SHADOW_BLUR_STEPS,
      );
      this.layerShadowBlur?.setPaddingOverride(null);
    }
    this.sideMesh = scene.add.graphics();
    this.faceBase = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, FACE_FILL_COLOR);
    this.tileShell = scene.add.image(worldX, worldY, TILE_BASE_TEXTURE_KEY);
    this.sprite = scene.add.image(worldX, worldY, fallbackTexture);

    this.whitePlate = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, COLOR_ACCESSIBLE_TILE);
    this.whitePlate.setAlpha(0);

    this.matchFlashOverlay = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, MATCH_FLASH_COLOR);
    this.matchFlashOverlay.setAlpha(0);

    this.wrongFlashOverlay = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, WRONG_FLASH_COLOR);
    this.wrongFlashOverlay.setAlpha(0);

    this.frame = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, 0x000000, 0);
    this.frame.setStrokeStyle(2, FRAME_COLOR, 1);
    this.frame.setAlpha(0);
    this.faceBase.setAlpha(0);
    this.sideMesh.setAlpha(0);

    this.border = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, 0x000000, 0);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
    this.border.setAlpha(0);

    this.hitArea = scene.add.rectangle(worldX, worldY, this.currentFaceWidth, this.currentFaceHeight, 0x000000, 0);
    this.hitArea.setInteractive({ useHandCursor: true });

    this.setLayout(worldX, worldY, TILE_SIZE, 2);
    this.setAccessible(false);

    if (scene.textures.exists(data.type) && data.type !== fallbackTexture) {
      this.setType(data.type);
    }
  }

  get worldX(): number { return this.currentTopX; }
  get worldY(): number { return this.currentTopY; }
  get size(): number { return this.currentSize; }
  get width(): number { return this.currentFaceWidth; }
  get height(): number { return this.currentFaceHeight; }

  setTotalLayers(totalLayers: number): void {
    this.totalLayers = Math.max(1, Math.round(totalLayers));
    this.updateRenderDepths();
    this.drawLayerShadow();
  }

  setLayout(worldX: number, worldY: number, size: number, borderWidth: number): void {
    if (!this.faceBase.active) return;

    const metrics = Tile.getTemplateMetrics(size, borderWidth);
    this.currentSize = size;
    this.currentFaceWidth = metrics.faceWidth;
    this.currentFaceHeight = metrics.faceHeight;
    this.currentBottomThickness = metrics.bottomThickness;
    this.currentRightThickness = metrics.rightThickness;
    this.currentFrameWidth = metrics.frameWidth;

    // Anchor by top face center, then offset toward upper-left so right/bottom faces stay outside the grid cell.
    this.currentTopX = Math.round(worldX - this.currentRightThickness / 2);
    this.currentTopY = Math.round(worldY - this.currentBottomThickness / 2);
    const fullTileWidth = this.currentFaceWidth + this.currentRightThickness;
    const fullTileHeight = this.currentFaceHeight + this.currentBottomThickness;
    const fullTileCenterX = this.currentTopX + this.currentRightThickness / 2;
    const fullTileCenterY = this.currentTopY + this.currentBottomThickness / 2;

    this.tileShell.setPosition(fullTileCenterX, fullTileCenterY);
    this.tileShell.setDisplaySize(fullTileWidth, fullTileHeight);
    this.baseTileShellDisplayWidth = fullTileWidth;
    this.baseTileShellDisplayHeight = fullTileHeight;

    this.faceBase.setPosition(this.currentTopX, this.currentTopY);
    this.faceBase.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.faceBase.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.fitIconToFace();
    this.applyCoveredTint(this.coveredOverlayVisible);

    this.updateWhiteBarrierGeometry();

    this.matchFlashOverlay.setPosition(this.currentTopX, this.currentTopY);
    this.matchFlashOverlay.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.matchFlashOverlay.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.wrongFlashOverlay.setPosition(this.currentTopX, this.currentTopY);
    this.wrongFlashOverlay.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.wrongFlashOverlay.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.frame.setPosition(this.currentTopX, this.currentTopY);
    this.frame.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.frame.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);
    this.frame.setStrokeStyle(this.currentFrameWidth, FRAME_COLOR, 1);

    this.border.setPosition(this.currentTopX, this.currentTopY);
    this.border.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.border.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.hitArea.setPosition(this.currentTopX, this.currentTopY);
    this.hitArea.setSize(this.currentFaceWidth, this.currentFaceHeight);
    this.hitArea.setDisplaySize(this.currentFaceWidth, this.currentFaceHeight);

    this.updateRenderDepths();
    this.updateVisualState();
  }

  restoreFromRemovedState(): void {
    if (!this.isRemoved || !this.faceBase.active) return;

    this.isRemoved = false;
    this.isRemoving = false;
    this.isRevealed = false;
    this.wrongShakeTween?.remove();
    this.wrongShakeTween = undefined;
    this.wrongFlashTween?.remove();
    this.wrongFlashTween = undefined;
    this.matchConfirmTween?.remove();
    this.matchConfirmTween = undefined;
    this.layerShadowFadeTween?.remove();
    this.layerShadowFadeTween = undefined;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;
    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.selectedVisualTween?.remove();
    this.selectedVisualTween = undefined;
    this.isSelected = false;
    this.selectedVisualIntensity = 0;
    this.wrongVisualIntensity = 0;

    const visuals = this.getRenderableObjects();
    for (const visual of visuals) {
      visual.setVisible(true);
    }
    this.hitArea.setVisible(true);
    this.hitArea.setAlpha(1);

    this.layerShadow.setAlpha(ACCESSIBLE_ALPHA);
    this.tileShell.setAlpha(ACCESSIBLE_ALPHA);
    this.sprite.setAlpha(ACCESSIBLE_ALPHA);
    this.applyCoveredTint(false);
    this.whitePlate.setAlpha(0);
    this.matchFlashOverlay.setAlpha(0);
    this.wrongFlashOverlay.setAlpha(0);
    this.border.setAlpha(0);

    // Reset UI-state flags to match the baseline alphas above.
    this.iconVisible = true;
    this.coveredOverlayVisible = false;
    this.whiteBarrierVisible = false;

    // Match-collision removal temporarily boosts depths to the front;
    // restore canonical layer-based depths when tile is brought back by undo.
    this.updateRenderDepths();
    this.updateVisualState();

    if (!this.isAccessible) {
      this.hitArea.disableInteractive();
    } else {
      this.hitArea.setInteractive({ useHandCursor: true });
    }
  }

  setExtrusionVisibility(
    showBottom: boolean,
    showRight: boolean,
    showRightTopEdge: boolean = true,
    showRightOuterEdge: boolean = true,
  ): void {
    this.showBottomExtrusion = showBottom;
    this.showRightExtrusion = showRight;
    this.showRightTopEdge = showRightTopEdge;
    this.showRightOuterEdge = showRightOuterEdge;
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
    this.border.setAlpha(0);
    this.isSelected = selected;
    this.updateVisualState();
    const targetIntensity = selected ? 1 : 0;

    if (
      !this.selectedVisualTween &&
      Math.abs(this.selectedVisualIntensity - targetIntensity) < 0.001
    ) {
      return;
    }

    this.selectedVisualTween?.remove();
    this.selectedVisualTween = undefined;

    const tweenState = { value: this.selectedVisualIntensity };
    this.selectedVisualTween = this.scene.tweens.add({
      targets: tweenState,
      value: targetIntensity,
      duration: SELECTED_ANIM_DURATION,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        this.selectedVisualIntensity = tweenState.value;
        this.applyCoveredTint(this.coveredOverlayVisible);
      },
      onComplete: () => {
        this.selectedVisualTween = undefined;
        this.selectedVisualIntensity = targetIntensity;
        this.applyCoveredTint(this.coveredOverlayVisible);
      },
    });
  }

  setType(type: string): void {
    if (!this.scene.textures.exists(type)) return;
    this.type = type;
    this.sprite.setTexture(type);
    this.fitIconToFace();
    this.updateVisualState();
    this.applyCoveredTint(this.coveredOverlayVisible);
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

  playHintPulse(duration: number): void {
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) return;

    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_MATCH_CONFIRM_BORDER, 1);
    this.border.setAlpha(0);

    const pulseDuration = Math.max(90, Math.round(duration * 0.24));
    this.hintPulseTween = this.scene.tweens.add({
      targets: this.border,
      alpha: 1,
      yoyo: true,
      repeat: 1,
      duration: pulseDuration,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.hintPulseTween = undefined;
        this.border.setAlpha(0);
        if (!this.isRemoved && this.faceBase.active) {
          this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
        }
      },
    });
  }

  playRewindPop(duration: number): void {
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) return;

    const popTargets = [
      this.tileShell,
      this.sprite,
      this.whitePlate,
      this.matchFlashOverlay,
      this.wrongFlashOverlay,
    ];
    const baseScales = popTargets.map(target => ({
      target,
      scaleX: target.scaleX,
      scaleY: target.scaleY,
    }));
    const popDuration = Phaser.Math.Clamp(
      Math.round(duration * 0.28),
      REWIND_POP_MIN_DURATION,
      REWIND_POP_MAX_DURATION,
    );

    this.scene.tweens.killTweensOf(popTargets);
    for (const entry of baseScales) {
      entry.target.setScale(
        entry.scaleX * REWIND_POP_START_SCALE,
        entry.scaleY * REWIND_POP_START_SCALE,
      );
      this.scene.tweens.add({
        targets: entry.target,
        scaleX: entry.scaleX,
        scaleY: entry.scaleY,
        duration: popDuration,
        ease: 'Back.Out',
      });
    }
  }

  playWrongSelectionShake(duration: number): void {
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) return;

    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.border.setAlpha(0);
    this.wrongShakeTween?.remove();
    this.wrongFlashTween?.remove();
    this.wrongFlashTween = undefined;
    this.wrongVisualIntensity = 0;
    this.applyCoveredTint(this.coveredOverlayVisible);

    const nudgeAmount = Phaser.Math.Clamp(
      Math.round(Math.min(this.currentFaceWidth, this.currentFaceHeight) * 0.035),
      WRONG_NUDGE_MIN,
      WRONG_NUDGE_MAX,
    );

    const nudgeTargets = [
      this.sideMesh,
      this.layerShadow,
      this.tileShell,
      this.faceBase,
      this.sprite,
      this.whitePlate,
      this.matchFlashOverlay,
      this.wrongFlashOverlay,
      this.frame,
      this.hitArea,
    ];

    this.wrongFlashOverlay.setAlpha(0);

    this.wrongShakeTween = this.scene.tweens.add({
      targets: nudgeTargets,
      x: `+=${nudgeAmount}`,
      yoyo: true,
      repeat: 0,
      duration: Math.min(WRONG_NUDGE_DURATION, Math.max(45, Math.round(duration * 0.2))),
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.wrongShakeTween = undefined;
      },
    });

    this.wrongFlashTween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      yoyo: true,
      repeat: 0,
      duration: Math.min(WRONG_FLASH_DURATION, Math.max(60, Math.round(duration * 0.25))),
      ease: 'Sine.easeInOut',
      onUpdate: (tween) => {
        this.wrongVisualIntensity = tween.getValue() ?? 0;
        this.applyCoveredTint(this.coveredOverlayVisible);
      },
      onComplete: () => {
        this.wrongFlashTween = undefined;
        this.wrongVisualIntensity = 0;
        this.applyCoveredTint(this.coveredOverlayVisible);
        this.wrongFlashOverlay.setAlpha(0);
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
    this.wrongFlashTween?.remove();
    this.wrongFlashTween = undefined;
    this.wrongVisualIntensity = 0;
    this.applyCoveredTint(this.coveredOverlayVisible);
    this.wrongFlashOverlay.setAlpha(0);
    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.border.setAlpha(0);
    this.matchConfirmTween?.remove();

    const flashDuration = Math.max(80, Math.min(100, Math.round(duration * 0.75)));

    this.border.setAlpha(1);
    this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_MATCH_CONFIRM_BORDER, 1);
    this.matchFlashOverlay.setAlpha(0);

    this.matchConfirmTween = this.scene.tweens.add({
      targets: this.matchFlashOverlay,
      alpha: MATCH_FLASH_ALPHA,
      yoyo: true,
      repeat: 0,
      duration: Math.max(40, Math.round(flashDuration / 2)),
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.matchConfirmTween = undefined;
        this.matchFlashOverlay.setAlpha(0);
        if (!this.isRemoved && this.faceBase.active) {
          this.border.setStrokeStyle(SELECTED_BORDER_WIDTH, COLOR_SELECTED_BORDER, 1);
        }
        onComplete();
      },
    });
  }

  playMatchCollisionAndFall(
    targetX: number,
    targetY: number,
    duration: number,
    onComplete: () => void,
    onStart?: () => void,
    onImpact?: () => void,
  ): void {
    if (this.isRemoved || this.isRemoving || !this.faceBase.active) {
      onComplete();
      return;
    }

    this.isRemoving = true;
    this.wrongShakeTween?.remove();
    this.wrongShakeTween = undefined;
    this.wrongFlashTween?.remove();
    this.wrongFlashTween = undefined;
    this.wrongVisualIntensity = 0;
    this.applyCoveredTint(this.coveredOverlayVisible);
    this.wrongFlashOverlay.setAlpha(0);
    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.matchConfirmTween?.remove();
    this.matchConfirmTween = undefined;
    this.layerShadowFadeTween?.remove();
    this.layerShadowFadeTween = undefined;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;
    this.selectedVisualTween?.remove();
    this.selectedVisualTween = undefined;
    this.hitArea.disableInteractive();
    this.border.setAlpha(0);
    this.matchFlashOverlay.setAlpha(0);
    onStart?.();

    const collideDuration = Phaser.Math.Clamp(
      Math.round(duration * 1.35),
      MATCH_COLLIDE_DURATION_MIN,
      MATCH_COLLIDE_DURATION_MAX,
    );
    const fallDuration = Phaser.Math.Clamp(
      Math.round(MATCH_ANIM_DURATION * 1.35),
      MATCH_FALL_DURATION_MIN,
      MATCH_FALL_DURATION_MAX,
    );
    const driftX = Phaser.Math.Between(
      -Math.round(this.currentFaceWidth * MATCH_FALL_DRIFT_X_MULTIPLIER),
      Math.round(this.currentFaceWidth * MATCH_FALL_DRIFT_X_MULTIPLIER),
    );
    const fallY = Math.round(
      this.currentFaceHeight * MATCH_FALL_Y_MULTIPLIER
      + Phaser.Math.Between(this.currentBottomThickness * 4, this.currentBottomThickness * 8),
    );
    const spinSign = Phaser.Math.Between(0, 1) === 0 ? -1 : 1;
    const spinAngle = spinSign * Phaser.Math.Between(MATCH_FALL_ROTATE_MIN, MATCH_FALL_ROTATE_MAX);
    const deltaX = targetX - this.currentTopX;
    const deltaY = targetY - this.currentTopY;
    // Keep shadow fixed to avoid streaking, but fade it out on valid match.
    this.layerShadow.setVisible(true);
    this.layerShadowFadeTween = this.scene.tweens.add({
      targets: this.layerShadow,
      alpha: 0,
      duration: Math.max(100, Math.round(collideDuration * 0.9)),
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.layerShadowFadeTween = undefined;
        if (this.layerShadow.active) {
          this.layerShadow.setAlpha(0);
        }
      },
    });

    const transformTargets = [
      this.tileShell,
      this.sprite,
      this.whitePlate,
      this.matchFlashOverlay,
      this.wrongFlashOverlay,
      this.border,
      this.hitArea,
    ];
    const collisionFrontDepth = MATCH_COLLISION_FRONT_DEPTH_BASE + this.id * 10;
    this.layerShadow.setDepth(collisionFrontDepth);
    this.sideMesh.setDepth(collisionFrontDepth + 1);
    this.tileShell.setDepth(collisionFrontDepth + 2);
    this.faceBase.setDepth(collisionFrontDepth + 2);
    this.sprite.setDepth(collisionFrontDepth + 3);
    this.whitePlate.setDepth(collisionFrontDepth + 4);
    this.matchFlashOverlay.setDepth(collisionFrontDepth + 5);
    this.wrongFlashOverlay.setDepth(collisionFrontDepth + 6);
    this.frame.setDepth(collisionFrontDepth + 7);
    this.border.setDepth(collisionFrontDepth + 8);
    this.hitArea.setDepth(collisionFrontDepth + 9);
    const initialStates = transformTargets.map((target) => ({
      target,
      x: target.x,
      y: target.y,
      angle: target.angle,
      alpha: target.alpha,
      visible: target.visible,
    }));

    this.scene.tweens.add({
      targets: transformTargets,
      x: `+=${deltaX}`,
      y: `+=${deltaY}`,
      duration: collideDuration,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        onImpact?.();
        this.scene.tweens.add({
          targets: transformTargets,
          x: `+=${driftX}`,
          y: `+=${fallY}`,
          angle: `+=${spinAngle}`,
          alpha: 0,
          duration: fallDuration,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            for (const state of initialStates) {
              state.target.x = state.x;
              state.target.y = state.y;
              state.target.angle = state.angle;
              state.target.alpha = 0;
              state.target.visible = false;
            }
            this.layerShadow.setVisible(false);
            this.hitArea.setVisible(false);
            this.isRemoving = false;
            this.isRemoved = true;
            onComplete();
          },
        });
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
    this.wrongFlashTween?.remove();
    this.wrongFlashTween = undefined;
    this.wrongVisualIntensity = 0;
    this.applyCoveredTint(this.coveredOverlayVisible);
    this.wrongFlashOverlay.setAlpha(0);
    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.matchConfirmTween?.remove();
    this.matchConfirmTween = undefined;
    this.layerShadowFadeTween?.remove();
    this.layerShadowFadeTween = undefined;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;
    this.selectedVisualTween?.remove();
    this.selectedVisualTween = undefined;
    this.hitArea.disableInteractive();
    this.border.setAlpha(0);
    onStart?.();

    const removeDrop = Math.max(REMOVE_DROP_MIN, Math.round(this.currentBottomThickness * 0.45));
    const removeDuration = Math.max(REMOVE_DURATION_MIN, Math.min(REMOVE_DURATION_MAX, MATCH_ANIM_DURATION));
    const removableVisuals = this.getRenderableObjects();

    this.scene.tweens.add({
      targets: [
        ...removableVisuals,
      ],
      alpha: 0,
      y: `+=${removeDrop}`,
      duration: removeDuration,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        for (const visual of removableVisuals) {
          visual.setY(visual.y - removeDrop);
          visual.setAlpha(0);
          visual.setVisible(false);
        }
        this.hitArea.setVisible(false);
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
    this.wrongFlashTween?.remove();
    this.wrongFlashTween = undefined;
    this.matchConfirmTween?.remove();
    this.matchConfirmTween = undefined;
    this.layerShadowFadeTween?.remove();
    this.layerShadowFadeTween = undefined;
    this.whitePlateTween?.remove();
    this.whitePlateTween = undefined;
    this.spriteFadeTween?.remove();
    this.spriteFadeTween = undefined;
    this.hintPulseTween?.remove();
    this.hintPulseTween = undefined;
    this.selectedVisualTween?.remove();
    this.selectedVisualTween = undefined;

    this.sideMesh.destroy();
    this.layerShadow.destroy();
    this.tileShell.destroy();
    this.faceBase.destroy();
    this.sprite.destroy();
    this.whitePlate.destroy();
    this.matchFlashOverlay.destroy();
    this.wrongFlashOverlay.destroy();
    this.frame.destroy();
    this.border.destroy();
    this.hitArea.destroy();
  }

  private getRenderableObjects(): Array<
    Phaser.GameObjects.Graphics |
    Phaser.GameObjects.Rectangle |
    Phaser.GameObjects.Image
  > {
    return [
      this.layerShadow,
      this.tileShell,
      this.sprite,
      this.whitePlate,
      this.matchFlashOverlay,
      this.wrongFlashOverlay,
      this.border,
    ];
  }

  private resolveInitialTexture(requested: string): string {
    if (this.scene.textures.exists(requested)) return requested;

    const firstRealTexture = this.scene.textures
      .getTextureKeys()
      .find((key) => key !== '__DEFAULT' && key !== '__MISSING' && key !== TILE_BASE_TEXTURE_KEY);

    return firstRealTexture ?? '__MISSING';
  }

  private fitIconToFace(): void {
    const frame = this.sprite.frame;
    const sourceWidth = Math.max(1, Math.round(frame.width || frame.realWidth || this.currentFaceWidth));
    const sourceHeight = Math.max(1, Math.round(frame.height || frame.realHeight || this.currentFaceHeight));
    const metrics = this.resolveIconContentMetrics(frame, sourceWidth, sourceHeight);
    const maxIconWidth = this.currentFaceWidth * ICON_MAX_WIDTH_RATIO;
    const maxIconHeight = this.currentFaceHeight * ICON_MAX_HEIGHT_RATIO;
    const scale = Math.min(maxIconWidth / metrics.contentWidth, maxIconHeight / metrics.contentHeight);
    const displayWidth = Math.max(8, Math.round(sourceWidth * scale));
    const displayHeight = Math.max(8, Math.round(sourceHeight * scale));
    this.sprite.setDisplaySize(displayWidth, displayHeight);
    this.baseIconDisplayWidth = displayWidth;
    this.baseIconDisplayHeight = displayHeight;

    const scaleX = displayWidth / metrics.frameWidth;
    const scaleY = displayHeight / metrics.frameHeight;
    this.currentIconOffsetX = metrics.centerOffsetX * scaleX;
    this.currentIconOffsetY = metrics.centerOffsetY * scaleY;
    this.sprite.setPosition(
      this.currentTopX + this.currentIconOffsetX,
      this.currentTopY + this.currentFaceHeight * ICON_VERTICAL_OFFSET_RATIO + this.currentIconOffsetY,
    );
    this.updateWhiteBarrierGeometry();
  }

  private resolveIconContentMetrics(
    frame: Phaser.Textures.Frame,
    frameWidth: number,
    frameHeight: number,
  ): IconContentMetrics {
    const texture = this.scene.textures.get(this.type);
    if (!texture) {
      return {
        frameWidth,
        frameHeight,
        contentWidth: frameWidth,
        contentHeight: frameHeight,
        centerOffsetX: 0,
        centerOffsetY: 0,
      };
    }

    const sourceImage = texture.getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | ImageBitmap
      | undefined;
    const sourceId =
      (sourceImage as { currentSrc?: string; src?: string } | undefined)?.currentSrc ??
      (sourceImage as { src?: string } | undefined)?.src ??
      `${frameWidth}x${frameHeight}`;
    const cacheKey = `${texture.key}|${frame.name}|${sourceId}|${frameWidth}x${frameHeight}`;
    const cached = Tile.iconContentMetricsCache.get(cacheKey);
    if (cached) return cached;

    const fallback: IconContentMetrics = {
      frameWidth,
      frameHeight,
      contentWidth: frameWidth,
      contentHeight: frameHeight,
      centerOffsetX: 0,
      centerOffsetY: 0,
    };

    if (!sourceImage || typeof document === 'undefined') {
      Tile.iconContentMetricsCache.set(cacheKey, fallback);
      return fallback;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = frameWidth;
      canvas.height = frameHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        Tile.iconContentMetricsCache.set(cacheKey, fallback);
        return fallback;
      }

      const cutX = Math.max(0, Math.floor((frame as unknown as { cutX?: number }).cutX ?? 0));
      const cutY = Math.max(0, Math.floor((frame as unknown as { cutY?: number }).cutY ?? 0));
      context.clearRect(0, 0, frameWidth, frameHeight);
      context.drawImage(
        sourceImage,
        cutX,
        cutY,
        frameWidth,
        frameHeight,
        0,
        0,
        frameWidth,
        frameHeight,
      );

      const imageData = context.getImageData(0, 0, frameWidth, frameHeight).data;
      let minX = frameWidth;
      let minY = frameHeight;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < frameHeight; y++) {
        for (let x = 0; x < frameWidth; x++) {
          const alpha = imageData[(y * frameWidth + x) * 4 + 3];
          if (alpha <= ICON_ALPHA_BOUNDS_THRESHOLD) continue;

          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }

      if (maxX < minX || maxY < minY) {
        Tile.iconContentMetricsCache.set(cacheKey, fallback);
        return fallback;
      }

      const contentWidth = Math.max(1, maxX - minX + 1);
      const contentHeight = Math.max(1, maxY - minY + 1);
      const contentCenterX = (minX + maxX + 1) / 2;
      const contentCenterY = (minY + maxY + 1) / 2;
      const frameCenterX = frameWidth / 2;
      const frameCenterY = frameHeight / 2;

      const metrics: IconContentMetrics = {
        frameWidth,
        frameHeight,
        contentWidth,
        contentHeight,
        centerOffsetX: frameCenterX - contentCenterX,
        centerOffsetY: frameCenterY - contentCenterY,
      };
      Tile.iconContentMetricsCache.set(cacheKey, metrics);
      return metrics;
    } catch {
      Tile.iconContentMetricsCache.set(cacheKey, fallback);
      return fallback;
    }
  }

  private updateVisualState(): void {
    this.drawLayerShadow();
    this.drawTemplateSideFaces();

    if (!this.matchConfirmTween) this.matchFlashOverlay.setAlpha(0);
    if (!this.wrongFlashTween) this.wrongFlashOverlay.setAlpha(0);
    this.faceBase.setAlpha(0);
    this.frame.setAlpha(0);

    if (this.isRevealed) {
      this.setIconVisible(true, false);
      this.setCoveredOverlayVisible(false, true);
      this.setWhiteBarrierVisible(false, false);
      return;
    }

    if (this.isAccessible) {
      this.setIconVisible(this.isSelected, false);
      this.setCoveredOverlayVisible(false, true);
      this.setWhiteBarrierVisible(false, false);
      return;
    }

    this.setIconVisible(true, false);
    this.setCoveredOverlayVisible(true, false);
    this.setWhiteBarrierVisible(false, false);
  }

  private drawTemplateSideFaces(): void {
    this.sideMesh.clear();
    this.sideMesh.setAlpha(0);
  }

  private drawLayerShadow(): void {
    if (this.isRemoving) return;

    this.layerShadow.clear();

    // Bottom layer has no tiles underneath; keep it shadow-free.
    if (this.isRemoved || this.layer >= this.totalLayers - 1) {
      this.layerShadow.setAlpha(0);
      return;
    }

    const faceLeft = Math.round(this.currentTopX - this.currentFaceWidth / 2);
    const faceRight = Math.round(this.currentTopX + this.currentFaceWidth / 2);
    const faceTop = Math.round(this.currentTopY - this.currentFaceHeight / 2);
    const faceBottom = Math.round(this.currentTopY + this.currentFaceHeight / 2);

    const scale = this.currentSize / TILE_SIZE;
    const shadowOffsetX = Math.max(1, Math.round(LAYER_SHADOW_X * scale * 0.6 * LAYER_SHADOW_SIZE_MULTIPLIER));
    const shadowOffsetY = Math.max(1, Math.round(LAYER_SHADOW_Y * scale * 0.55 * LAYER_SHADOW_SIZE_MULTIPLIER));
    const softOffsetX = Math.max(1, Math.round(shadowOffsetX * 0.45));
    const softOffsetY = Math.max(1, Math.round(shadowOffsetY * 0.45));

    // Main shadow body.
    this.layerShadow.fillStyle(LAYER_SHADOW_COLOR, LAYER_SHADOW_ALPHA);
    this.layerShadow.fillPoints(
      [
        new Phaser.Math.Vector2(faceLeft + shadowOffsetX, faceTop + shadowOffsetY),
        new Phaser.Math.Vector2(faceRight + shadowOffsetX, faceTop + shadowOffsetY),
        new Phaser.Math.Vector2(faceRight + shadowOffsetX, faceBottom + shadowOffsetY),
        new Phaser.Math.Vector2(faceLeft + shadowOffsetX, faceBottom + shadowOffsetY),
      ],
      true,
    );

    if (ENABLE_LAYER_SHADOW_SOFT_PASS) {
      // Soft penumbra pass to avoid hard-edged look.
      this.layerShadow.fillStyle(LAYER_SHADOW_COLOR, LAYER_SHADOW_SOFT_ALPHA);
      this.layerShadow.fillPoints(
        [
          new Phaser.Math.Vector2(faceLeft + shadowOffsetX + softOffsetX, faceTop + shadowOffsetY + softOffsetY),
          new Phaser.Math.Vector2(faceRight + shadowOffsetX + softOffsetX, faceTop + shadowOffsetY + softOffsetY),
          new Phaser.Math.Vector2(faceRight + shadowOffsetX + softOffsetX, faceBottom + shadowOffsetY + softOffsetY),
          new Phaser.Math.Vector2(faceLeft + shadowOffsetX + softOffsetX, faceBottom + shadowOffsetY + softOffsetY),
        ],
        true,
      );
    }

    this.layerShadow.setAlpha(ACCESSIBLE_ALPHA);
  }

  private drawAngledBorder(startX: number, startY: number, endX: number, endY: number, width: number): void {
    const dx = endX - startX;
    const dy = endY - startY;
    const length = Math.hypot(dx, dy);
    if (length <= 0.001) return;

    const halfWidth = Math.max(0.5, width / 2);
    const normalX = -(dy / length) * halfWidth;
    const normalY = (dx / length) * halfWidth;

    this.sideMesh.fillStyle(FRAME_COLOR, 1);
    this.sideMesh.fillPoints(
      [
        new Phaser.Math.Vector2(startX + normalX, startY + normalY),
        new Phaser.Math.Vector2(endX + normalX, endY + normalY),
        new Phaser.Math.Vector2(endX - normalX, endY - normalY),
        new Phaser.Math.Vector2(startX - normalX, startY - normalY),
      ],
      true,
    );
  }

  private updateRenderDepths(): void {
    // Depth model:
    // 1) Upper layers are always above lower layers (including side faces).
    // 2) Within the same layer, top face stays above side faces.
    const layerSort = (this.totalLayers - 1 - this.layer) * 100;
    const intraLayerSort = (this.gridY * 10 + this.gridX) * 0.1;

    const shadowDepth = layerSort + intraLayerSort - 1;
    const sideDepth = layerSort + intraLayerSort + 10;
    const faceDepth = layerSort + intraLayerSort + 20;

    this.layerShadow.setDepth(shadowDepth);
    this.sideMesh.setDepth(sideDepth);
    this.tileShell.setDepth(faceDepth);
    this.faceBase.setDepth(faceDepth);
    this.sprite.setDepth(faceDepth + 1);
    this.whitePlate.setDepth(faceDepth + 2);
    this.matchFlashOverlay.setDepth(faceDepth + 2.4);
    this.wrongFlashOverlay.setDepth(faceDepth + 2.45);
    this.frame.setDepth(faceDepth + 3);
    this.border.setDepth(faceDepth + 4);
    this.hitArea.setDepth(faceDepth + 5);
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

  private applyCoveredTint(covered: boolean): void {
    const baseTileTint = covered ? COVERED_TILE_TINT : 0xffffff;
    const baseIconTint = covered ? COVERED_ICON_TINT : 0xffffff;
    const selectedTileTint = this.blendTint(baseTileTint, SELECTED_TILE_TINT, this.selectedVisualIntensity);
    const selectedIconTint = this.blendTint(baseIconTint, SELECTED_ICON_TINT, this.selectedVisualIntensity);
    const tileTint = this.blendTint(selectedTileTint, WRONG_TILE_TINT, this.wrongVisualIntensity);
    const iconTint = this.blendTint(selectedIconTint, WRONG_ICON_TINT, this.wrongVisualIntensity);
    this.applyTintValue(this.tileShell, tileTint);
    this.applyTintValue(this.sprite, iconTint);

    const scale = 1 + SELECTED_SCALE_BOOST * this.selectedVisualIntensity;
    this.tileShell.setDisplaySize(
      Math.max(1, this.baseTileShellDisplayWidth * scale),
      Math.max(1, this.baseTileShellDisplayHeight * scale),
    );
    this.sprite.setDisplaySize(
      Math.max(1, this.baseIconDisplayWidth * scale),
      Math.max(1, this.baseIconDisplayHeight * scale),
    );
    this.updateWhiteBarrierGeometry();
  }

  private updateWhiteBarrierGeometry(): void {
    const maxWidth = Math.max(10, this.currentFaceWidth - Math.max(4, this.currentFrameWidth * 3));
    const maxHeight = Math.max(10, this.currentFaceHeight - Math.max(4, this.currentFrameWidth * 3));
    const barrierWidth = Phaser.Math.Clamp(
      Math.round(this.sprite.displayWidth + WHITE_BARRIER_PADDING_X),
      10,
      maxWidth,
    );
    const barrierHeight = Phaser.Math.Clamp(
      Math.round(this.sprite.displayHeight + WHITE_BARRIER_PADDING_Y),
      10,
      maxHeight,
    );
    this.whitePlate.setPosition(this.sprite.x, this.sprite.y);
    this.whitePlate.setSize(barrierWidth, barrierHeight);
    this.whitePlate.setDisplaySize(barrierWidth, barrierHeight);
    this.whitePlate.setStrokeStyle(0, FRAME_COLOR, 0);
  }

  private blendTint(fromColor: number, toColor: number, t: number): number {
    const amount = Phaser.Math.Clamp(t, 0, 1);
    const fromR = (fromColor >> 16) & 0xff;
    const fromG = (fromColor >> 8) & 0xff;
    const fromB = fromColor & 0xff;
    const toR = (toColor >> 16) & 0xff;
    const toG = (toColor >> 8) & 0xff;
    const toB = toColor & 0xff;

    const mixR = Math.round(fromR + (toR - fromR) * amount);
    const mixG = Math.round(fromG + (toG - fromG) * amount);
    const mixB = Math.round(fromB + (toB - fromB) * amount);
    return (mixR << 16) | (mixG << 8) | mixB;
  }

  private applyTintValue(target: Phaser.GameObjects.Image, tint: number): void {
    if (tint === 0xffffff) {
      target.clearTint();
      return;
    }

    target.setTint(tint);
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
      this.whitePlate.setAlpha(WHITE_BARRIER_ALPHA);
      return;
    }

    this.whitePlate.setAlpha(WHITE_BARRIER_ANIM_START_ALPHA);
    this.whitePlateTween = this.scene.tweens.add({
      targets: this.whitePlate,
      alpha: WHITE_BARRIER_ALPHA,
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
    void animateOut;
    this.applyCoveredTint(visible);
  }
}
