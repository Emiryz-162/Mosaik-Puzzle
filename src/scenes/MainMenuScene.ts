import * as Phaser from 'phaser';
import { DEFAULT_LEVEL_ID, getDefaultLevel, getLevelById, listLevels } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';

type MainMenuStartData = {
  levelId?: string;
};

export class MainMenuScene extends Phaser.Scene {
  private background!: Phaser.GameObjects.Image;
  private titleText!: Phaser.GameObjects.Text;
  private subtitleText!: Phaser.GameObjects.Text;
  private levelLabelText!: Phaser.GameObjects.Text;
  private difficultyText!: Phaser.GameObjects.Text;
  private levelCardBg!: Phaser.GameObjects.Rectangle;
  private levelCardText!: Phaser.GameObjects.Text;
  private prevButtonBg!: Phaser.GameObjects.Rectangle;
  private prevButtonText!: Phaser.GameObjects.Text;
  private nextButtonBg!: Phaser.GameObjects.Rectangle;
  private nextButtonText!: Phaser.GameObjects.Text;
  private playButtonBg!: Phaser.GameObjects.Rectangle;
  private playButtonText!: Phaser.GameObjects.Text;
  private levels: LevelDefinition[] = [];
  private selectedLevelIndex: number = 0;

  constructor() {
    super({ key: 'MainMenuScene' });
  }

  preload(): void {
    if (!this.textures.exists('game_background')) {
      this.load.image('game_background', '/assets/backgrounds/Gemini_Generated_Image_oajmzxoajmzxoajm.png');
    }
  }

  create(data?: MainMenuStartData): void {
    this.cameras.main.roundPixels = true;
    this.levels = listLevels();
    if (this.levels.length === 0) {
      throw new Error('No levels available in level catalog.');
    }

    const requestedLevelId = data?.levelId ?? DEFAULT_LEVEL_ID;
    const requestedLevel = getLevelById(requestedLevelId) ?? getDefaultLevel();
    const requestedIndex = this.levels.findIndex(level => level.id === requestedLevel.id);
    this.selectedLevelIndex = requestedIndex >= 0 ? requestedIndex : 0;

    const { width, height } = this.scale.gameSize;
    this.background = this.add.image(width / 2, height / 2, 'game_background').setDepth(-100);
    this.background.setScrollFactor(0);

    this.titleText = this.add.text(0, 0, 'Mosaik', {
      fontFamily: 'monospace',
      fontSize: '56px',
      fontStyle: 'bold',
      color: '#f6fbff',
      stroke: '#0d1328',
      strokeThickness: 8,
    }).setOrigin(0.5).setDepth(100);

    this.subtitleText = this.add.text(0, 0, 'Daily Memory Puzzle', {
      fontFamily: 'monospace',
      fontSize: '21px',
      color: '#d7e5ff',
      stroke: '#0d1328',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(100);

    this.levelLabelText = this.add.text(0, 0, 'Level', {
      fontFamily: 'monospace',
      fontSize: '19px',
      color: '#f1f6ff',
      stroke: '#0d1328',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(100);

    this.levelCardBg = this.add.rectangle(0, 0, 360, 90, 0x1d2640, 0.94)
      .setDepth(99)
      .setStrokeStyle(2, 0x0d1328, 1);
    this.levelCardText = this.add.text(0, 0, '', {
      fontFamily: 'monospace',
      fontSize: '24px',
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: 320, useAdvancedWrap: true },
    }).setOrigin(0.5).setDepth(100);

    this.difficultyText = this.add.text(0, 0, '', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#d3e0ff',
      stroke: '#0d1328',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(100);

    this.prevButtonBg = this.add.rectangle(0, 0, 56, 42, 0x2a3658, 0.95)
      .setDepth(101)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.prevButtonText = this.add.text(0, 0, '<', {
      fontFamily: 'monospace',
      fontSize: '26px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(102).setInteractive({ useHandCursor: true });
    this.nextButtonBg = this.add.rectangle(0, 0, 56, 42, 0x2a3658, 0.95)
      .setDepth(101)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.nextButtonText = this.add.text(0, 0, '>', {
      fontFamily: 'monospace',
      fontSize: '26px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(102).setInteractive({ useHandCursor: true });

    this.playButtonBg = this.add.rectangle(0, 0, 240, 58, 0x2f6a45, 0.96)
      .setDepth(101)
      .setStrokeStyle(2, 0x123320, 1)
      .setInteractive({ useHandCursor: true });
    this.playButtonText = this.add.text(0, 0, 'Play', {
      fontFamily: 'monospace',
      fontSize: '28px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(102).setInteractive({ useHandCursor: true });

    this.prevButtonBg.on('pointerdown', () => this.changeLevel(-1));
    this.prevButtonText.on('pointerdown', () => this.changeLevel(-1));
    this.nextButtonBg.on('pointerdown', () => this.changeLevel(1));
    this.nextButtonText.on('pointerdown', () => this.changeLevel(1));
    this.playButtonBg.on('pointerdown', () => this.startSelectedLevel());
    this.playButtonText.on('pointerdown', () => this.startSelectedLevel());

    this.updateLevelTexts();
    this.syncNavButtons();
    this.layout(width, height);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.layout(gameSize.width, gameSize.height);
  }

  private handleShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
  }

  private changeLevel(delta: number): void {
    if (this.levels.length <= 1) return;
    const count = this.levels.length;
    this.selectedLevelIndex = ((this.selectedLevelIndex + delta) % count + count) % count;
    this.updateLevelTexts();
  }

  private startSelectedLevel(): void {
    const level = this.levels[this.selectedLevelIndex];
    if (!level) return;
    this.scene.start('GameScene', { levelId: level.id });
  }

  private updateLevelTexts(): void {
    const level = this.levels[this.selectedLevelIndex];
    if (!level) return;
    this.levelCardText.setText(level.name);
    this.difficultyText.setText(`Difficulty: ${level.difficulty.toUpperCase()} (${this.selectedLevelIndex + 1}/${this.levels.length})`);
  }

  private syncNavButtons(): void {
    const canNavigate = this.levels.length > 1;
    const setEnabled = (
      bg: Phaser.GameObjects.Rectangle,
      text: Phaser.GameObjects.Text,
      enabled: boolean,
    ) => {
      if (enabled) {
        bg.setAlpha(1);
        text.setAlpha(1);
        bg.setInteractive({ useHandCursor: true });
        text.setInteractive({ useHandCursor: true });
        return;
      }
      bg.setAlpha(0.76);
      text.setAlpha(0.45);
      bg.disableInteractive();
      text.disableInteractive();
    };

    setEnabled(this.prevButtonBg, this.prevButtonText, canNavigate);
    setEnabled(this.nextButtonBg, this.nextButtonText, canNavigate);
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.layoutBackground(width, height);

    const titleY = Math.round(height * 0.16);
    this.titleText.setPosition(width / 2, titleY);
    this.titleText.setFontSize(`${Phaser.Math.Clamp(Math.round(height * 0.085), 42, 62)}px`);

    this.subtitleText.setPosition(width / 2, titleY + Math.round(height * 0.085));
    this.subtitleText.setFontSize(`${Phaser.Math.Clamp(Math.round(height * 0.034), 16, 24)}px`);

    const cardY = Math.round(height * 0.48);
    const cardWidth = Phaser.Math.Clamp(Math.round(width * 0.72), 280, 460);
    const cardHeight = Phaser.Math.Clamp(Math.round(height * 0.16), 88, 124);
    this.levelLabelText.setPosition(width / 2, cardY - cardHeight / 2 - Math.round(height * 0.06));
    this.levelLabelText.setFontSize(`${Phaser.Math.Clamp(Math.round(height * 0.032), 16, 22)}px`);

    this.levelCardBg.setPosition(width / 2, cardY);
    this.levelCardBg.setSize(cardWidth, cardHeight);
    this.levelCardBg.setDisplaySize(cardWidth, cardHeight);
    this.levelCardText.setPosition(width / 2, cardY);
    this.levelCardText.setWordWrapWidth(Math.round(cardWidth * 0.88), true);
    this.levelCardText.setFontSize(`${Phaser.Math.Clamp(Math.round(cardHeight * 0.3), 20, 30)}px`);

    this.difficultyText.setPosition(width / 2, cardY + cardHeight / 2 + Math.round(height * 0.05));
    this.difficultyText.setFontSize(`${Phaser.Math.Clamp(Math.round(height * 0.026), 14, 20)}px`);

    const navY = cardY;
    const navSize = Phaser.Math.Clamp(Math.round(cardHeight * 0.44), 36, 52);
    const navOffsetX = cardWidth / 2 + Math.round(width * 0.06);
    this.prevButtonBg.setPosition(width / 2 - navOffsetX, navY);
    this.prevButtonBg.setSize(navSize, navSize);
    this.prevButtonBg.setDisplaySize(navSize, navSize);
    this.prevButtonText.setPosition(this.prevButtonBg.x, this.prevButtonBg.y);
    this.prevButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(navSize * 0.62), 20, 30)}px`);

    this.nextButtonBg.setPosition(width / 2 + navOffsetX, navY);
    this.nextButtonBg.setSize(navSize, navSize);
    this.nextButtonBg.setDisplaySize(navSize, navSize);
    this.nextButtonText.setPosition(this.nextButtonBg.x, this.nextButtonBg.y);
    this.nextButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(navSize * 0.62), 20, 30)}px`);

    const playY = Math.round(height * 0.79);
    const playWidth = Phaser.Math.Clamp(Math.round(width * 0.42), 180, 280);
    const playHeight = Phaser.Math.Clamp(Math.round(height * 0.09), 50, 64);
    this.playButtonBg.setPosition(width / 2, playY);
    this.playButtonBg.setSize(playWidth, playHeight);
    this.playButtonBg.setDisplaySize(playWidth, playHeight);
    this.playButtonText.setPosition(width / 2, playY);
    this.playButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(playHeight * 0.48), 22, 34)}px`);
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
