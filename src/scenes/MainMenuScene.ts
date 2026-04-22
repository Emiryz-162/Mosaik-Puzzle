import * as Phaser from 'phaser';
import { DEFAULT_LEVEL_ID, getDefaultLevel, getLevelById, listLevels } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';
import { MAIN_MENU_BACKGROUND_FILENAME } from '../config';

type MainMenuStartData = {
  levelId?: string;
};

type LevelListRowUI = {
  levelIndex: number;
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
};

const LEVEL_GRID_COLUMNS = 5;

export class MainMenuScene extends Phaser.Scene {
  private static readonly MENU_BACKGROUND_KEY = 'main_menu_background';

  private background!: Phaser.GameObjects.Image;
  private titleText!: Phaser.GameObjects.Text;
  private playButtonBg!: Phaser.GameObjects.Rectangle;
  private playButtonText!: Phaser.GameObjects.Text;
  private levelsButtonBg!: Phaser.GameObjects.Rectangle;
  private levelsButtonText!: Phaser.GameObjects.Text;

  private levelPanelOverlay!: Phaser.GameObjects.Rectangle;
  private levelPanel!: Phaser.GameObjects.Container;
  private levelPanelBg!: Phaser.GameObjects.Rectangle;
  private levelPanelTitle!: Phaser.GameObjects.Text;
  private levelPanelCloseBg!: Phaser.GameObjects.Rectangle;
  private levelPanelCloseText!: Phaser.GameObjects.Text;
  private levelListContainer!: Phaser.GameObjects.Container;
  private levelListMaskGraphics!: Phaser.GameObjects.Graphics;
  private levelListRows: LevelListRowUI[] = [];
  private levelListViewport: Phaser.Geom.Rectangle = new Phaser.Geom.Rectangle(0, 0, 1, 1);

  private levels: LevelDefinition[] = [];
  private selectedLevelIndex: number = 0;
  private levelPanelOpen: boolean = false;
  private levelListScrollOffset: number = 0;
  private levelListMaxScroll: number = 0;
  private levelListRowHeight: number = 46;
  private levelListRowGap: number = 8;
  private isLevelListDragging: boolean = false;
  private dragPointerId: number | null = null;
  private lastDragPointerY: number = 0;

  constructor() {
    super({ key: 'MainMenuScene' });
  }

  preload(): void {
    if (!this.textures.exists(MainMenuScene.MENU_BACKGROUND_KEY)) {
      this.load.image(
        MainMenuScene.MENU_BACKGROUND_KEY,
        `/assets/backgrounds/${MAIN_MENU_BACKGROUND_FILENAME}`,
      );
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
    this.background = this.add.image(width / 2, height / 2, MainMenuScene.MENU_BACKGROUND_KEY).setDepth(-100);
    this.background.setScrollFactor(0);

    this.titleText = this.add.text(0, 0, 'Mosaik', {
      fontFamily: 'monospace',
      fontSize: '56px',
      fontStyle: 'bold',
      color: '#f6fbff',
      stroke: '#0d1328',
      strokeThickness: 8,
    }).setOrigin(0.5).setDepth(100);

    this.playButtonBg = this.add.rectangle(0, 0, 240, 58, 0x2f6a45, 0.96)
      .setDepth(101)
      .setStrokeStyle(2, 0x123320, 1)
      .setInteractive({ useHandCursor: true });
    this.playButtonText = this.add.text(0, 0, 'Play', {
      fontFamily: 'monospace',
      fontSize: '28px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(102).setInteractive({ useHandCursor: true });

    this.levelsButtonBg = this.add.rectangle(0, 0, 240, 52, 0x334d81, 0.96)
      .setDepth(101)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.levelsButtonText = this.add.text(0, 0, 'Levels', {
      fontFamily: 'monospace',
      fontSize: '24px',
      color: '#ffffff',
    }).setOrigin(0.5).setDepth(102).setInteractive({ useHandCursor: true });

    this.levelPanelOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.62)
      .setDepth(500)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });

    this.levelPanel = this.add.container(0, 0)
      .setDepth(510)
      .setVisible(false)
      .setAlpha(0)
      .setScale(0.96);

    this.levelPanelBg = this.add.rectangle(0, 0, 420, 500, 0x1a2b4e, 0.98)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive();
    this.levelPanelTitle = this.add.text(0, 0, 'Select Level', {
      fontFamily: 'monospace',
      fontSize: '26px',
      color: '#ffffff',
    }).setOrigin(0.5);

    this.levelPanelCloseBg = this.add.rectangle(0, 0, 88, 34, 0x334d81, 1)
      .setStrokeStyle(2, 0x0d1328, 1)
      .setInteractive({ useHandCursor: true });
    this.levelPanelCloseText = this.add.text(0, 0, 'Close', {
      fontFamily: 'monospace',
      fontSize: '15px',
      color: '#ffffff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.levelPanel.add([
      this.levelPanelBg,
      this.levelPanelTitle,
      this.levelPanelCloseBg,
      this.levelPanelCloseText,
    ]);

    this.levelListContainer = this.add.container(0, 0).setDepth(515).setVisible(false);
    this.levelListMaskGraphics = this.add.graphics().setDepth(514).setVisible(false);
    this.levelListContainer.setMask(this.levelListMaskGraphics.createGeometryMask());

    for (let levelIndex = 0; levelIndex < this.levels.length; levelIndex++) {
      const rowBg = this.add.rectangle(0, 0, 200, 42, 0x1d2640, 0.95)
        .setStrokeStyle(2, 0x0d1328, 1)
        .setInteractive({ useHandCursor: true });
      const rowText = this.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '17px',
        color: '#e3ebff',
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });

      rowBg.on('pointerdown', () => this.handleLevelRowPressed(levelIndex));
      rowText.on('pointerdown', () => this.handleLevelRowPressed(levelIndex));
      this.levelListRows.push({ levelIndex, bg: rowBg, text: rowText });
      this.levelListContainer.add([rowBg, rowText]);
    }

    this.playButtonBg.on('pointerdown', () => this.startSelectedLevel());
    this.playButtonText.on('pointerdown', () => this.startSelectedLevel());
    this.levelsButtonBg.on('pointerdown', () => this.toggleLevelPanel());
    this.levelsButtonText.on('pointerdown', () => this.toggleLevelPanel());
    this.levelPanelOverlay.on('pointerdown', () => this.toggleLevelPanel(false));
    this.levelPanelCloseBg.on('pointerdown', () => this.toggleLevelPanel(false));
    this.levelPanelCloseText.on('pointerdown', () => this.toggleLevelPanel(false));

    this.input.on('wheel', this.handleLevelListWheel, this);
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerUp, this);

    this.updateLevelTexts();
    this.layout(width, height);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.layout(gameSize.width, gameSize.height);
  }

  private handleShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.input.off('wheel', this.handleLevelListWheel, this);
    this.input.off('pointerdown', this.handlePointerDown, this);
    this.input.off('pointermove', this.handlePointerMove, this);
    this.input.off('pointerup', this.handlePointerUp, this);
    this.input.off('pointerupoutside', this.handlePointerUp, this);
    this.tweens.killTweensOf([this.levelPanelOverlay, this.levelPanel]);
  }

  private handleLevelRowPressed(levelIndex: number): void {
    this.selectLevel(levelIndex);
    this.toggleLevelPanel(false);
  }

  private handleLevelListWheel(
    pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
  ): void {
    if (!this.levelPanelOpen) return;
    if (!this.isPointInsideLevelListViewport(pointer.x, pointer.y)) return;
    this.scrollLevelListBy(deltaY * 0.9);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.levelPanelOpen) return;
    if (!this.isPointInsideLevelListViewport(pointer.x, pointer.y)) return;

    this.isLevelListDragging = true;
    this.dragPointerId = pointer.id;
    this.lastDragPointerY = pointer.y;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.isLevelListDragging) return;
    if (this.dragPointerId !== pointer.id) return;

    const dragDelta = pointer.y - this.lastDragPointerY;
    this.lastDragPointerY = pointer.y;
    this.scrollLevelListBy(-dragDelta);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.isLevelListDragging) return;
    if (this.dragPointerId !== null && this.dragPointerId !== pointer.id) return;

    this.isLevelListDragging = false;
    this.dragPointerId = null;
  }

  private selectLevel(levelIndex: number): void {
    if (levelIndex < 0 || levelIndex >= this.levels.length) return;
    this.selectedLevelIndex = levelIndex;
    this.updateLevelTexts();
  }

  private startSelectedLevel(): void {
    const level = this.levels[this.selectedLevelIndex];
    if (!level) return;
    this.scene.start('GameScene', { levelId: level.id });
  }

  private updateLevelTexts(): void {
    this.refreshLevelListRows();
    if (this.levelPanelOpen) {
      this.scrollSelectedLevelIntoView();
    }
  }

  private refreshLevelListRows(): void {
    for (const row of this.levelListRows) {
      const isSelected = row.levelIndex === this.selectedLevelIndex;
      row.text.setText(String(row.levelIndex + 1));

      if (isSelected) {
        row.bg.setFillStyle(0x2f6a45, 0.97);
        row.bg.setStrokeStyle(2, 0x123320, 1);
        row.text.setColor('#ffffff');
        continue;
      }

      row.bg.setFillStyle(0x1d2640, 0.95);
      row.bg.setStrokeStyle(2, 0x0d1328, 1);
      row.text.setColor('#e3ebff');
    }
  }

  private toggleLevelPanel(forceOpen?: boolean): void {
    const targetState = forceOpen ?? !this.levelPanelOpen;
    if (targetState === this.levelPanelOpen) return;

    this.levelPanelOpen = targetState;
    this.isLevelListDragging = false;
    this.dragPointerId = null;
    this.tweens.killTweensOf([this.levelPanelOverlay, this.levelPanel]);

    if (targetState) {
      this.scrollSelectedLevelIntoView();
      this.levelListContainer.setVisible(true);
      this.levelPanelOverlay.setVisible(true).setAlpha(0);
      this.levelPanel.setVisible(true).setAlpha(0).setScale(0.96);

      this.tweens.add({
        targets: this.levelPanelOverlay,
        alpha: 1,
        duration: 140,
        ease: 'Sine.easeOut',
      });
      this.tweens.add({
        targets: this.levelPanel,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 180,
        ease: 'Back.Out',
      });
      return;
    }

    this.tweens.add({
      targets: this.levelPanelOverlay,
      alpha: 0,
      duration: 120,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.levelPanelOpen) this.levelPanelOverlay.setVisible(false);
      },
    });
    this.tweens.add({
      targets: this.levelPanel,
      alpha: 0,
      scaleX: 0.97,
      scaleY: 0.97,
      duration: 120,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.levelPanelOpen) {
          this.levelPanel.setVisible(false);
          this.levelListContainer.setVisible(false);
        }
      },
    });
  }

  private scrollLevelListBy(delta: number): void {
    if (this.levelListMaxScroll <= 0) return;
    this.levelListScrollOffset = Phaser.Math.Clamp(
      this.levelListScrollOffset + delta,
      0,
      this.levelListMaxScroll,
    );
    this.applyLevelListScroll();
  }

  private scrollSelectedLevelIntoView(): void {
    const rowIndex = this.selectedLevelIndex;
    const rowTop = rowIndex * (this.levelListRowHeight + this.levelListRowGap);
    const rowBottom = rowTop + this.levelListRowHeight;
    const viewportHeight = this.levelListViewport.height;

    if (rowTop < this.levelListScrollOffset) {
      this.levelListScrollOffset = rowTop;
    } else if (rowBottom > this.levelListScrollOffset + viewportHeight) {
      this.levelListScrollOffset = rowBottom - viewportHeight;
    }

    this.levelListScrollOffset = Phaser.Math.Clamp(this.levelListScrollOffset, 0, this.levelListMaxScroll);
    this.applyLevelListScroll();
  }

  private applyLevelListScroll(): void {
    this.levelListContainer.y = -this.levelListScrollOffset;
  }

  private isPointInsideLevelListViewport(x: number, y: number): boolean {
    return Phaser.Geom.Rectangle.Contains(this.levelListViewport, x, y);
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.layoutBackground(width, height);

    const titleY = Math.round(height * 0.16);
    this.titleText.setPosition(width / 2, titleY);
    this.titleText.setFontSize(`${Phaser.Math.Clamp(Math.round(height * 0.078), 36, 60)}px`);

    const playY = Math.round(height * 0.34);
    const playWidth = Phaser.Math.Clamp(Math.round(width * 0.42), 180, 280);
    const playHeight = Phaser.Math.Clamp(Math.round(height * 0.082), 46, 62);
    this.playButtonBg.setPosition(width / 2, playY);
    this.playButtonBg.setSize(playWidth, playHeight);
    this.playButtonBg.setDisplaySize(playWidth, playHeight);
    this.playButtonText.setPosition(width / 2, playY);
    this.playButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(playHeight * 0.48), 22, 34)}px`);

    const levelsY = playY + playHeight + Phaser.Math.Clamp(Math.round(height * 0.035), 16, 26);
    const levelsWidth = playWidth;
    const levelsHeight = Phaser.Math.Clamp(Math.round(playHeight * 0.9), 42, 56);
    this.levelsButtonBg.setPosition(width / 2, levelsY);
    this.levelsButtonBg.setSize(levelsWidth, levelsHeight);
    this.levelsButtonBg.setDisplaySize(levelsWidth, levelsHeight);
    this.levelsButtonText.setPosition(width / 2, levelsY);
    this.levelsButtonText.setFontSize(`${Phaser.Math.Clamp(Math.round(levelsHeight * 0.48), 18, 30)}px`);

    this.levelPanelOverlay.setPosition(width / 2, height / 2);
    this.levelPanelOverlay.setSize(width, height);
    this.levelPanelOverlay.setDisplaySize(width, height);

    const panelWidth = Phaser.Math.Clamp(Math.round(width * 0.86), 320, 560);
    const panelHeight = Phaser.Math.Clamp(Math.round(height * 0.8), 320, 700);
    this.levelPanel.setPosition(width / 2, height / 2);
    this.levelPanelBg.setSize(panelWidth, panelHeight);
    this.levelPanelBg.setDisplaySize(panelWidth, panelHeight);

    const titleYInPanel = -panelHeight / 2 + Phaser.Math.Clamp(Math.round(panelHeight * 0.1), 34, 56);
    this.levelPanelTitle.setPosition(0, titleYInPanel);
    this.levelPanelTitle.setFontSize(`${Phaser.Math.Clamp(Math.round(panelHeight * 0.06), 20, 32)}px`);

    const closeWidth = Phaser.Math.Clamp(Math.round(panelWidth * 0.22), 84, 124);
    const closeHeight = Phaser.Math.Clamp(Math.round(panelHeight * 0.08), 32, 48);
    this.levelPanelCloseBg.setSize(closeWidth, closeHeight);
    this.levelPanelCloseBg.setDisplaySize(closeWidth, closeHeight);
    this.levelPanelCloseBg.setPosition(
      panelWidth / 2 - closeWidth / 2 - 14,
      titleYInPanel,
    );
    this.levelPanelCloseText.setPosition(this.levelPanelCloseBg.x, this.levelPanelCloseBg.y);
    this.levelPanelCloseText.setFontSize(`${Phaser.Math.Clamp(Math.round(closeHeight * 0.45), 14, 22)}px`);

    const panelLeft = width / 2 - panelWidth / 2;
    const panelTop = height / 2 - panelHeight / 2;
    const viewportPadX = Phaser.Math.Clamp(Math.round(panelWidth * 0.06), 14, 30);
    const viewportTop = panelTop + Phaser.Math.Clamp(Math.round(panelHeight * 0.17), 66, 102);
    const viewportBottomPad = Phaser.Math.Clamp(Math.round(panelHeight * 0.08), 18, 36);
    const viewportWidth = panelWidth - viewportPadX * 2;
    const viewportHeight = Math.max(120, panelHeight - (viewportTop - panelTop) - viewportBottomPad);
    this.levelListViewport.setTo(panelLeft + viewportPadX, viewportTop, viewportWidth, viewportHeight);

    this.levelListMaskGraphics.clear();
    this.levelListMaskGraphics.fillStyle(0xffffff, 1);
    this.levelListMaskGraphics.fillRect(
      this.levelListViewport.x,
      this.levelListViewport.y,
      this.levelListViewport.width,
      this.levelListViewport.height,
    );

    const gridColumns = LEVEL_GRID_COLUMNS;
    const gridRows = Math.max(1, Math.ceil(this.levelListRows.length / gridColumns));
    const colGap = Phaser.Math.Clamp(Math.round(viewportWidth * 0.03), 6, 14);
    const rowGap = Phaser.Math.Clamp(Math.round(viewportHeight * 0.03), 6, 14);
    const buttonWidthByGrid = Math.floor((viewportWidth - colGap * (gridColumns - 1)) / gridColumns);
    const buttonHeightByGrid = Math.floor((viewportHeight - rowGap * (gridRows - 1)) / gridRows);
    const buttonSize = Math.max(30, Math.min(buttonWidthByGrid, buttonHeightByGrid));
    const gridWidth = buttonSize * gridColumns + colGap * (gridColumns - 1);
    const gridHeight = buttonSize * gridRows + rowGap * (gridRows - 1);
    const gridStartX = Math.round(this.levelListViewport.x + (this.levelListViewport.width - gridWidth) / 2 + buttonSize / 2);
    const gridStartY = Math.round(this.levelListViewport.y + (this.levelListViewport.height - gridHeight) / 2 + buttonSize / 2);
    const rowFontSize = Phaser.Math.Clamp(Math.round(buttonSize * 0.42), 14, 26);
    this.levelListRowHeight = buttonSize;
    this.levelListRowGap = rowGap;

    for (let i = 0; i < this.levelListRows.length; i++) {
      const row = this.levelListRows[i];
      const gridRow = Math.floor(i / gridColumns);
      const gridCol = i % gridColumns;
      const rowX = gridStartX + gridCol * (buttonSize + colGap);
      const rowY = gridStartY + gridRow * (buttonSize + rowGap);
      row.bg.setPosition(rowX, rowY);
      row.bg.setSize(buttonSize, buttonSize);
      row.bg.setDisplaySize(buttonSize, buttonSize);
      row.text.setPosition(rowX, rowY);
      row.text.setFontSize(`${rowFontSize}px`);
    }

    this.levelListMaxScroll = 0;
    this.levelListScrollOffset = 0;
    this.applyLevelListScroll();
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
