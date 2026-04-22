import * as Phaser from 'phaser';
import { Board } from '../game/Board';
import { SelectionManager } from '../game/SelectionManager';
import {
  TILE_THEME_FOLDER,
  TILE_TYPES,
  UNDO_MOVE_PENALTY,
  HINT_MOVE_PENALTY,
  HINT_REVEAL_DURATION,
} from '../config';
import { GameState } from '../types';

type SettingKey = 'music' | 'sfx' | 'haptic';

type SettingsRowUI = {
  key: SettingKey;
  label: Phaser.GameObjects.Text;
  toggleBg: Phaser.GameObjects.Rectangle;
  toggleText: Phaser.GameObjects.Text;
};

export class GameScene extends Phaser.Scene {
  private board!: Board;
  private selectionManager!: SelectionManager;
  private background!: Phaser.GameObjects.Image;
  private moveCount: number = 0;
  private moveText!: Phaser.GameObjects.Text;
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
  private hintInProgress: boolean = false;
  private restartTimer?: Phaser.Time.TimerEvent;
  private settingsState: Record<SettingKey, boolean> = {
    music: true,
    sfx: true,
    haptic: true,
  };

  constructor() {
    super({ key: 'GameScene' });
  }

  preload(): void {
    for (const type of TILE_TYPES) {
      if (!this.textures.exists(type)) {
        this.load.image(type, `/assets/tiles/${TILE_THEME_FOLDER}/${type}.png`);
      }
    }

    if (!this.textures.exists('game_background')) {
      this.load.image('game_background', '/assets/backgrounds/Gemini_Generated_Image_oajmzxoajmzxoajm.png');
    }
  }

  create(): void {
    (window as any).gameScene = this;
    this.cameras.main.roundPixels = true;
    this.moveCount = 0;
    this.settingsOpen = false;
    this.hintInProgress = false;

    const { width, height } = this.scale.gameSize;
    this.background = this.add.image(width / 2, height / 2, 'game_background').setDepth(-100);
    this.background.setScrollFactor(0);

    this.board = new Board(this, (tile) => this.selectionManager.onTileClick(tile));
    this.selectionManager = new SelectionManager(this, this.board);
    this.board.build(width, height);
    this.createUiLayer();
    this.updateMoveText();
    this.refreshSettingsRows();

    this.layout(width, height);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.on('move:made', this.handleMoveMade, this);
    this.events.on('board:cleared', this.handleBoardCleared, this);
    this.events.on('history:changed', this.syncUndoButtonState, this);
    this.events.on('history:changed', this.syncHintButtonState, this);
    this.events.on('match:complete', this.syncUndoButtonState, this);
    this.events.on('match:complete', this.syncHintButtonState, this);
    this.events.on('mismatch:reset', this.syncUndoButtonState, this);
    this.events.on('mismatch:reset', this.syncHintButtonState, this);
    this.events.on('undo:applied', this.handleUndoApplied, this);
    this.syncUndoButtonState();
    this.syncHintButtonState();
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

  private handleBoardCleared(): void {
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.restartTimer?.remove(false);
    this.restartTimer = this.time.delayedCall(2000, () => this.scene.restart());
  }

  private canUseHint(): boolean {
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

    let hintPair = this.board.getAccessibleMatchingPair();
    if (!hintPair) {
      const rebalanced = this.board.ensurePlayableState();
      if (rebalanced) this.events.emit('board:rebalanced');
      hintPair = this.board.getAccessibleMatchingPair();
    }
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

    const [first, second] = hintPair;
    first.playHintPulse(HINT_REVEAL_DURATION);
    second.playHintPulse(HINT_REVEAL_DURATION);
    this.board.revealTemporarily(hintPair, () => {
      first.setSelected(false);
      second.setSelected(false);
      this.hintInProgress = false;
      this.input.enabled = true;
      this.syncHintButtonState();
      this.syncUndoButtonState();
    }, HINT_REVEAL_DURATION);
  }

  private handleUndoPressed(): void {
    if (!this.selectionManager.canUndo()) {
      this.syncUndoButtonState();
      return;
    }

    this.selectionManager.undoLastMove();
  }

  private handleUndoApplied(): void {
    this.restartTimer?.remove(false);
    this.restartTimer = undefined;
    this.moveCount += UNDO_MOVE_PENALTY;
    this.updateMoveText();
    this.syncUndoButtonState();
    this.syncHintButtonState();
  }

  private syncUndoButtonState(): void {
    const canUndo = !this.hintInProgress && (this.selectionManager?.canUndo() ?? false);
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
    const canHint = this.canUseHint();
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
    this.events.off('match:complete', this.syncUndoButtonState, this);
    this.events.off('match:complete', this.syncHintButtonState, this);
    this.events.off('mismatch:reset', this.syncUndoButtonState, this);
    this.events.off('mismatch:reset', this.syncHintButtonState, this);
    this.events.off('undo:applied', this.handleUndoApplied, this);
    this.restartTimer?.remove(false);
    this.restartTimer = undefined;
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

    this.settingsPanel.add([this.settingsPanelBg, this.settingsTitle, this.settingsCloseBg, this.settingsCloseText]);
    this.settingsRows = [
      this.createSettingsRow('music', 'Music'),
      this.createSettingsRow('sfx', 'SFX'),
      this.createSettingsRow('haptic', 'Haptic'),
    ];
  }

  private createSettingsRow(key: SettingKey, labelText: string): SettingsRowUI {
    const label = this.add.text(0, 0, labelText, {
      fontFamily: 'monospace',
      fontSize: '20px',
      color: '#e5ecff',
    }).setOrigin(0, 0.5);

    const toggleBg = this.add.rectangle(0, 0, 120, 38, 0x3a9d5b, 1)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    const toggleText = this.add.text(0, 0, 'On', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#ffffff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    toggleBg.on('pointerdown', () => this.toggleSetting(key));
    toggleText.on('pointerdown', () => this.toggleSetting(key));

    this.settingsPanel.add([label, toggleBg, toggleText]);
    return { key, label, toggleBg, toggleText };
  }

  private toggleSetting(key: SettingKey): void {
    this.settingsState[key] = !this.settingsState[key];
    this.refreshSettingsRows();
  }

  private refreshSettingsRows(): void {
    for (const row of this.settingsRows) {
      const enabled = this.settingsState[row.key];
      row.toggleBg.setFillStyle(enabled ? 0x3a9d5b : 0x8a3e44, 1);
      row.toggleText.setText(enabled ? 'On' : 'Off');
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
        if (!this.settingsOpen) this.settingsPanel.setVisible(false);
      },
    });
  }

  private updateMoveText(): void {
    this.moveText.setText(`Moves: ${this.moveCount}`);
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.layoutBackground(width, height);

    const pad = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.03), 12, 24);
    const settingsWidth = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.31), 120, 190);
    const settingsHeight = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.095), 44, 62);
    const settingsX = width - pad - settingsWidth / 2;
    const settingsY = pad + settingsHeight / 2;
    const undoX = pad + settingsWidth / 2;
    const undoY = settingsY;
    const hintX = undoX;
    const hintY = undoY + settingsHeight + Math.max(6, Math.round(height * 0.008));

    const moveFont = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.065), 26, 48);
    const moveY = settingsY + settingsHeight / 2 + Math.max(8, Math.round(height * 0.012));
    this.moveText.setPosition(width / 2, moveY);
    this.moveText.setFontSize(`${moveFont}px`);
    this.moveText.setStroke('#0d1328', Phaser.Math.Clamp(Math.round(moveFont * 0.17), 4, 8));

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

    const rowStartY = -panelHeight / 2 + Phaser.Math.Clamp(Math.round(panelHeight * 0.33), 96, 144);
    const rowGap = Phaser.Math.Clamp(Math.round(panelHeight * 0.23), 60, 92);
    const toggleWidth = Phaser.Math.Clamp(Math.round(panelWidth * 0.38), 130, 190);
    const toggleHeight = Phaser.Math.Clamp(Math.round(panelHeight * 0.16), 42, 60);
    const labelX = -panelWidth / 2 + 26;
    const toggleX = panelWidth / 2 - 26 - toggleWidth / 2;

    for (let i = 0; i < this.settingsRows.length; i++) {
      const row = this.settingsRows[i];
      const y = rowStartY + i * rowGap;
      row.label.setPosition(labelX, y);
      row.label.setFontSize(`${Phaser.Math.Clamp(Math.round(panelHeight * 0.09), 20, 32)}px`);

      row.toggleBg.setPosition(toggleX, y);
      row.toggleBg.setSize(toggleWidth, toggleHeight);
      row.toggleBg.setDisplaySize(toggleWidth, toggleHeight);

      row.toggleText.setPosition(toggleX, y);
      row.toggleText.setFontSize(`${Phaser.Math.Clamp(Math.round(toggleHeight * 0.48), 16, 26)}px`);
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
