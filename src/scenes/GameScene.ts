import * as Phaser from 'phaser';
import { Board } from '../game/Board';
import { SelectionManager } from '../game/SelectionManager';
import {
  TILE_THEME_SEQUENCE,
  TILE_TYPES,
  UNDO_MOVE_PENALTY,
  HINT_MOVE_PENALTY,
  HINT_REVEAL_DURATION,
  ROTATION_MATCH_INTERVAL,
  ROTATION_TELEGRAPH_DURATION,
  ROTATION_ANIM_DURATION,
} from '../config';
import { GameState } from '../types';
import { DEFAULT_LEVEL_ID, listLevels } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';
import { recordLevelCompletion } from '../progress/levelProgress';

type SettingKey = 'music' | 'sfx' | 'haptic';

type SettingsRowUI = {
  key: SettingKey;
  rowBg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  switchZone: Phaser.GameObjects.Zone;
  switchTrackBody: Phaser.GameObjects.Rectangle;
  switchTrackLeftCap: Phaser.GameObjects.Arc;
  switchTrackRightCap: Phaser.GameObjects.Arc;
  switchKnobShadow: Phaser.GameObjects.Arc;
  switchKnob: Phaser.GameObjects.Arc;
  switchLeftX: number;
  switchRightX: number;
};

type ActionButtonUI = {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
};

type GameSceneStartData = {
  levelId?: string;
};

const SFX_ASSETS = {
  tileSelect: { key: 'sfx_tile_select', path: '/assets/audio/sfx/tile_select.ogg', volume: 0.34 },
  pairMatch: { key: 'sfx_pair_match', path: '/assets/audio/sfx/pair_match.ogg', volume: 0.46 },
  pairMismatch: { key: 'sfx_pair_mismatch', path: '/assets/audio/sfx/pair_mismatch.ogg', volume: 0.42 },
  layerUncover: { key: 'sfx_layer_uncover', path: '/assets/audio/sfx/layer_uncover.ogg', volume: 0.4 },
  boardRotate: { key: 'sfx_board_rotate', path: '/assets/audio/sfx/board_rotate_whoosh.ogg', volume: 0.5 },
  hintReveal: { key: 'sfx_hint_reveal', path: '/assets/audio/sfx/hint_reveal.ogg', volume: 0.38 },
  undoRewind: { key: 'sfx_undo_rewind', path: '/assets/audio/sfx/undo_rewind.ogg', volume: 0.45 },
  puzzleComplete: { key: 'sfx_puzzle_complete', path: '/assets/audio/sfx/puzzle_complete.ogg', volume: 0.5 },
} as const;

export class GameScene extends Phaser.Scene {
  private board!: Board;
  private selectionManager!: SelectionManager;
  private availableLevels: LevelDefinition[] = [];
  private activeLevel!: LevelDefinition;
  private activeLevelIndex: number = 0;
  private background!: Phaser.GameObjects.Image;
  private moveCount: number = 0;
  private moveText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private rotationCompass!: Phaser.GameObjects.Container;
  private rotationCompassNeedle!: Phaser.GameObjects.Rectangle;
  private hintButtonBg!: Phaser.GameObjects.Rectangle;
  private hintButtonText!: Phaser.GameObjects.Text;
  private undoButtonBg!: Phaser.GameObjects.Rectangle;
  private undoButtonText!: Phaser.GameObjects.Text;
  private settingsButtonBg!: Phaser.GameObjects.Rectangle;
  private settingsButtonText!: Phaser.GameObjects.Text;
  private settingsOverlay!: Phaser.GameObjects.Rectangle;
  private settingsPanel!: Phaser.GameObjects.Container;
  private settingsPanelBg!: Phaser.GameObjects.Rectangle;
  private settingsTitle!: Phaser.GameObjects.Text;
  private settingsCloseBg!: Phaser.GameObjects.Rectangle;
  private settingsCloseText!: Phaser.GameObjects.Text;
  private settingsRows: SettingsRowUI[] = [];
  private settingsOpen: boolean = false;
  private stalemateOpen: boolean = false;
  private stalemateOverlay!: Phaser.GameObjects.Rectangle;
  private stalematePanel!: Phaser.GameObjects.Container;
  private stalematePanelBg!: Phaser.GameObjects.Rectangle;
  private stalemateTitle!: Phaser.GameObjects.Text;
  private stalemateRestartButton!: ActionButtonUI;
  private stalemateUndoButton!: ActionButtonUI;
  private stalemateExitButton!: ActionButtonUI;
  private stalemateButtonOrder: ActionButtonUI[] = [];
  private levelCompleteOpen: boolean = false;
  private levelCompleteOverlay!: Phaser.GameObjects.Rectangle;
  private levelCompletePanel!: Phaser.GameObjects.Container;
  private levelCompletePanelBg!: Phaser.GameObjects.Rectangle;
  private levelCompleteTitle!: Phaser.GameObjects.Text;
  private levelCompleteMovesText!: Phaser.GameObjects.Text;
  private levelCompleteBestText!: Phaser.GameObjects.Text;
  private levelCompleteNextButton!: ActionButtonUI;
  private levelCompleteReplayButton!: ActionButtonUI;
  private levelCompleteMenuButton!: ActionButtonUI;
  private levelCompleteButtonOrder: ActionButtonUI[] = [];
  private successfulMatchCount: number = 0;
  private rotationPending: boolean = false;
  private rotationInProgress: boolean = false;
  private hintInProgress: boolean = false;
  private rotationTelegraphTimer?: Phaser.Time.TimerEvent;
  private preloadLevelId: string = DEFAULT_LEVEL_ID;
  private preloadThemeBackgroundKey: string = `theme_background_${TILE_THEME_SEQUENCE[0].folder}`;
  private settingsState: Record<SettingKey, boolean> = {
    music: true,
    sfx: true,
    haptic: true,
  };

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: GameSceneStartData): void {
    this.preloadLevelId = data?.levelId ?? DEFAULT_LEVEL_ID;
  }

  preload(): void {
    const levels = listLevels();
    const preloadLevelIndex = levels.findIndex(level => level.id === this.preloadLevelId);
    const normalizedLevelIndex = preloadLevelIndex >= 0 ? preloadLevelIndex : 0;
    const theme = TILE_THEME_SEQUENCE[normalizedLevelIndex % TILE_THEME_SEQUENCE.length];
    this.preloadThemeBackgroundKey = `theme_background_${theme.folder}`;

    for (const type of TILE_TYPES) {
      const typeSuffix = type.split('_').pop() ?? '01';
      const themeTextureName = `${theme.tilePrefix}_${typeSuffix}`;
      if (this.textures.exists(type)) {
        this.textures.remove(type);
      }
      this.load.image(type, `/assets/tiles/${theme.folder}/${themeTextureName}.png`);
    }

    if (!this.textures.exists(this.preloadThemeBackgroundKey)) {
      this.load.image(
        this.preloadThemeBackgroundKey,
        `/assets/backgrounds/${theme.backgroundFilename}`,
      );
    }

    this.preloadSfxAssets();
  }

  private preloadSfxAssets(): void {
    for (const asset of Object.values(SFX_ASSETS)) {
      if (!this.cache.audio.exists(asset.key)) {
        this.load.audio(asset.key, asset.path);
      }
    }
  }

  private playSfx(
    asset: (typeof SFX_ASSETS)[keyof typeof SFX_ASSETS],
    config?: Phaser.Types.Sound.SoundConfig,
  ): void {
    if (!this.settingsState.sfx) return;
    if (!this.cache.audio.exists(asset.key)) return;

    this.sound.play(asset.key, {
      volume: asset.volume,
      ...config,
    });
  }

  create(data?: GameSceneStartData): void {
    (window as any).gameScene = this;
    this.cameras.main.roundPixels = true;
    this.moveCount = 0;
    this.settingsOpen = false;
    this.stalemateOpen = false;
    this.levelCompleteOpen = false;
    this.successfulMatchCount = 0;
    this.rotationPending = false;
    this.rotationInProgress = false;
    this.hintInProgress = false;

    this.availableLevels = listLevels();
    if (this.availableLevels.length === 0) {
      throw new Error('No levels available in level catalog.');
    }
    const requestedLevelId = data?.levelId ?? DEFAULT_LEVEL_ID;
    const requestedLevelIndex = this.availableLevels.findIndex(level => level.id === requestedLevelId);
    this.activeLevelIndex = requestedLevelIndex >= 0 ? requestedLevelIndex : 0;
    this.activeLevel = this.availableLevels[this.activeLevelIndex];

    const { width, height } = this.scale.gameSize;
    this.background = this.add.image(width / 2, height / 2, this.preloadThemeBackgroundKey).setDepth(-100);
    this.background.setScrollFactor(0);

    this.board = new Board(this, (tile) => this.selectionManager.onTileClick(tile));
    this.selectionManager = new SelectionManager(this, this.board);
    this.board.build(width, height, this.activeLevel);
    this.createUiLayer();
    this.updateMoveText();
    this.updateLevelText();
    this.refreshSettingsRows();

    this.layout(width, height);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.on('move:made', this.handleMoveMade, this);
    this.events.on('board:cleared', this.handleBoardCleared, this);
    this.events.on('history:changed', this.syncUndoButtonState, this);
    this.events.on('history:changed', this.syncHintButtonState, this);
    this.events.on('match:complete', this.handleMatchComplete, this);
    this.events.on('mismatch:reset', this.handleMismatchReset, this);
    this.events.on('undo:applied', this.handleUndoApplied, this);
    this.events.on('tile:selected', this.handleTileSelected, this);
    this.events.on('pair:match', this.handlePairMatch, this);
    this.events.on('pair:mismatch', this.handlePairMismatch, this);
    this.events.on('layer:uncover', this.handleLayerUncover, this);
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.evaluateStalemate();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    const width = gameSize.width;
    const height = gameSize.height;
    this.layout(width, height);
    this.board.resize(width, height);
  }

  private handleMoveMade(): void {
    this.moveCount += 1;
    this.updateMoveText();
    this.syncUndoButtonState();
    this.syncHintButtonState();
  }

  private handleTileSelected(): void {
    this.playSfx(SFX_ASSETS.tileSelect);
  }

  private handlePairMatch(): void {
    this.playSfx(SFX_ASSETS.pairMatch);
  }

  private handlePairMismatch(): void {
    this.playSfx(SFX_ASSETS.pairMismatch);
  }

  private handleLayerUncover(): void {
    this.playSfx(SFX_ASSETS.layerUncover);
  }

  private handleBoardCleared(): void {
    this.successfulMatchCount = 0;
    this.rotationPending = false;
    this.rotationInProgress = false;
    this.hideStalemateOverlay();
    this.toggleSettingsMenu(false);
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.playSfx(SFX_ASSETS.puzzleComplete);
    const completion = recordLevelCompletion(this.activeLevel.id, this.moveCount);
    this.showLevelCompleteOverlay(completion.bestMoves);
  }

  private isStalemate(): boolean {
    if (this.board.isCleared()) return false;
    if (this.levelCompleteOpen) return false;
    if (this.selectionManager.getState() !== GameState.IDLE) return false;
    if (this.hintInProgress) return false;
    if (this.rotationInProgress || this.board.isLayoutRotationInProgress()) return false;
    return !this.board.getAccessibleMatchingPair();
  }

  private evaluateStalemate(): void {
    if (this.isStalemate()) {
      this.showStalemateOverlay();
      return;
    }
    this.hideStalemateOverlay();
  }

  private showStalemateOverlay(): void {
    if (this.stalemateOpen) {
      this.refreshStalemateButtons();
      return;
    }

    this.stalemateOpen = true;
    this.refreshStalemateButtons();
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.tweens.killTweensOf([this.stalemateOverlay, this.stalematePanel]);

    this.stalemateOverlay.setVisible(true).setAlpha(0);
    this.stalematePanel.setVisible(true).setAlpha(0).setScale(0.96);
    this.tweens.add({
      targets: this.stalemateOverlay,
      alpha: 1,
      duration: 140,
      ease: 'Sine.easeOut',
    });
    this.tweens.add({
      targets: this.stalematePanel,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 170,
      ease: 'Back.Out',
    });
  }

  private hideStalemateOverlay(): void {
    if (!this.stalemateOpen) return;
    this.stalemateOpen = false;
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.tweens.killTweensOf([this.stalemateOverlay, this.stalematePanel]);

    this.tweens.add({
      targets: this.stalemateOverlay,
      alpha: 0,
      duration: 120,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.stalemateOpen) this.stalemateOverlay.setVisible(false);
      },
    });
    this.tweens.add({
      targets: this.stalematePanel,
      alpha: 0,
      scaleX: 0.97,
      scaleY: 0.97,
      duration: 120,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.stalemateOpen) this.stalematePanel.setVisible(false);
      },
    });
  }

  private handleMatchComplete(): void {
    this.successfulMatchCount += 1;
    if (this.successfulMatchCount % ROTATION_MATCH_INTERVAL === 0) {
      this.rotationPending = true;
    }
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.evaluateStalemate();
    this.tryStartPendingRotation();
  }

  private handleMismatchReset(): void {
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.evaluateStalemate();
    this.tryStartPendingRotation();
  }

  private canStartRotation(): boolean {
    if (!this.rotationPending) return false;
    if (this.rotationInProgress) return false;
    if (this.hintInProgress) return false;
    if (this.stalemateOpen) return false;
    if (this.levelCompleteOpen) return false;
    if (this.settingsOpen) return false;
    if (this.selectionManager.getState() !== GameState.IDLE) return false;
    if (this.board.isCleared()) return false;
    if (this.board.isLayoutRotationInProgress()) return false;
    return true;
  }

  private tryStartPendingRotation(): void {
    if (!this.canStartRotation()) return;
    this.startRotationSequence();
  }

  private startRotationSequence(): void {
    this.rotationPending = false;
    this.rotationInProgress = true;
    this.input.enabled = false;
    this.syncUndoButtonState();
    this.syncHintButtonState();

    this.playRotationTelegraph(() => {
      this.playSfx(SFX_ASSETS.boardRotate);
      const started = this.board.rotateLayoutByHalfTurn(ROTATION_ANIM_DURATION, () => {
        this.rotationInProgress = false;
        this.input.enabled = !this.hintInProgress;
        this.syncUndoButtonState();
        this.syncHintButtonState();
        this.evaluateStalemate();
      });

      if (started) return;

      this.rotationInProgress = false;
      this.input.enabled = !this.hintInProgress;
      this.syncUndoButtonState();
      this.syncHintButtonState();
      this.evaluateStalemate();
    });
  }

  private playRotationTelegraph(onComplete: () => void): void {
    this.rotationTelegraphTimer?.remove(false);
    this.rotationTelegraphTimer = undefined;
    this.tweens.killTweensOf([this.rotationCompass, this.rotationCompassNeedle]);

    this.rotationCompass.setScale(1);
    this.rotationCompass.setAlpha(0.92);
    this.rotationCompassNeedle.setAngle(0);

    this.tweens.add({
      targets: this.rotationCompass,
      scaleX: 1.24,
      scaleY: 1.24,
      yoyo: true,
      repeat: 1,
      duration: Math.round(ROTATION_TELEGRAPH_DURATION / 2),
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: this.rotationCompassNeedle,
      angle: 180,
      duration: ROTATION_TELEGRAPH_DURATION,
      ease: 'Sine.easeInOut',
    });

    this.rotationTelegraphTimer = this.time.delayedCall(ROTATION_TELEGRAPH_DURATION, () => {
      this.rotationTelegraphTimer = undefined;
      onComplete();
    });
  }

  private handleStalemateRestartPressed(): void {
    this.restartWithLevel(this.activeLevel.id);
  }

  private handleStalemateUndoPressed(): void {
    this.handleUndoPressed();
  }

  private handleStalemateExitPressed(): void {
    this.scene.start('MainMenuScene', { levelId: this.activeLevel.id });
  }

  private showLevelCompleteOverlay(bestMoves: number | null): void {
    this.levelCompleteOpen = true;
    this.levelCompleteMovesText.setText(`Moves: ${this.moveCount}`);
    this.levelCompleteBestText.setText(
      bestMoves == null
        ? 'Best: -'
        : bestMoves === this.moveCount
          ? `Best: ${bestMoves} (New Best)`
          : `Best: ${bestMoves}`,
    );

    const hasNextLevel = this.activeLevelIndex < this.availableLevels.length - 1;
    this.setActionButtonEnabled(this.levelCompleteNextButton, hasNextLevel);
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.tweens.killTweensOf([this.levelCompleteOverlay, this.levelCompletePanel]);

    this.levelCompleteOverlay.setVisible(true).setAlpha(0);
    this.levelCompletePanel.setVisible(true).setAlpha(0).setScale(0.96);
    this.tweens.add({
      targets: this.levelCompleteOverlay,
      alpha: 1,
      duration: 140,
      ease: 'Sine.easeOut',
    });
    this.tweens.add({
      targets: this.levelCompletePanel,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: 'Back.Out',
    });
  }

  private handleLevelCompleteNextPressed(): void {
    if (!this.levelCompleteOpen) return;
    const nextLevel = this.availableLevels[this.activeLevelIndex + 1];
    if (!nextLevel) return;
    this.restartWithLevel(nextLevel.id);
  }

  private handleLevelCompleteReplayPressed(): void {
    if (!this.levelCompleteOpen) return;
    this.restartWithLevel(this.activeLevel.id);
  }

  private handleLevelCompleteMenuPressed(): void {
    if (!this.levelCompleteOpen) return;
    this.scene.start('MainMenuScene', { levelId: this.activeLevel.id });
  }

  private restartWithLevel(levelId: string): void {
    this.scene.restart({ levelId });
  }

  private canUseHint(): boolean {
    if (this.stalemateOpen) return false;
    if (this.levelCompleteOpen) return false;
    if (this.rotationInProgress) return false;
    if (this.hintInProgress) return false;
    if (this.selectionManager.getState() !== GameState.IDLE) return false;
    if (this.board.isCleared()) return false;
    return !!this.board.getAccessibleMatchingPair();
  }

  private handleHintPressed(): void {
    if (!this.canUseHint()) {
      this.syncHintButtonState();
      return;
    }

    const hintPair = this.board.getAccessibleMatchingPair();
    if (!hintPair) {
      this.syncHintButtonState();
      return;
    }

    this.moveCount += HINT_MOVE_PENALTY;
    this.updateMoveText();
    this.hintInProgress = true;
    this.input.enabled = false;
    this.syncHintButtonState();
    this.syncUndoButtonState();
    this.playSfx(SFX_ASSETS.hintReveal);

    const [first, second] = hintPair;
    first.playHintPulse(HINT_REVEAL_DURATION);
    second.playHintPulse(HINT_REVEAL_DURATION);
    this.board.revealTemporarily(hintPair, () => {
      first.setSelected(false);
      second.setSelected(false);
      this.hintInProgress = false;
      this.input.enabled = !this.rotationInProgress;
      this.syncHintButtonState();
      this.syncUndoButtonState();
      this.evaluateStalemate();
      this.tryStartPendingRotation();
    }, HINT_REVEAL_DURATION);
  }

  private handleUndoPressed(): void {
    if (this.levelCompleteOpen) return;
    if (!this.selectionManager.canUndo()) {
      this.syncUndoButtonState();
      return;
    }

    this.hideStalemateOverlay();
    this.playSfx(SFX_ASSETS.undoRewind);
    this.selectionManager.undoLastMove();
  }

  private handleUndoApplied(): void {
    this.moveCount += UNDO_MOVE_PENALTY;
    this.updateMoveText();
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.evaluateStalemate();
  }

  private syncUndoButtonState(): void {
    const canUndo =
      !this.stalemateOpen &&
      !this.levelCompleteOpen &&
      !this.hintInProgress &&
      !this.rotationInProgress &&
      (this.selectionManager?.canUndo() ?? false);
    if (canUndo) {
      this.undoButtonBg.setFillStyle(0x243963, 0.95);
      this.undoButtonBg.setStrokeStyle(2, 0x0d1328, 1);
      this.undoButtonBg.setAlpha(1);
      this.undoButtonText.setAlpha(1);
      this.undoButtonBg.setInteractive({ useHandCursor: true });
      this.undoButtonText.setInteractive({ useHandCursor: true });
      return;
    }

    this.undoButtonBg.setFillStyle(0x2c3342, 0.82);
    this.undoButtonBg.setStrokeStyle(2, 0x101729, 1);
    this.undoButtonBg.setAlpha(0.94);
    this.undoButtonText.setAlpha(0.56);
    this.undoButtonBg.disableInteractive();
    this.undoButtonText.disableInteractive();
  }

  private syncHintButtonState(): void {
    const canHint = !this.stalemateOpen && !this.levelCompleteOpen && this.canUseHint();
    if (canHint) {
      this.hintButtonBg.setFillStyle(0x2a5f3a, 0.95);
      this.hintButtonBg.setStrokeStyle(2, 0x102615, 1);
      this.hintButtonBg.setAlpha(1);
      this.hintButtonText.setAlpha(1);
      this.hintButtonBg.setInteractive({ useHandCursor: true });
      this.hintButtonText.setInteractive({ useHandCursor: true });
      return;
    }

    this.hintButtonBg.setFillStyle(0x3a453e, 0.82);
    this.hintButtonBg.setStrokeStyle(2, 0x1a221d, 1);
    this.hintButtonBg.setAlpha(0.94);
    this.hintButtonText.setAlpha(0.56);
    this.hintButtonBg.disableInteractive();
    this.hintButtonText.disableInteractive();
  }

  private handleShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.off('move:made', this.handleMoveMade, this);
    this.events.off('board:cleared', this.handleBoardCleared, this);
    this.events.off('history:changed', this.syncUndoButtonState, this);
    this.events.off('history:changed', this.syncHintButtonState, this);
    this.events.off('match:complete', this.handleMatchComplete, this);
    this.events.off('mismatch:reset', this.handleMismatchReset, this);
    this.events.off('undo:applied', this.handleUndoApplied, this);
    this.events.off('tile:selected', this.handleTileSelected, this);
    this.events.off('pair:match', this.handlePairMatch, this);
    this.events.off('pair:mismatch', this.handlePairMismatch, this);
    this.events.off('layer:uncover', this.handleLayerUncover, this);
    this.rotationTelegraphTimer?.remove(false);
    this.rotationTelegraphTimer = undefined;
    this.tweens.killTweensOf([
      this.rotationCompass,
      this.rotationCompassNeedle,
      this.stalemateOverlay,
      this.stalematePanel,
      this.levelCompleteOverlay,
      this.levelCompletePanel,
    ]);
    this.stalemateOpen = false;
    this.levelCompleteOpen = false;
    this.rotationPending = false;
    this.rotationInProgress = false;
    this.hintInProgress = false;
    this.input.enabled = true;
  }

  private createUiLayer(): void {
    this.moveText = this.add.text(0, 0, 'Moves: 0', {
      fontFamily: 'monospace',
      fontSize: '28px',
      fontStyle: 'bold',
      color: '#f0f4ff',
      stroke: '#0d1328',
      strokeThickness: 5,
    }).setOrigin(0.5, 0).setDepth(300);

    this.levelText = this.add.text(0, 0, '', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#e7efff',
      stroke: '#0d1328',
      strokeThickness: 3,
    }).setOrigin(0.5, 0).setDepth(300);

    const compassOuter = this.add.circle(0, 0, 15, 0x1a2b4e, 0.92)
      .setStrokeStyle(2, 0xe7efff, 0.9);
    const compassInner = this.add.circle(0, 0, 3, 0xf3f6ff, 0.95);
    this.rotationCompassNeedle = this.add.rectangle(0, -2, 3, 14, 0xffd27a, 1)
      .setOrigin(0.5, 0.8);
    this.rotationCompass = this.add.container(0, 0, [compassOuter, this.rotationCompassNeedle, compassInner])
      .setDepth(309)
      .setAlpha(0.92);

    this.hintButtonBg = this.add.rectangle(0, 0, 112, 40, 0x2a5f3a, 0.95)
      .setDepth(310)
      .setStrokeStyle(2, 0x102615, 1)
      .setInteractive({ useHandCursor: true });
    this.hintButtonText = this.add.text(0, 0, 'Hint +7', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(311).setInteractive({ useHandCursor: true });

    this.hintButtonBg.on('pointerdown', () => this.handleHintPressed());
    this.hintButtonText.on('pointerdown', () => this.handleHintPressed());

    this.undoButtonBg = this.add.rectangle(0, 0, 112, 40, 0x243963, 0.95)
      .setDepth(310)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.undoButtonText = this.add.text(0, 0, 'Undo +3', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(311).setInteractive({ useHandCursor: true });

    this.undoButtonBg.on('pointerdown', () => this.handleUndoPressed());
    this.undoButtonText.on('pointerdown', () => this.handleUndoPressed());

    this.settingsButtonBg = this.add.rectangle(0, 0, 112, 40, 0x243963, 0.95)
      .setDepth(310)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.settingsButtonText = this.add.text(0, 0, 'Settings', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(311).setInteractive({ useHandCursor: true });

    this.settingsButtonBg.on('pointerdown', () => this.toggleSettingsMenu());
    this.settingsButtonText.on('pointerdown', () => this.toggleSettingsMenu());

    this.settingsOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.58)
      .setDepth(500)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.settingsOverlay.on('pointerdown', () => this.toggleSettingsMenu(false));

    this.settingsPanel = this.add.container(0, 0).setDepth(510).setVisible(false).setAlpha(0);
    this.settingsPanelBg = this.add.rectangle(0, 0, 340, 250, 0x1a2b4e, 0.97)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive();
    this.settingsTitle = this.add.text(0, 0, 'Settings', {
      fontFamily: 'monospace',
      fontSize: '24px',
      color: '#ffffff',
    }).setOrigin(0.5);

    this.settingsCloseBg = this.add.rectangle(0, 0, 76, 32, 0x334d81, 1)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.settingsCloseText = this.add.text(0, 0, 'Close', {
      fontFamily: 'monospace',
      fontSize: '14px',
      color: '#ffffff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.settingsCloseBg.on('pointerdown', () => this.toggleSettingsMenu(false));
    this.settingsCloseText.on('pointerdown', () => this.toggleSettingsMenu(false));

    this.settingsPanel.add([
      this.settingsPanelBg,
      this.settingsTitle,
      this.settingsCloseBg,
      this.settingsCloseText,
    ]);

    this.stalemateOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.64)
      .setDepth(520)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.stalematePanel = this.add.container(0, 0).setDepth(530).setVisible(false).setAlpha(0);
    this.stalematePanelBg = this.add.rectangle(0, 0, 380, 320, 0x1d2640, 0.98)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive();
    this.stalemateTitle = this.add.text(0, 0, 'No Moves Left', {
      fontFamily: 'monospace',
      fontSize: '30px',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5);

    this.stalemateRestartButton = this.createActionButton(
      'Restart',
      () => this.handleStalemateRestartPressed(),
      0x364f84,
      0x111f3e,
      0x2c3448,
      0x141a28,
    );
    this.stalemateUndoButton = this.createActionButton(
      'Undo +3',
      () => this.handleStalemateUndoPressed(),
      0x2f4c86,
      0x0f1f44,
      0x2c3448,
      0x141a28,
    );
    this.stalemateExitButton = this.createActionButton(
      'Exit Menu',
      () => this.handleStalemateExitPressed(),
      0x6d4f2a,
      0x3a210d,
      0x2c3448,
      0x141a28,
    );
    this.stalemateButtonOrder = [
      this.stalemateRestartButton,
      this.stalemateUndoButton,
      this.stalemateExitButton,
    ];

    this.stalematePanel.add([
      this.stalematePanelBg,
      this.stalemateTitle,
      this.stalemateRestartButton.bg,
      this.stalemateRestartButton.text,
      this.stalemateUndoButton.bg,
      this.stalemateUndoButton.text,
      this.stalemateExitButton.bg,
      this.stalemateExitButton.text,
    ]);

    this.levelCompleteOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.64)
      .setDepth(540)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.levelCompletePanel = this.add.container(0, 0).setDepth(550).setVisible(false).setAlpha(0);
    this.levelCompletePanelBg = this.add.rectangle(0, 0, 390, 360, 0x1d2640, 0.98)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive();
    this.levelCompleteTitle = this.add.text(0, 0, 'Level Complete', {
      fontFamily: 'monospace',
      fontSize: '31px',
      fontStyle: 'bold',
      color: '#ffffff',
    }).setOrigin(0.5);
    this.levelCompleteMovesText = this.add.text(0, 0, 'Moves: 0', {
      fontFamily: 'monospace',
      fontSize: '22px',
      color: '#e6eeff',
    }).setOrigin(0.5);
    this.levelCompleteBestText = this.add.text(0, 0, 'Best: -', {
      fontFamily: 'monospace',
      fontSize: '18px',
      color: '#c6d8ff',
    }).setOrigin(0.5);

    this.levelCompleteNextButton = this.createActionButton(
      'Next Level',
      () => this.handleLevelCompleteNextPressed(),
      0x2f4c86,
      0x0f1f44,
      0x2c3448,
      0x141a28,
    );
    this.levelCompleteReplayButton = this.createActionButton(
      'Replay',
      () => this.handleLevelCompleteReplayPressed(),
      0x364f84,
      0x111f3e,
      0x2c3448,
      0x141a28,
    );
    this.levelCompleteMenuButton = this.createActionButton(
      'Main Menu',
      () => this.handleLevelCompleteMenuPressed(),
      0x6d4f2a,
      0x3a210d,
      0x2c3448,
      0x141a28,
    );
    this.levelCompleteButtonOrder = [
      this.levelCompleteNextButton,
      this.levelCompleteReplayButton,
      this.levelCompleteMenuButton,
    ];

    this.levelCompletePanel.add([
      this.levelCompletePanelBg,
      this.levelCompleteTitle,
      this.levelCompleteMovesText,
      this.levelCompleteBestText,
      this.levelCompleteNextButton.bg,
      this.levelCompleteNextButton.text,
      this.levelCompleteReplayButton.bg,
      this.levelCompleteReplayButton.text,
      this.levelCompleteMenuButton.bg,
      this.levelCompleteMenuButton.text,
    ]);

    this.settingsRows = [
      this.createSettingsRow('music', 'Music'),
      this.createSettingsRow('sfx', 'SFX'),
      this.createSettingsRow('haptic', 'Haptic'),
    ];
  }

  private createSettingsRow(key: SettingKey, labelText: string): SettingsRowUI {
    const rowBg = this.add.rectangle(0, 0, 300, 64, 0x0f172c, 0.5)
      .setStrokeStyle(1, 0x34507f, 0.64)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(0, 0, labelText, {
      fontFamily: 'monospace',
      fontSize: '20px',
      color: '#e5ecff',
    }).setOrigin(0, 0.5);

    const switchZone = this.add.zone(0, 0, 124, 50).setInteractive({ useHandCursor: true });
    const switchTrackBody = this.add.rectangle(0, 0, 80, 32, 0x5f3034, 0.92)
      .setStrokeStyle(2, 0x889cc4, 0.7);
    const switchTrackLeftCap = this.add.circle(0, 0, 16, 0x5f3034, 0.92)
      .setStrokeStyle(2, 0x889cc4, 0.7);
    const switchTrackRightCap = this.add.circle(0, 0, 16, 0x5f3034, 0.92)
      .setStrokeStyle(2, 0x889cc4, 0.7);
    const switchKnobShadow = this.add.circle(0, 0, 14, 0x050a16, 0.44);
    const switchKnob = this.add.circle(0, 0, 14, 0xdde7ff, 1)
      .setStrokeStyle(2, 0x5f7bc3, 0.6);

    const onPress = (): void => this.toggleSetting(key);
    rowBg.on('pointerdown', onPress);
    label.setInteractive({ useHandCursor: true }).on('pointerdown', onPress);
    switchZone.on('pointerdown', onPress);

    this.settingsPanel.add([
      rowBg,
      label,
      switchTrackBody,
      switchTrackLeftCap,
      switchTrackRightCap,
      switchKnobShadow,
      switchKnob,
      switchZone,
    ]);

    return {
      key,
      rowBg,
      label,
      switchZone,
      switchTrackBody,
      switchTrackLeftCap,
      switchTrackRightCap,
      switchKnobShadow,
      switchKnob,
      switchLeftX: 0,
      switchRightX: 0,
    };
  }

  private createActionButton(
    labelText: string,
    onPress: () => void,
    enabledFill: number,
    enabledStroke: number,
    disabledFill: number,
    disabledStroke: number,
  ): ActionButtonUI {
    const bg = this.add.rectangle(0, 0, 140, 42, enabledFill, 0.96)
      .setStrokeStyle(2, enabledStroke, 1)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(0, 0, labelText, {
      fontFamily: 'monospace',
      fontSize: '17px',
      color: '#ffffff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    bg.setDataEnabled();
    bg.data?.set('enabledFill', enabledFill);
    bg.data?.set('enabledStroke', enabledStroke);
    bg.data?.set('disabledFill', disabledFill);
    bg.data?.set('disabledStroke', disabledStroke);

    bg.on('pointerdown', onPress);
    text.on('pointerdown', onPress);
    return { bg, text };
  }

  private setActionButtonEnabled(button: ActionButtonUI, enabled: boolean): void {
    const enabledFill = button.bg.getData('enabledFill') as number;
    const enabledStroke = button.bg.getData('enabledStroke') as number;
    const disabledFill = button.bg.getData('disabledFill') as number;
    const disabledStroke = button.bg.getData('disabledStroke') as number;

    if (enabled) {
      button.bg.setFillStyle(enabledFill, 0.96);
      button.bg.setStrokeStyle(2, enabledStroke, 1);
      button.bg.setAlpha(1);
      button.text.setAlpha(1);
      button.bg.setInteractive({ useHandCursor: true });
      button.text.setInteractive({ useHandCursor: true });
      return;
    }

    button.bg.setFillStyle(disabledFill, 0.86);
    button.bg.setStrokeStyle(2, disabledStroke, 1);
    button.bg.setAlpha(0.94);
    button.text.setAlpha(0.56);
    button.bg.disableInteractive();
    button.text.disableInteractive();
  }

  private refreshStalemateButtons(): void {
    if (!this.stalemateOpen) return;

    this.setActionButtonEnabled(this.stalemateRestartButton, true);
    this.setActionButtonEnabled(this.stalemateExitButton, true);
    this.setActionButtonEnabled(this.stalemateUndoButton, this.selectionManager.canUndo());
  }

  private toggleSetting(key: SettingKey): void {
    this.settingsState[key] = !this.settingsState[key];
    this.refreshSettingsRows(true);
  }

  private refreshSettingsRows(animateKnob: boolean = false): void {
    for (const row of this.settingsRows) {
      const enabled = this.settingsState[row.key];
      const trackColor = enabled ? 0x3a9d5b : 0x753740;
      const trackStroke = enabled ? 0x8fd4a8 : 0x9eaecf;
      row.switchTrackBody.setFillStyle(trackColor, enabled ? 0.96 : 0.9);
      row.switchTrackBody.setStrokeStyle(2, trackStroke, enabled ? 0.9 : 0.74);
      row.switchTrackLeftCap.setFillStyle(trackColor, enabled ? 0.96 : 0.9);
      row.switchTrackLeftCap.setStrokeStyle(2, trackStroke, enabled ? 0.9 : 0.74);
      row.switchTrackRightCap.setFillStyle(trackColor, enabled ? 0.96 : 0.9);
      row.switchTrackRightCap.setStrokeStyle(2, trackStroke, enabled ? 0.9 : 0.74);

      const knobTargetX = enabled ? row.switchRightX : row.switchLeftX;
      row.switchKnob.setFillStyle(enabled ? 0xe7f2ff : 0xcdd7ec, 1);
      row.switchKnob.setStrokeStyle(2, 0x5f7bc3, enabled ? 0.84 : 0.54);
      row.switchKnobShadow.setAlpha(enabled ? 0.52 : 0.38);

      if (animateKnob) {
        this.tweens.killTweensOf([row.switchKnob, row.switchKnobShadow]);
        this.tweens.add({
          targets: [row.switchKnob, row.switchKnobShadow],
          x: knobTargetX,
          duration: 130,
          ease: 'Sine.easeOut',
        });
      } else {
        row.switchKnob.setX(knobTargetX);
        row.switchKnobShadow.setX(knobTargetX + 1);
      }
    }
  }

  private toggleSettingsMenu(forceOpen?: boolean): void {
    const targetState = forceOpen ?? !this.settingsOpen;
    if (targetState === this.settingsOpen) return;

    this.settingsOpen = targetState;
    this.tweens.killTweensOf([this.settingsOverlay, this.settingsPanel]);

    if (targetState) {
      this.settingsOverlay.setVisible(true).setAlpha(0);
      this.settingsPanel.setVisible(true).setAlpha(0).setScale(0.96);

      this.tweens.add({
        targets: this.settingsOverlay,
        alpha: 1,
        duration: 140,
        ease: 'Sine.easeOut',
      });
      this.tweens.add({
        targets: this.settingsPanel,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 170,
        ease: 'Back.Out',
      });
      return;
    }

    this.tweens.add({
      targets: this.settingsOverlay,
      alpha: 0,
      duration: 120,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.settingsOpen) this.settingsOverlay.setVisible(false);
      },
    });
    this.tweens.add({
      targets: this.settingsPanel,
      alpha: 0,
      scaleX: 0.97,
      scaleY: 0.97,
      duration: 120,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.settingsOpen) {
          this.settingsPanel.setVisible(false);
          this.tryStartPendingRotation();
        }
      },
    });
  }

  private updateMoveText(): void {
    this.moveText.setText(`Moves: ${this.moveCount}`);
  }

  private updateLevelText(): void {
    const difficultyLabel = this.activeLevel.difficulty.toUpperCase();
    this.levelText.setText(`${this.activeLevel.name} [${difficultyLabel}]`);
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.layoutBackground(width, height);

    const pad = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.03), 12, 24);
    const settingsWidth = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.31), 120, 190);
    const settingsHeight = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.095), 44, 62);
    const settingsX = width - pad - settingsWidth / 2;
    const settingsY = pad + settingsHeight / 2;
    const compassX = width / 2;
    const compassY = settingsY;
    const undoX = pad + settingsWidth / 2;
    const undoY = settingsY;
    const hintX = undoX;
    const hintY = undoY + settingsHeight + Math.max(6, Math.round(height * 0.008));

    const moveFont = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.065), 26, 48);
    const moveY = settingsY + settingsHeight / 2 + Math.max(8, Math.round(height * 0.012));
    this.moveText.setPosition(width / 2, moveY);
    this.moveText.setFontSize(`${moveFont}px`);
    this.moveText.setStroke('#0d1328', Phaser.Math.Clamp(Math.round(moveFont * 0.17), 4, 8));
    const levelFont = Phaser.Math.Clamp(Math.round(moveFont * 0.46), 14, 22);
    const levelY = moveY + Math.round(moveFont * 0.88);
    this.levelText.setPosition(width / 2, levelY);
    this.levelText.setFontSize(`${levelFont}px`);
    this.levelText.setStroke('#0d1328', Phaser.Math.Clamp(Math.round(levelFont * 0.2), 2, 5));
    this.rotationCompass.setPosition(compassX, compassY);

    this.undoButtonBg.setPosition(undoX, undoY);
    this.undoButtonBg.setSize(settingsWidth, settingsHeight);
    this.undoButtonBg.setDisplaySize(settingsWidth, settingsHeight);
    this.undoButtonText.setPosition(undoX, undoY);
    this.undoButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(settingsHeight * 0.44), 16, 28)}px`);

    this.hintButtonBg.setPosition(hintX, hintY);
    this.hintButtonBg.setSize(settingsWidth, settingsHeight);
    this.hintButtonBg.setDisplaySize(settingsWidth, settingsHeight);
    this.hintButtonText.setPosition(hintX, hintY);
    this.hintButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(settingsHeight * 0.44), 16, 28)}px`);

    this.settingsButtonBg.setPosition(settingsX, settingsY);
    this.settingsButtonBg.setSize(settingsWidth, settingsHeight);
    this.settingsButtonBg.setDisplaySize(settingsWidth, settingsHeight);
    this.settingsButtonText.setPosition(settingsX, settingsY);
    this.settingsButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(settingsHeight * 0.5), 18, 30)}px`);

    this.settingsOverlay.setPosition(width / 2, height / 2);
    this.settingsOverlay.setSize(width, height);
    this.settingsOverlay.setDisplaySize(width, height);
    this.stalemateOverlay.setPosition(width / 2, height / 2);
    this.stalemateOverlay.setSize(width, height);
    this.stalemateOverlay.setDisplaySize(width, height);
    this.levelCompleteOverlay.setPosition(width / 2, height / 2);
    this.levelCompleteOverlay.setSize(width, height);
    this.levelCompleteOverlay.setDisplaySize(width, height);

    const panelWidth = Phaser.Math.Clamp(Math.round(width * 0.84), 320, 520);
    const panelHeight = Phaser.Math.Clamp(Math.round(height * 0.62), 280, 440);
    this.settingsPanel.setPosition(width / 2, height / 2);
    this.settingsPanelBg.setSize(panelWidth, panelHeight);
    this.settingsPanelBg.setDisplaySize(panelWidth, panelHeight);

    this.settingsTitle.setPosition(0, -panelHeight / 2 + Phaser.Math.Clamp(Math.round(panelHeight * 0.13), 38, 58));
    this.settingsTitle.setFontSize(`${Phaser.Math.Clamp(Math.round(panelHeight * 0.11), 24, 40)}px`);

    const closeWidth = Phaser.Math.Clamp(Math.round(panelWidth * 0.24), 92, 130);
    const closeHeight = Phaser.Math.Clamp(Math.round(panelHeight * 0.13), 40, 56);
    this.settingsCloseBg.setSize(closeWidth, closeHeight);
    this.settingsCloseBg.setDisplaySize(closeWidth, closeHeight);
    this.settingsCloseBg.setPosition(
      panelWidth / 2 - closeWidth / 2 - 16,
      -panelHeight / 2 + Phaser.Math.Clamp(Math.round(panelHeight * 0.13), 38, 58),
    );
    this.settingsCloseText.setPosition(this.settingsCloseBg.x, this.settingsCloseBg.y);
    this.settingsCloseText.setFontSize(`${Phaser.Math.Clamp(Math.round(closeHeight * 0.45), 16, 24)}px`);

    const rowStartY = -panelHeight / 2 + Phaser.Math.Clamp(Math.round(panelHeight * 0.31), 92, 136);
    const rowGap = Phaser.Math.Clamp(Math.round(panelHeight * 0.22), 58, 90);
    const rowWidth = panelWidth - 40;
    const rowHeight = Phaser.Math.Clamp(Math.round(panelHeight * 0.15), 44, 72);
    const switchWidth = Phaser.Math.Clamp(Math.round(panelWidth * 0.26), 96, 142);
    const switchHeight = Phaser.Math.Clamp(Math.round(rowHeight * 0.58), 26, 42);
    const switchTrackBodyWidth = Math.max(8, switchWidth - switchHeight);
    const switchRadius = Math.max(10, Math.round(switchHeight / 2));
    const knobRadius = Phaser.Math.Clamp(Math.round(switchHeight * 0.42), 10, 16);
    const labelX = -panelWidth / 2 + 32;
    const switchCenterX = panelWidth / 2 - 28 - switchWidth / 2;

    for (let i = 0; i < this.settingsRows.length; i++) {
      const row = this.settingsRows[i];
      const y = rowStartY + i * rowGap;
      row.rowBg.setPosition(0, y);
      row.rowBg.setSize(rowWidth, rowHeight);
      row.rowBg.setDisplaySize(rowWidth, rowHeight);
      row.rowBg.setStrokeStyle(1, 0x34507f, 0.64);

      row.label.setPosition(labelX, y);
      row.label.setFontSize(`${Phaser.Math.Clamp(Math.round(rowHeight * 0.44), 18, 30)}px`);

      row.switchZone.setPosition(switchCenterX, y);
      row.switchZone.setSize(switchWidth + 22, switchHeight + 16);

      row.switchTrackBody.setPosition(switchCenterX, y);
      row.switchTrackBody.setSize(switchTrackBodyWidth, switchHeight);
      row.switchTrackBody.setDisplaySize(switchTrackBodyWidth, switchHeight);

      const leftCapX = Math.round(switchCenterX - switchTrackBodyWidth / 2);
      const rightCapX = Math.round(switchCenterX + switchTrackBodyWidth / 2);
      const centerY = Math.round(y);
      row.switchTrackLeftCap.setPosition(leftCapX, centerY);
      row.switchTrackLeftCap.setRadius(switchRadius);
      row.switchTrackRightCap.setPosition(rightCapX, centerY);
      row.switchTrackRightCap.setRadius(switchRadius);

      row.switchKnobShadow.setY(centerY + 1);
      row.switchKnobShadow.setRadius(knobRadius);
      row.switchKnob.setY(centerY);
      row.switchKnob.setRadius(knobRadius);

      row.switchLeftX = leftCapX;
      row.switchRightX = rightCapX;
    }
    this.refreshSettingsRows(false);

    const lockPanelWidth = Phaser.Math.Clamp(Math.round(width * 0.74), 290, 430);
    const lockPanelHeight = Phaser.Math.Clamp(Math.round(height * 0.54), 260, 380);
    this.stalematePanel.setPosition(width / 2, height / 2);
    this.stalematePanelBg.setSize(lockPanelWidth, lockPanelHeight);
    this.stalematePanelBg.setDisplaySize(lockPanelWidth, lockPanelHeight);

    this.stalemateTitle.setPosition(0, -lockPanelHeight / 2 + Math.round(lockPanelHeight * 0.18));
    this.stalemateTitle.setFontSize(`${Phaser.Math.Clamp(Math.round(lockPanelHeight * 0.1), 24, 36)}px`);

    const actionButtonWidth = Phaser.Math.Clamp(Math.round(lockPanelWidth * 0.62), 170, 240);
    const actionButtonHeight = Phaser.Math.Clamp(Math.round(lockPanelHeight * 0.18), 42, 60);
    const buttonStartY = -lockPanelHeight * 0.06 + actionButtonHeight;
    const buttonGapY = actionButtonHeight + Phaser.Math.Clamp(Math.round(lockPanelHeight * 0.045), 10, 18);
    for (let i = 0; i < this.stalemateButtonOrder.length; i++) {
      const button = this.stalemateButtonOrder[i];
      const y = buttonStartY + i * buttonGapY;
      button.bg.setPosition(0, y);
      button.bg.setSize(actionButtonWidth, actionButtonHeight);
      button.bg.setDisplaySize(actionButtonWidth, actionButtonHeight);
      button.text.setPosition(0, y);
      button.text.setFontSize(`${Phaser.Math.Clamp(Math.round(actionButtonHeight * 0.42), 15, 22)}px`);
    }

    const winPanelWidth = Phaser.Math.Clamp(Math.round(width * 0.74), 300, 460);
    const winPanelHeight = Phaser.Math.Clamp(Math.round(height * 0.56), 280, 420);
    this.levelCompletePanel.setPosition(width / 2, height / 2);
    this.levelCompletePanelBg.setSize(winPanelWidth, winPanelHeight);
    this.levelCompletePanelBg.setDisplaySize(winPanelWidth, winPanelHeight);

    this.levelCompleteTitle.setPosition(0, -winPanelHeight / 2 + Math.round(winPanelHeight * 0.16));
    this.levelCompleteTitle.setFontSize(`${Phaser.Math.Clamp(Math.round(winPanelHeight * 0.1), 24, 38)}px`);
    this.levelCompleteMovesText.setPosition(0, -winPanelHeight / 2 + Math.round(winPanelHeight * 0.34));
    this.levelCompleteMovesText.setFontSize(`${Phaser.Math.Clamp(Math.round(winPanelHeight * 0.08), 18, 30)}px`);
    this.levelCompleteBestText.setPosition(0, -winPanelHeight / 2 + Math.round(winPanelHeight * 0.45));
    this.levelCompleteBestText.setFontSize(`${Phaser.Math.Clamp(Math.round(winPanelHeight * 0.065), 15, 24)}px`);

    const winButtonWidth = Phaser.Math.Clamp(Math.round(winPanelWidth * 0.62), 170, 250);
    const winButtonHeight = Phaser.Math.Clamp(Math.round(winPanelHeight * 0.16), 40, 58);
    const winButtonStartY = -winPanelHeight * 0.02 + winButtonHeight;
    const winButtonGapY = winButtonHeight + Phaser.Math.Clamp(Math.round(winPanelHeight * 0.04), 10, 18);
    for (let i = 0; i < this.levelCompleteButtonOrder.length; i++) {
      const button = this.levelCompleteButtonOrder[i];
      const y = winButtonStartY + i * winButtonGapY;
      button.bg.setPosition(0, y);
      button.bg.setSize(winButtonWidth, winButtonHeight);
      button.bg.setDisplaySize(winButtonWidth, winButtonHeight);
      button.text.setPosition(0, y);
      button.text.setFontSize(`${Phaser.Math.Clamp(Math.round(winButtonHeight * 0.42), 15, 22)}px`);
    }
  }

  private layoutBackground(width: number, height: number): void {
    this.background.setPosition(width / 2, height / 2);

    const frame = this.background.frame;
    const sourceWidth = frame.realWidth || frame.width;
    const sourceHeight = frame.realHeight || frame.height;
    const coverScale = Math.max(width / sourceWidth, height / sourceHeight);

    this.background.setScale(coverScale);
  }
}
