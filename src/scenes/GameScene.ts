import * as Phaser from 'phaser';
import { Board } from '../game/Board';
import { SelectionManager } from '../game/SelectionManager';
import { TILE_TYPES } from '../config';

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
        this.load.image(type, `/assets/tiles/mosaik/${type}.png`);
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
  }

  private handleBoardCleared(): void {
    this.time.delayedCall(2000, () => this.scene.restart());
  }

  private handleShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.off('move:made', this.handleMoveMade, this);
    this.events.off('board:cleared', this.handleBoardCleared, this);
  }

  private createUiLayer(): void {
    this.moveText = this.add.text(0, 0, 'Moves: 0', {
      fontFamily: 'monospace',
      fontSize: '20px',
      color: '#f0f4ff',
      stroke: '#0d1328',
      strokeThickness: 4,
    }).setDepth(300);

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

    const moveFont = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.038), 16, 27);
    this.moveText.setPosition(pad, pad);
    this.moveText.setFontSize(`${moveFont}px`);

    const settingsWidth = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.22), 98, 142);
    const settingsHeight = Phaser.Math.Clamp(Math.round(Math.min(width, height) * 0.075), 34, 48);
    const settingsX = width - pad - settingsWidth / 2;
    const settingsY = pad + settingsHeight / 2;
    this.settingsButtonBg.setPosition(settingsX, settingsY);
    this.settingsButtonBg.setSize(settingsWidth, settingsHeight);
    this.settingsButtonBg.setDisplaySize(settingsWidth, settingsHeight);
    this.settingsButtonText.setPosition(settingsX, settingsY);
    this.settingsButtonText.setFontSize(`${Math.max(14, Math.round(settingsHeight * 0.44))}px`);

    this.settingsOverlay.setPosition(width / 2, height / 2);
    this.settingsOverlay.setSize(width, height);
    this.settingsOverlay.setDisplaySize(width, height);

    const panelWidth = Phaser.Math.Clamp(Math.round(width * 0.76), 280, 420);
    const panelHeight = Phaser.Math.Clamp(Math.round(height * 0.5), 220, 340);
    this.settingsPanel.setPosition(width / 2, height / 2);
    this.settingsPanelBg.setSize(panelWidth, panelHeight);
    this.settingsPanelBg.setDisplaySize(panelWidth, panelHeight);

    this.settingsTitle.setPosition(0, -panelHeight / 2 + 34);
    this.settingsTitle.setFontSize(`${Phaser.Math.Clamp(Math.round(panelHeight * 0.095), 20, 30)}px`);

    const closeWidth = 76;
    const closeHeight = 32;
    this.settingsCloseBg.setSize(closeWidth, closeHeight);
    this.settingsCloseBg.setDisplaySize(closeWidth, closeHeight);
    this.settingsCloseBg.setPosition(panelWidth / 2 - closeWidth / 2 - 14, -panelHeight / 2 + 34);
    this.settingsCloseText.setPosition(this.settingsCloseBg.x, this.settingsCloseBg.y);

    const rowStartY = -panelHeight / 2 + 92;
    const rowGap = Phaser.Math.Clamp(Math.round(panelHeight * 0.23), 48, 74);
    const toggleWidth = Phaser.Math.Clamp(Math.round(panelWidth * 0.34), 100, 146);
    const toggleHeight = Phaser.Math.Clamp(Math.round(panelHeight * 0.14), 34, 46);
    const labelX = -panelWidth / 2 + 22;
    const toggleX = panelWidth / 2 - 22 - toggleWidth / 2;

    for (let i = 0; i < this.settingsRows.length; i++) {
      const row = this.settingsRows[i];
      const y = rowStartY + i * rowGap;
      row.label.setPosition(labelX, y);
      row.label.setFontSize(`${Phaser.Math.Clamp(Math.round(panelHeight * 0.085), 16, 24)}px`);

      row.toggleBg.setPosition(toggleX, y);
      row.toggleBg.setSize(toggleWidth, toggleHeight);
      row.toggleBg.setDisplaySize(toggleWidth, toggleHeight);

      row.toggleText.setPosition(toggleX, y);
      row.toggleText.setFontSize(`${Phaser.Math.Clamp(Math.round(toggleHeight * 0.45), 14, 20)}px`);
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
