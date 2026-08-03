import * as Phaser from 'phaser';
import { DEFAULT_LEVEL_ID, getDefaultLevel, getLevelById, listLevels } from '../levels/catalog';
import { MAIN_MENU_BACKGROUND_FILENAME } from '../config';
import type { LevelDefinition } from '../levels/types';
import {
  computeSequentialUnlockedLevelCount,
  getAllLevelProgress,
  type LevelProgress,
} from '../progress/levelProgress';
import {
  APP_SETTING_ITEMS,
  DEFAULT_APP_SETTINGS,
  persistAppSettings,
  readAppSettings,
  type AppSettingKey,
  type AppSettings,
} from '../settings/appSettings';
import { assetUrl } from '../platform/assetUrl';

type MainMenuStartData = {
  levelId?: string;
};

type MenuButtonVariant = 'primary' | 'secondary' | 'utility';

type MenuButtonUI = {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Rectangle;
  plate: Phaser.GameObjects.Rectangle;
  glaze: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseFill: number;
  baseStroke: number;
  hoverFill: number;
  hoverStroke: number;
};

type PanelButtonUI = {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  baseFill: number;
  baseStroke: number;
  hoverFill: number;
  hoverStroke: number;
};

type LevelListRowUI = {
  levelIndex: number;
  bg: Phaser.GameObjects.Rectangle;
  numberText: Phaser.GameObjects.Text;
  completionDot: Phaser.GameObjects.Arc;
  completionMark: Phaser.GameObjects.Text;
  completed: boolean;
  locked: boolean;
};

type SettingsRowUI = {
  key: AppSettingKey;
  rowBg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  toggleZone: Phaser.GameObjects.Zone;
  toggleTrack: Phaser.GameObjects.Rectangle;
  toggleKnobShadow: Phaser.GameObjects.Arc;
  toggleKnob: Phaser.GameObjects.Arc;
  toggleLeftX: number;
  toggleRightX: number;
};

type IconContentMetrics = {
  frameWidth: number;
  frameHeight: number;
  contentWidth: number;
  contentHeight: number;
  centerOffsetX: number;
  centerOffsetY: number;
};

type MenuTheme = {
  fonts: {
    display: string;
    ui: string;
    brush: string;
  };
  colors: {
    ink900: number;
    ink700: number;
    lacquer: number;
    paper: number;
    paperDeep: number;
    vermillion: number;
    gold: number;
    jade: number;
    indigo: number;
    sakura: number;
  };
  text: {
    light: string;
    muted: string;
    deep: string;
    warm: string;
    accent: string;
  };
};

const readCssVar = (name: string, fallback: string): string => {
  if (typeof window === 'undefined') return fallback;
  const value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
};

const cssHexToNumber = (value: string, fallback: number): number => {
  const normalized = value.trim().replace('#', '');
  if (!/^[\da-fA-F]{6}$/.test(normalized)) return fallback;
  return parseInt(normalized, 16);
};

const buildMenuTheme = (): MenuTheme => {
  const displayFont = readCssVar(
    '--jp-font-display',
    '"Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", "Noto Serif JP", serif',
  );
  const uiFont = readCssVar(
    '--jp-font-ui',
    '"Yu Gothic UI", "Hiragino Kaku Gothic ProN", "Meiryo", "Noto Sans JP", sans-serif',
  );
  const brushFont = readCssVar(
    '--jp-font-brush',
    '"Hiragino Mincho ProN", "Yu Mincho", "MS Mincho", "Noto Serif JP", serif',
  );

  return {
    fonts: {
      display: displayFont,
      ui: uiFont,
      brush: brushFont,
    },
    colors: {
      ink900: cssHexToNumber(readCssVar('--jp-color-ink-900', '#130d0c'), 0x130d0c),
      ink700: cssHexToNumber(readCssVar('--jp-color-ink-700', '#2a1b18'), 0x2a1b18),
      lacquer: cssHexToNumber(readCssVar('--jp-color-lacquer', '#462521'), 0x462521),
      paper: cssHexToNumber(readCssVar('--jp-color-paper', '#f3e7d2'), 0xf3e7d2),
      paperDeep: cssHexToNumber(readCssVar('--jp-color-paper-deep', '#dbc8ac'), 0xdbc8ac),
      vermillion: cssHexToNumber(readCssVar('--jp-color-vermillion', '#9f2f1f'), 0x9f2f1f),
      gold: cssHexToNumber(readCssVar('--jp-color-gold', '#d8b476'), 0xd8b476),
      jade: cssHexToNumber(readCssVar('--jp-color-jade', '#3d6f63'), 0x3d6f63),
      indigo: cssHexToNumber(readCssVar('--jp-color-indigo', '#23384e'), 0x23384e),
      sakura: cssHexToNumber(readCssVar('--jp-color-sakura', '#d8a2a7'), 0xd8a2a7),
    },
    text: {
      light: readCssVar('--jp-text-light', '#f9f1e6'),
      muted: readCssVar('--jp-text-muted', '#d8c6a8'),
      deep: readCssVar('--jp-text-deep', '#352015'),
      warm: readCssVar('--jp-text-warm', '#f2dcb7'),
      accent: readCssVar('--jp-text-accent', '#f3e3c5'),
    },
  };
};

const MENU_AMBIENCE_ASSETS = [
  {
    key: 'menu_ambience_nature_loop',
    path: 'assets/audio/ambience/nature/nature_ambient.wav',
    volume: 0.28,
  },
  {
    key: 'menu_ambience_traditional_loop',
    path: 'assets/audio/ambience/traditional/traditional_ambient.wav',
    volume: 0.27,
  },
  {
    key: 'menu_ambience_masks_loop',
    path: 'assets/audio/ambience/masks/mask-ambient.wav',
    volume: 0.27,
  },
] as const;

type MenuAmbienceAsset = (typeof MENU_AMBIENCE_ASSETS)[number];
const SETTINGS_ICON_ALPHA_BOUNDS_THRESHOLD = 8;

export class MainMenuScene extends Phaser.Scene {
  private static readonly MENU_BACKGROUND_KEY = 'main_menu_background';
  private static readonly SETTINGS_CLOSE_ICON_KEY = 'main_menu_settings_close_icon';
  private static readonly ICON_CONTENT_METRICS_CACHE = new Map<string, IconContentMetrics>();

  private theme!: MenuTheme;
  private levels: LevelDefinition[] = [];
  private selectedLevelIndex: number = 0;
  private unlockedThroughLevel: number = 1;
  private progressByLevelId: Record<string, LevelProgress> = {};
  private menuSettings: AppSettings = { ...DEFAULT_APP_SETTINGS };

  private background!: Phaser.GameObjects.Image;
  private backdropShade!: Phaser.GameObjects.Rectangle;
  private topShade!: Phaser.GameObjects.Rectangle;
  private bottomShade!: Phaser.GameObjects.Rectangle;
  private centerGlow!: Phaser.GameObjects.Ellipse;
  private petals: Phaser.GameObjects.Ellipse[] = [];

  private logoContainer!: Phaser.GameObjects.Container;
  private logoHalo!: Phaser.GameObjects.Ellipse;
  private logoRing!: Phaser.GameObjects.Graphics;
  private logoTitle!: Phaser.GameObjects.Text;
  private logoBaseX: number = 0;
  private logoBaseY: number = 0;
  private logoMotionPhase: number = 0;
  private logoMotionTween?: Phaser.Tweens.Tween;
  private logoRingSpinTween?: Phaser.Tweens.Tween;

  private actionPanel!: Phaser.GameObjects.Container;
  private actionPanelBg!: Phaser.GameObjects.Rectangle;
  private actionPanelBorder!: Phaser.GameObjects.Rectangle;
  private playButton!: MenuButtonUI;
  private levelsButton!: MenuButtonUI;
  private settingsButton!: MenuButtonUI;

  private levelPanelOverlay!: Phaser.GameObjects.Rectangle;
  private levelPanel!: Phaser.GameObjects.Container;
  private levelPanelBg!: Phaser.GameObjects.Rectangle;
  private levelPanelTitle!: Phaser.GameObjects.Text;
  private levelPanelSelectedText!: Phaser.GameObjects.Text;
  private levelListFrame!: Phaser.GameObjects.Rectangle;
  private levelListViewportArea!: Phaser.GameObjects.Rectangle;
  private levelPanelCloseButton!: PanelButtonUI;
  private levelPanelPlayButton!: PanelButtonUI;
  private levelListContainer!: Phaser.GameObjects.Container;
  private levelListScrollbarTrack!: Phaser.GameObjects.Rectangle;
  private levelListScrollbarThumb!: Phaser.GameObjects.Rectangle;
  private levelListRows: LevelListRowUI[] = [];
  private levelListViewport: Phaser.Geom.Rectangle = new Phaser.Geom.Rectangle(0, 0, 1, 1);

  private levelPanelOpen: boolean = false;
  private levelListScrollOffset: number = 0;
  private levelListMaxScroll: number = 0;
  private levelListGridColumns: number = 3;
  private levelListItemHeight: number = 74;
  private levelListItemGap: number = 12;
  private levelListTopPadding: number = 8;
  private isLevelListDragging: boolean = false;
  private dragPointerId: number | null = null;
  private lastDragPointerY: number = 0;
  private levelListContentHeight: number = 0;
  private isLevelScrollbarDragging: boolean = false;
  private scrollbarPointerId: number | null = null;
  private scrollbarDragPointerOffsetY: number = 0;

  private settingsOverlay!: Phaser.GameObjects.Rectangle;
  private settingsPanel!: Phaser.GameObjects.Container;
  private settingsPanelBg!: Phaser.GameObjects.Rectangle;
  private settingsTitle!: Phaser.GameObjects.Text;
  private settingsCloseButtonBg!: Phaser.GameObjects.Arc;
  private settingsCloseButtonRing!: Phaser.GameObjects.Arc;
  private settingsCloseButtonIcon!: Phaser.GameObjects.Image;
  private settingsRows: SettingsRowUI[] = [];
  private settingsPanelOpen: boolean = false;
  private menuAmbienceAsset: MenuAmbienceAsset = MENU_AMBIENCE_ASSETS[0];
  private menuAmbienceSound?: Phaser.Sound.BaseSound;
  private menuAmbienceSoundKey?: string;
  private pendingMenuAmbienceLoadKey?: string;

  constructor() {
    super({ key: 'MainMenuScene' });
  }

  preload(): void {
    if (!this.textures.exists(MainMenuScene.MENU_BACKGROUND_KEY)) {
      this.load.image(
        MainMenuScene.MENU_BACKGROUND_KEY,
        assetUrl(`assets/backgrounds/${MAIN_MENU_BACKGROUND_FILENAME}`),
      );
    }
    if (!this.textures.exists(MainMenuScene.SETTINGS_CLOSE_ICON_KEY)) {
      this.load.svg(MainMenuScene.SETTINGS_CLOSE_ICON_KEY, assetUrl('assets/icons/close.svg'), { width: 512, height: 512 });
    }
  }

  create(data?: MainMenuStartData): void {
    this.cameras.main.roundPixels = false;
    // Scene instances are reused across start/stop cycles in Phaser.
    // Clear object caches so we never touch references destroyed in a previous run.
    this.petals = [];
    this.levelListRows = [];
    this.settingsRows = [];
    this.levelPanelOpen = false;
    this.settingsPanelOpen = false;
    this.levelListScrollOffset = 0;
    this.levelListMaxScroll = 0;
    this.levelListContentHeight = 0;
    this.isLevelListDragging = false;
    this.dragPointerId = null;
    this.lastDragPointerY = 0;
    this.isLevelScrollbarDragging = false;
    this.scrollbarPointerId = null;
    this.scrollbarDragPointerOffsetY = 0;

    this.theme = buildMenuTheme();
    this.levels = listLevels();
    if (this.levels.length === 0) {
      throw new Error('No levels available in level catalog.');
    }

    const requestedLevelId = data?.levelId ?? DEFAULT_LEVEL_ID;
    const requestedLevel = getLevelById(requestedLevelId) ?? getDefaultLevel();
    const requestedIndex = this.levels.findIndex(level => level.id === requestedLevel.id);
    this.selectedLevelIndex = requestedIndex >= 0 ? requestedIndex : 0;

    this.progressByLevelId = getAllLevelProgress();
    this.menuSettings = readAppSettings();
    this.menuAmbienceAsset = this.pickRandomMenuAmbienceAsset();

    this.createBackdropLayer();
    this.createLogoLayer();
    this.createActionPanel();
    this.createLevelPanel();
    this.createSettingsPanel();

    this.input.on('wheel', this.handleLevelListWheel, this);
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerUp, this);

    const { width, height } = this.scale.gameSize;
    this.updateLevelTexts();
    this.refreshSettingsRows();
    this.layout(width, height);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.on(Phaser.Scenes.Events.RESUME, this.handleResume, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    this.syncMenuAmbienceState();

    this.playAmbientMotion();
  }

  private createBackdropLayer(): void {
    const { width, height } = this.scale.gameSize;
    this.background = this.add.image(width / 2, height / 2, MainMenuScene.MENU_BACKGROUND_KEY).setDepth(-120);
    this.background.setScrollFactor(0);

    this.backdropShade = this.add.rectangle(
      width / 2,
      height / 2,
      width,
      height,
      this.theme.colors.ink900,
      0.44,
    ).setDepth(-118);

    this.topShade = this.add.rectangle(width / 2, 0, width, Math.max(1, Math.round(height * 0.44)), this.theme.colors.ink900, 0.64)
      .setOrigin(0.5, 0)
      .setDepth(-116)
      .setVisible(false);
    this.bottomShade = this.add.rectangle(width / 2, height, width, Math.max(1, Math.round(height * 0.42)), this.theme.colors.ink900, 0.82)
      .setOrigin(0.5, 1)
      .setDepth(-116)
      .setVisible(false);
    this.centerGlow = this.add.ellipse(
      width * 0.5,
      height * 0.7,
      Math.max(220, Math.round(width * 0.45)),
      Math.max(180, Math.round(height * 0.24)),
      this.theme.colors.gold,
      0.17,
    ).setDepth(-115);

    const petalCount = 34;
    for (let i = 0; i < petalCount; i++) {
      const petal = this.add.ellipse(0, 0, 10, 6, this.theme.colors.sakura, Phaser.Math.FloatBetween(0.2, 0.48))
        .setDepth(-112)
        .setScale(Phaser.Math.FloatBetween(0.8, 1.3));
      this.petals.push(petal);
      this.resetPetal(petal, true);
    }
  }

  private createLogoLayer(): void {
    this.logoContainer = this.add.container(0, 0).setDepth(140);
    this.logoHalo = this.add.ellipse(0, 0, 260, 140, this.theme.colors.gold, 0.14);
    this.logoRing = this.add.graphics();
    this.logoTitle = this.add.text(0, -6, 'MOSAIK', {
      fontFamily: this.theme.fonts.display,
      fontSize: '66px',
      fontStyle: 'bold',
      color: this.theme.text.light,
      stroke: '#100a09',
      strokeThickness: 9,
      shadow: {
        offsetX: 0,
        offsetY: 3,
        color: '#000000',
        blur: 6,
        fill: true,
      },
    }).setOrigin(0.5);

    this.logoContainer.add([
      this.logoHalo,
      this.logoRing,
      this.logoTitle,
    ]);
  }

  private createActionPanel(): void {
    this.actionPanel = this.add.container(0, 0).setDepth(160);
    this.actionPanelBg = this.add.rectangle(0, 0, 420, 380, this.theme.colors.ink700, 0.78)
      .setStrokeStyle(2, this.theme.colors.gold, 0.55);
    this.actionPanelBorder = this.add.rectangle(0, 0, 414, 374, this.theme.colors.ink700, 0)
      .setStrokeStyle(1, this.theme.colors.paper, 0.26);

    this.playButton = this.createMenuButton(
      'Play',
      'primary',
      () => this.startSelectedLevel(),
    );
    this.levelsButton = this.createMenuButton(
      'Levels',
      'secondary',
      () => {
        const selected = this.levels[this.selectedLevelIndex];
        this.scene.launch('LevelSelectScene', {
          levelId: selected?.id ?? DEFAULT_LEVEL_ID,
          resumeMenuOnClose: true,
        });
        this.scene.pause();
      },
    );
    this.settingsButton = this.createMenuButton(
      'Settings',
      'utility',
      () => this.toggleSettingsPanel(true),
    );

    this.actionPanel.add([
      this.actionPanelBg,
      this.actionPanelBorder,
      this.playButton.container,
      this.levelsButton.container,
      this.settingsButton.container,
    ]);
  }

  private createLevelPanel(): void {
    this.levelPanelOverlay = this.add.rectangle(0, 0, 10, 10, this.theme.colors.ink900, 0.72)
      .setDepth(500)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });

    this.levelPanel = this.add.container(0, 0)
      .setDepth(510)
      .setVisible(false)
      .setAlpha(0)
      .setScale(0.97);

    this.levelPanelBg = this.add.rectangle(0, 0, 640, 620, this.theme.colors.ink700, 0.96)
      .setStrokeStyle(2, this.theme.colors.gold, 0.82)
      .setInteractive();
    this.levelPanelTitle = this.add.text(0, -248, 'Level Select', {
      fontFamily: this.theme.fonts.display,
      fontSize: '44px',
      color: this.theme.text.light,
      stroke: '#130d0c',
      strokeThickness: 5,
    }).setOrigin(0.5);
    this.levelPanelSelectedText = this.add.text(0, -206, '', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '20px',
      color: this.theme.text.muted,
      align: 'center',
    }).setOrigin(0.5);
    this.levelListFrame = this.add.rectangle(0, 36, 460, 420, this.theme.colors.ink900, 0.38)
      .setStrokeStyle(2, this.theme.colors.gold, 0.58);
    this.levelListViewportArea = this.add.rectangle(0, 36, 380, 360, this.theme.colors.ink900, 0.22)
      .setStrokeStyle(1, this.theme.colors.gold, 0.35);

    this.levelPanelCloseButton = this.createPanelButton(
      'Close',
      this.theme.colors.indigo,
      this.theme.colors.paperDeep,
      this.theme.colors.jade,
      this.theme.colors.gold,
      () => this.toggleLevelPanel(false),
    );
    this.levelPanelPlayButton = this.createPanelButton(
      'Play Level',
      this.theme.colors.vermillion,
      this.theme.colors.gold,
      this.theme.colors.lacquer,
      this.theme.colors.gold,
      () => this.startSelectedLevel(),
    );
    this.levelListScrollbarTrack = this.add.rectangle(0, 36, 12, 320, this.theme.colors.ink900, 0.56)
      .setStrokeStyle(1, this.theme.colors.gold, 0.45)
      .setInteractive({ useHandCursor: true });
    this.levelListScrollbarThumb = this.add.rectangle(0, 0, 10, 64, this.theme.colors.paperDeep, 0.98)
      .setStrokeStyle(1, this.theme.colors.gold, 0.9)
      .setInteractive({ useHandCursor: true });

    this.levelListScrollbarTrack.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.levelPanelOpen || this.levelListMaxScroll <= 0) return;
      if (this.isPointInsideScrollbarThumb(pointer.x, pointer.y)) return;
      this.scrollLevelListToScrollbarPointer(pointer.y, false);
    });
    this.levelListScrollbarThumb.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.levelPanelOpen || this.levelListMaxScroll <= 0) return;
      this.isLevelScrollbarDragging = true;
      this.scrollbarPointerId = pointer.id;
      const thumbWorldY = this.levelPanel.y + this.levelListScrollbarThumb.y;
      this.scrollbarDragPointerOffsetY = pointer.y - thumbWorldY;
    });

    this.levelPanel.add([
      this.levelPanelBg,
      this.levelPanelTitle,
      this.levelPanelSelectedText,
      this.levelListFrame,
      this.levelListViewportArea,
      this.levelListScrollbarTrack,
      this.levelListScrollbarThumb,
      this.levelPanelCloseButton.bg,
      this.levelPanelCloseButton.text,
      this.levelPanelPlayButton.bg,
      this.levelPanelPlayButton.text,
    ]);

    this.levelListContainer = this.add.container(0, 0).setDepth(515).setVisible(false);

    for (let levelIndex = 0; levelIndex < this.levels.length; levelIndex++) {
      const rowBg = this.add.rectangle(0, 0, 96, 64, this.theme.colors.paperDeep, 0.94)
        .setStrokeStyle(2, this.theme.colors.gold, 0.62)
        .setInteractive({ useHandCursor: true });
      const numberText = this.add.text(0, 0, String(levelIndex + 1).padStart(2, '0'), {
        fontFamily: this.theme.fonts.display,
        fontSize: '28px',
        color: this.theme.text.deep,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const completionDot = this.add.circle(0, 0, 8, this.theme.colors.jade, 0.88);
      const completionMark = this.add.text(0, 0, 'v', {
        fontFamily: this.theme.fonts.ui,
        fontSize: '12px',
        color: this.theme.text.accent,
        fontStyle: 'bold',
      }).setOrigin(0.5);

      const onRowPress = (pointer: Phaser.Input.Pointer): void => {
        if (pointer.getDistance() > 14) return;
        this.handleLevelRowPressed(levelIndex);
      };
      rowBg.on('pointerup', onRowPress);
      numberText.on('pointerup', onRowPress);

      const row: LevelListRowUI = {
        levelIndex,
        bg: rowBg,
        numberText,
        completionDot,
        completionMark,
        completed: false,
        locked: false,
      };

      this.levelListRows.push(row);
      this.levelListContainer.add([
        rowBg,
        numberText,
        completionDot,
        completionMark,
      ]);
    }

    this.levelPanelOverlay.on('pointerdown', () => {
      this.toggleLevelPanel(false);
    });
  }

  private createSettingsPanel(): void {
    this.settingsOverlay = this.add.rectangle(0, 0, 10, 10, this.theme.colors.ink900, 0.72)
      .setDepth(520)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.settingsOverlay.on('pointerdown', () => {
      this.toggleSettingsPanel(false);
    });

    this.settingsPanel = this.add.container(0, 0).setDepth(530).setVisible(false).setAlpha(0).setScale(0.97);
    this.settingsPanelBg = this.add.rectangle(0, 0, 560, 470, this.theme.colors.ink700, 0.96)
      .setStrokeStyle(2, this.theme.colors.gold, 0.8)
      .setInteractive();
    this.settingsTitle = this.add.text(0, -168, 'Settings', {
      fontFamily: this.theme.fonts.display,
      fontSize: '40px',
      fontStyle: 'bold',
      color: this.theme.text.light,
      stroke: '#130d0c',
      strokeThickness: 2,
    }).setOrigin(0.5);

    this.settingsCloseButtonRing = this.add.circle(0, 0, 26, this.theme.colors.gold, 0)
      .setStrokeStyle(1, this.theme.colors.gold, 0.28);
    this.settingsCloseButtonBg = this.add.circle(0, 0, 22, 0x291b18, 0.96)
      .setStrokeStyle(2, this.theme.colors.gold, 0.92)
      .setInteractive({ useHandCursor: true });
    this.settingsCloseButtonIcon = this.add.image(0, 0, MainMenuScene.SETTINGS_CLOSE_ICON_KEY)
      .setOrigin(0.5)
      .setAlpha(0.95);

    const applySettingsCloseHover = (hovered: boolean): void => {
      this.settingsCloseButtonBg.setFillStyle(
        0x291b18,
        hovered ? 1 : 0.96,
      );
      this.settingsCloseButtonBg.setStrokeStyle(
        2,
        this.theme.colors.gold,
        hovered ? 1 : 0.92,
      );
      this.settingsCloseButtonRing.setStrokeStyle(1, this.theme.colors.gold, hovered ? 0.56 : 0.28);
      this.settingsCloseButtonIcon.setAlpha(hovered ? 1 : 0.95);
    };
    this.settingsCloseButtonBg.on('pointerover', () => applySettingsCloseHover(true));
    this.settingsCloseButtonBg.on('pointerout', () => applySettingsCloseHover(false));
    this.settingsCloseButtonBg.on('pointerdown', () => {
      this.toggleSettingsPanel(false);
    });

    this.settingsPanel.add([
      this.settingsPanelBg,
      this.settingsTitle,
      this.settingsCloseButtonRing,
      this.settingsCloseButtonBg,
      this.settingsCloseButtonIcon,
    ]);

    this.settingsRows = APP_SETTING_ITEMS.map(setting =>
      this.createSettingsRow(setting.key, setting.label),
    );
  }

  private createMenuButton(
    labelText: string,
    variant: MenuButtonVariant,
    onPress: () => void,
  ): MenuButtonUI {
    const palette = this.getMenuButtonPalette(variant);
    const container = this.add.container(0, 0);
    const shadow = this.add.rectangle(4, 6, 320, 72, this.theme.colors.ink900, 0.36).setOrigin(0.5);
    const plate = this.add.rectangle(0, 0, 320, 72, palette.baseFill, 0.96)
      .setStrokeStyle(2, palette.baseStroke, 1)
      .setInteractive({ useHandCursor: true });
    const glaze = this.add.rectangle(0, -18, 304, 24, this.theme.colors.paper, 0.12);
    const label = this.add.text(0, 0, labelText, {
      fontFamily: this.theme.fonts.display,
      fontSize: '30px',
      fontStyle: 'bold',
      color: this.theme.text.light,
      stroke: '#130d0c',
      strokeThickness: 2,
      letterSpacing: 0.6,
    }).setOrigin(0.5);

    const button: MenuButtonUI = {
      container,
      shadow,
      plate,
      glaze,
      label,
      baseFill: palette.baseFill,
      baseStroke: palette.baseStroke,
      hoverFill: palette.hoverFill,
      hoverStroke: palette.hoverStroke,
    };

    plate.on('pointerover', () => this.setMenuButtonHover(button, true));
    plate.on('pointerout', () => this.setMenuButtonHover(button, false));
    plate.on('pointerdown', () => {
      this.tweens.add({
        targets: button.container,
        scaleX: 0.98,
        scaleY: 0.98,
        duration: 70,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
      onPress();
    });

    container.add([shadow, plate, glaze, label]);
    return button;
  }

  private createPanelButton(
    labelText: string,
    baseFill: number,
    baseStroke: number,
    hoverFill: number,
    hoverStroke: number,
    onPress: () => void,
  ): PanelButtonUI {
    const bg = this.add.rectangle(0, 0, 120, 44, baseFill, 0.96)
      .setStrokeStyle(2, baseStroke, 1)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(0, 0, labelText, {
      fontFamily: this.theme.fonts.ui,
      fontSize: '18px',
      color: this.theme.text.light,
      fontStyle: 'bold',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    const button: PanelButtonUI = {
      bg,
      text,
      baseFill,
      baseStroke,
      hoverFill,
      hoverStroke,
    };

    const applyHover = (hovered: boolean): void => {
      if (hovered) {
        bg.setFillStyle(button.hoverFill, 0.98);
        bg.setStrokeStyle(2, button.hoverStroke, 1);
        return;
      }
      bg.setFillStyle(button.baseFill, 0.96);
      bg.setStrokeStyle(2, button.baseStroke, 1);
    };

    bg.on('pointerover', () => applyHover(true));
    bg.on('pointerout', () => applyHover(false));
    bg.on('pointerdown', () => {
      onPress();
    });
    text.on('pointerdown', () => {
      onPress();
    });
    return button;
  }

  private createSettingsRow(key: AppSettingKey, labelText: string): SettingsRowUI {
    const rowBg = this.add.rectangle(0, 0, 320, 72, this.theme.colors.ink900, 0.36)
      .setStrokeStyle(1, this.theme.colors.gold, 0.42)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(0, 0, labelText, {
      fontFamily: this.theme.fonts.display,
      fontSize: '24px',
      color: this.theme.text.light,
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    const toggleZone = this.add.zone(0, 0, 96, 46).setInteractive({ useHandCursor: true });
    const toggleTrack = this.add.rectangle(0, 0, 66, 28, 0x291b18, 0.98)
      .setStrokeStyle(1, this.theme.colors.gold, 0.92);
    const toggleKnobShadow = this.add.circle(0, 0, 10, this.theme.colors.ink900, 0.34);
    const toggleKnob = this.add.circle(0, 0, 9, this.theme.colors.vermillion, 0.98);

    const onPress = (): void => {
      this.toggleMenuSetting(key);
    };
    rowBg.on('pointerdown', onPress);
    label.setInteractive({ useHandCursor: true }).on('pointerdown', onPress);
    toggleZone.on('pointerdown', onPress);

    this.settingsPanel.add([
      rowBg,
      label,
      toggleTrack,
      toggleKnobShadow,
      toggleKnob,
      toggleZone,
    ]);

    return {
      key,
      rowBg,
      label,
      toggleZone,
      toggleTrack,
      toggleKnobShadow,
      toggleKnob,
      toggleLeftX: 0,
      toggleRightX: 0,
    };
  }

  private getMenuButtonPalette(variant: MenuButtonVariant): {
    baseFill: number;
    baseStroke: number;
    hoverFill: number;
    hoverStroke: number;
  } {
    if (variant === 'primary') {
      return {
        baseFill: this.theme.colors.vermillion,
        baseStroke: this.theme.colors.gold,
        hoverFill: this.theme.colors.lacquer,
        hoverStroke: this.theme.colors.gold,
      };
    }

    if (variant === 'secondary') {
      return {
        baseFill: this.theme.colors.indigo,
        baseStroke: this.theme.colors.paperDeep,
        hoverFill: this.theme.colors.jade,
        hoverStroke: this.theme.colors.gold,
      };
    }

    return {
      baseFill: this.theme.colors.ink700,
      baseStroke: this.theme.colors.paperDeep,
      hoverFill: this.theme.colors.jade,
      hoverStroke: this.theme.colors.gold,
    };
  }

  private setMenuButtonHover(button: MenuButtonUI, hovered: boolean): void {
    this.tweens.killTweensOf(button.container);
    if (hovered) {
      button.plate.setFillStyle(button.hoverFill, 0.98);
      button.plate.setStrokeStyle(2, button.hoverStroke, 1);
      this.tweens.add({
        targets: button.container,
        scaleX: 1.015,
        scaleY: 1.015,
        duration: 120,
        ease: 'Sine.easeOut',
      });
      return;
    }

    button.plate.setFillStyle(button.baseFill, 0.96);
    button.plate.setStrokeStyle(2, button.baseStroke, 1);
    this.tweens.add({
      targets: button.container,
      scaleX: 1,
      scaleY: 1,
      duration: 120,
      ease: 'Sine.easeOut',
    });
  }

  private resizeMenuButton(
    button: MenuButtonUI,
    width: number,
    height: number,
    labelFontSize: number,
  ): void {
    button.shadow.setSize(width, height);
    button.shadow.setDisplaySize(width, height);
    button.plate.setSize(width, height);
    button.plate.setDisplaySize(width, height);
    button.glaze.setSize(width - 12, Math.max(14, Math.round(height * 0.34)));
    button.glaze.setDisplaySize(width - 12, Math.max(14, Math.round(height * 0.34)));
    button.glaze.setPosition(0, -Math.round(height * 0.25));

    button.label.setPosition(0, 0);
    button.label.setFontSize(`${labelFontSize}px`);
  }

  private refreshSettingsRows(animateKnob: boolean = false, animatedKey?: AppSettingKey): void {
    for (const row of this.settingsRows) {
      const enabled = this.menuSettings[row.key];
      const shouldAnimate = animateKnob && row.key === animatedKey;
      const knobFill = enabled ? 0x4ecf6f : 0x9f2f1f;
      const trackFill = enabled ? 0x2f3e28 : 0x291b18;
      const targetX = enabled ? row.toggleRightX : row.toggleLeftX;

      row.toggleTrack.setFillStyle(trackFill, 0.98);
      row.toggleKnob.setFillStyle(knobFill, 0.98);
      row.toggleKnobShadow.setAlpha(enabled ? 0.42 : 0.33);

      if (shouldAnimate) {
        this.tweens.killTweensOf([row.toggleKnob, row.toggleKnobShadow]);
        this.tweens.add({
          targets: [row.toggleKnob, row.toggleKnobShadow],
          x: targetX,
          duration: 130,
          ease: 'Sine.easeInOut',
        });
        this.tweens.add({
          targets: [row.toggleKnob, row.toggleKnobShadow],
          scaleX: 1.08,
          scaleY: 1.08,
          duration: 85,
          yoyo: true,
          ease: 'Sine.easeInOut',
        });
      } else {
        row.toggleKnob.setX(targetX);
        row.toggleKnobShadow.setX(targetX + 1);
        row.toggleKnob.setScale(1);
        row.toggleKnobShadow.setScale(1);
      }
    }
  }

  private toggleMenuSetting(key: AppSettingKey): void {
    this.menuSettings[key] = !this.menuSettings[key];
    persistAppSettings(this.menuSettings);
    this.refreshSettingsRows(true, key);

    if (key === 'music') {
      this.syncMenuAmbienceState();
    }

    if (key === 'zenParticles' || key === 'cinematicMotion') {
      this.playAmbientMotion();
    }
  }

  private pickRandomMenuAmbienceAsset(): MenuAmbienceAsset {
    const randomIndex = Phaser.Math.Between(0, MENU_AMBIENCE_ASSETS.length - 1);
    return MENU_AMBIENCE_ASSETS[randomIndex];
  }

  private syncMenuAmbienceState(): void {
    if (!this.menuSettings.music) {
      this.pendingMenuAmbienceLoadKey = undefined;
      this.stopMenuAmbience();
      return;
    }

    const ambienceAsset = this.menuAmbienceAsset;
    if (!this.cache.audio.exists(ambienceAsset.key)) {
      if (this.pendingMenuAmbienceLoadKey === ambienceAsset.key) {
        return;
      }

      this.pendingMenuAmbienceLoadKey = ambienceAsset.key;
      this.load.audio(ambienceAsset.key, assetUrl(ambienceAsset.path));
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        if (this.pendingMenuAmbienceLoadKey === ambienceAsset.key) {
          this.pendingMenuAmbienceLoadKey = undefined;
        }
        this.syncMenuAmbienceState();
      });
      if (!this.load.isLoading()) {
        this.load.start();
      }
      return;
    }
    this.pendingMenuAmbienceLoadKey = undefined;

    if (this.menuAmbienceSound && this.menuAmbienceSoundKey === ambienceAsset.key) {
      if (!this.menuAmbienceSound.isPlaying) {
        this.menuAmbienceSound.play({ loop: true, volume: ambienceAsset.volume });
      }
      return;
    }

    this.stopMenuAmbience();
    const ambienceSound = this.sound.add(ambienceAsset.key, {
      loop: true,
      volume: ambienceAsset.volume,
    });
    ambienceSound.play();
    this.menuAmbienceSound = ambienceSound;
    this.menuAmbienceSoundKey = ambienceAsset.key;
  }

  private stopMenuAmbience(): void {
    if (!this.menuAmbienceSound) {
      this.menuAmbienceSoundKey = undefined;
      return;
    }

    this.menuAmbienceSound.stop();
    this.menuAmbienceSound.destroy();
    this.menuAmbienceSound = undefined;
    this.menuAmbienceSoundKey = undefined;
  }

  private applyLogoMotion(phase: number): void {
    const uiScale = this.getUiScale();
    const amplitude = Math.max(2, Math.round(6 * uiScale));
    const driftX = Math.sin(phase * 0.62) * amplitude * 0.22;
    const driftY = Math.sin(phase) * amplitude;

    this.logoContainer.setPosition(this.logoBaseX + driftX, this.logoBaseY + driftY);
    this.logoHalo.setAlpha(0.12 + ((Math.sin(phase + Math.PI / 2) + 1) * 0.04));
    this.centerGlow.setAlpha(0.06 + ((Math.sin(phase - Math.PI / 3) + 1) * 0.018));
  }

  private playAmbientMotion(): void {
    this.logoMotionTween?.remove();
    this.logoRingSpinTween?.remove();
    this.logoMotionTween = undefined;
    this.logoRingSpinTween = undefined;
    this.tweens.killTweensOf([this.logoContainer, this.logoRing, this.logoHalo, this.centerGlow, ...this.petals]);

    if (this.menuSettings.cinematicMotion) {
      this.logoMotionTween = this.tweens.addCounter({
        from: this.logoMotionPhase,
        to: this.logoMotionPhase + Math.PI * 2,
        duration: 5200,
        ease: 'Linear',
        repeat: -1,
        onUpdate: tween => {
          this.logoMotionPhase = Number(tween.getValue() ?? this.logoMotionPhase);
          this.applyLogoMotion(this.logoMotionPhase);
        },
      });
      this.logoRingSpinTween = this.tweens.add({
        targets: this.logoRing,
        angle: '+=360',
        duration: 22000,
        ease: 'Linear',
        repeat: -1,
      });
    } else {
      this.logoMotionPhase = 0;
      this.logoContainer.setPosition(this.logoBaseX, this.logoBaseY);
      this.logoHalo.setAlpha(0.14);
      this.centerGlow.setAlpha(0.08);
    }

    for (const petal of this.petals) {
      petal.setVisible(this.menuSettings.zenParticles);
      if (!this.menuSettings.zenParticles) continue;
      this.resetPetal(petal, true);
      this.animatePetal(petal);
    }
  }

  private animatePetal(petal: Phaser.GameObjects.Ellipse): void {
    const { height } = this.scale.gameSize;
    const fallDuration = Phaser.Math.Between(9000, 14000);
    const driftDistance = Phaser.Math.Between(-140, 140);

    this.tweens.add({
      targets: petal,
      y: height + Phaser.Math.Between(40, 90),
      x: petal.x + driftDistance,
      angle: petal.angle + Phaser.Math.Between(-180, 180),
      duration: fallDuration,
      ease: 'Sine.easeInOut',
      repeat: -1,
      onRepeat: () => this.resetPetal(petal, false),
    });
  }

  private resetPetal(petal: Phaser.GameObjects.Ellipse, firstSpawn: boolean): void {
    const { width, height } = this.scale.gameSize;
    const spawnY = firstSpawn
      ? Phaser.Math.Between(-Math.round(height * 0.6), Math.round(height * 0.8))
      : Phaser.Math.Between(-220, -40);
    petal.setPosition(
      Phaser.Math.Between(-60, Math.round(width + 60)),
      spawnY,
    );
    petal.setAlpha(Phaser.Math.FloatBetween(0.2, 0.5));
    petal.setScale(Phaser.Math.FloatBetween(0.75, 1.35));
    petal.setAngle(Phaser.Math.Between(-30, 30));
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.layout(gameSize.width, gameSize.height);
  }

  private handleShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.off(Phaser.Scenes.Events.RESUME, this.handleResume, this);
    this.input.off('wheel', this.handleLevelListWheel, this);
    this.input.off('pointerdown', this.handlePointerDown, this);
    this.input.off('pointermove', this.handlePointerMove, this);
    this.input.off('pointerup', this.handlePointerUp, this);
    this.input.off('pointerupoutside', this.handlePointerUp, this);
    this.logoMotionTween?.remove();
    this.logoRingSpinTween?.remove();
    this.logoMotionTween = undefined;
    this.logoRingSpinTween = undefined;
    this.tweens.killTweensOf([
      this.logoContainer,
      this.logoRing,
      this.logoHalo,
      this.centerGlow,
      ...this.petals,
      this.levelPanelOverlay,
      this.levelPanel,
      this.settingsOverlay,
      this.settingsPanel,
    ]);
    this.pendingMenuAmbienceLoadKey = undefined;
    this.stopMenuAmbience();
  }

  private handleResume(_sys: Phaser.Scenes.Systems, data?: MainMenuStartData): void {
    if (data?.levelId) {
      const requestedLevel = getLevelById(data.levelId);
      const requestedIndex = requestedLevel
        ? this.levels.findIndex(level => level.id === requestedLevel.id)
        : -1;
      if (requestedIndex >= 0 && !this.isLevelLocked(requestedIndex)) {
        this.selectedLevelIndex = requestedIndex;
      }
    }

    this.updateLevelTexts();
    this.syncMenuAmbienceState();
  }

  private handleLevelRowPressed(levelIndex: number): void {
    this.selectLevel(levelIndex);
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
    if (this.isPointInsideLevelScrollbar(pointer.x, pointer.y)) return;
    if (!this.isPointInsideLevelListViewport(pointer.x, pointer.y)) return;

    this.isLevelListDragging = true;
    this.dragPointerId = pointer.id;
    this.lastDragPointerY = pointer.y;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isLevelScrollbarDragging && this.scrollbarPointerId === pointer.id) {
      this.scrollLevelListToScrollbarPointer(pointer.y, true);
      return;
    }

    if (!this.isLevelListDragging) return;
    if (this.dragPointerId !== pointer.id) return;

    const dragDelta = pointer.y - this.lastDragPointerY;
    this.lastDragPointerY = pointer.y;
    this.scrollLevelListBy(-dragDelta);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.isLevelScrollbarDragging && (this.scrollbarPointerId === null || this.scrollbarPointerId === pointer.id)) {
      this.isLevelScrollbarDragging = false;
      this.scrollbarPointerId = null;
      this.scrollbarDragPointerOffsetY = 0;
    }
    if (!this.isLevelListDragging) return;
    if (this.dragPointerId !== null && this.dragPointerId !== pointer.id) return;

    this.isLevelListDragging = false;
    this.dragPointerId = null;
  }

  private selectLevel(levelIndex: number): void {
    if (levelIndex < 0 || levelIndex >= this.levels.length) return;
    if (this.isLevelLocked(levelIndex)) return;
    this.selectedLevelIndex = levelIndex;
    this.updateLevelTexts();
  }

  private startSelectedLevel(): void {
    const level = this.levels[this.selectedLevelIndex];
    if (!level) return;
    if (this.isLevelLocked(this.selectedLevelIndex)) return;
    this.scene.start('GameScene', { levelId: level.id });
  }

  private updateLevelTexts(): void {
    this.progressByLevelId = getAllLevelProgress();
    this.unlockedThroughLevel = computeSequentialUnlockedLevelCount(
      this.levels.map(level => level.id),
      this.progressByLevelId,
    );
    if (this.selectedLevelIndex + 1 > this.unlockedThroughLevel) {
      this.selectedLevelIndex = Math.max(0, this.unlockedThroughLevel - 1);
    }
    this.updateSelectedLevelText();
    this.refreshLevelListRows();
    if (this.levelPanelOpen) {
      this.scrollSelectedLevelIntoView();
    }
  }

  private updateSelectedLevelText(): void {
    if (!this.levels[this.selectedLevelIndex]) return;
    this.levelPanelSelectedText.setText(
      `Selected Level: ${String(this.selectedLevelIndex + 1).padStart(2, '0')}`,
    );
  }

  private refreshLevelListRows(): void {
    for (const row of this.levelListRows) {
      const level = this.levels[row.levelIndex];
      if (!level) continue;

      const progress = this.progressByLevelId[level.id];
      const isSelected = row.levelIndex === this.selectedLevelIndex;
      const isLocked = this.isLevelLocked(row.levelIndex);
      row.completed = progress?.completed === true;
      row.locked = isLocked;
      row.numberText.setText(String(row.levelIndex + 1).padStart(2, '0'));

      if (isSelected && !isLocked) {
        row.bg.setFillStyle(this.theme.colors.vermillion, 0.96);
        row.bg.setStrokeStyle(3, this.theme.colors.gold, 1);
        row.numberText.setColor(this.theme.text.light);
      } else if (isLocked) {
        row.bg.setFillStyle(this.theme.colors.ink900, 0.84);
        row.bg.setStrokeStyle(2, this.theme.colors.ink700, 0.76);
        row.numberText.setColor(this.theme.text.muted);
      } else {
        row.bg.setFillStyle(this.theme.colors.paperDeep, progress?.completed ? 0.98 : 0.9);
        row.bg.setStrokeStyle(
          2,
          progress?.completed ? this.theme.colors.jade : this.theme.colors.gold,
          progress?.completed ? 0.95 : 0.56,
        );
        row.numberText.setColor(this.theme.text.deep);
      }

      row.completionDot.setFillStyle(
        row.completed ? this.theme.colors.jade : this.theme.colors.ink700,
        row.completed ? 0.94 : isLocked ? 0.2 : 0.34,
      );
      row.completionMark.setVisible(row.completed && !isLocked);

      if (isLocked) {
        row.bg.disableInteractive();
        row.numberText.disableInteractive();
      } else {
        row.bg.setInteractive({ useHandCursor: true });
        row.numberText.setInteractive({ useHandCursor: true });
      }
    }
    this.refreshLevelListVisibility();
  }

  private isLevelLocked(levelIndex: number): boolean {
    return levelIndex + 1 > this.unlockedThroughLevel;
  }

  private toggleLevelPanel(forceOpen?: boolean): void {
    const targetState = forceOpen ?? !this.levelPanelOpen;
    if (targetState === this.levelPanelOpen) return;

    if (targetState && this.settingsPanelOpen) {
      this.toggleSettingsPanel(false);
    }

    this.levelPanelOpen = targetState;
    this.isLevelListDragging = false;
    this.dragPointerId = null;
    this.isLevelScrollbarDragging = false;
    this.scrollbarPointerId = null;
    this.scrollbarDragPointerOffsetY = 0;
    this.tweens.killTweensOf([this.levelPanelOverlay, this.levelPanel]);

    if (targetState) {
      this.updateLevelTexts();
      this.levelListContainer.setVisible(true);
      this.levelPanelOverlay.setVisible(true).setAlpha(0);
      this.levelPanel.setVisible(true).setAlpha(0).setScale(0.97);
      this.scrollSelectedLevelIntoView();

      this.tweens.add({
        targets: this.levelPanelOverlay,
        alpha: 1,
        duration: 150,
        ease: 'Sine.easeOut',
      });
      this.tweens.add({
        targets: this.levelPanel,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 190,
        ease: 'Back.Out',
      });
      return;
    }

    this.tweens.add({
      targets: this.levelPanelOverlay,
      alpha: 0,
      duration: 130,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.levelPanelOpen) this.levelPanelOverlay.setVisible(false);
      },
    });
    this.tweens.add({
      targets: this.levelPanel,
      alpha: 0,
      scaleX: 0.98,
      scaleY: 0.98,
      duration: 130,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.levelPanelOpen) {
          this.levelPanel.setVisible(false);
          this.levelListContainer.setVisible(false);
          for (const row of this.levelListRows) {
            this.setLevelRowVisibility(row, false);
          }
        }
      },
    });
  }

  private toggleSettingsPanel(forceOpen?: boolean): void {
    const targetState = forceOpen ?? !this.settingsPanelOpen;
    if (targetState === this.settingsPanelOpen) return;

    if (targetState && this.levelPanelOpen) {
      this.toggleLevelPanel(false);
    }

    this.settingsPanelOpen = targetState;
    this.tweens.killTweensOf([this.settingsOverlay, this.settingsPanel]);

    if (targetState) {
      this.refreshSettingsRows();
      this.settingsOverlay.setVisible(true).setAlpha(0);
      this.settingsPanel.setVisible(true).setAlpha(0).setScale(0.97);
      this.tweens.add({
        targets: this.settingsOverlay,
        alpha: 1,
        duration: 150,
        ease: 'Sine.easeOut',
      });
      this.tweens.add({
        targets: this.settingsPanel,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 190,
        ease: 'Back.Out',
      });
      return;
    }

    this.tweens.add({
      targets: this.settingsOverlay,
      alpha: 0,
      duration: 130,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.settingsPanelOpen) this.settingsOverlay.setVisible(false);
      },
    });
    this.tweens.add({
      targets: this.settingsPanel,
      alpha: 0,
      scaleX: 0.98,
      scaleY: 0.98,
      duration: 130,
      ease: 'Sine.easeIn',
      onComplete: () => {
        if (!this.settingsPanelOpen) this.settingsPanel.setVisible(false);
      },
    });
  }

  private scrollLevelListBy(delta: number): void {
    this.scrollLevelListTo(this.levelListScrollOffset + delta);
  }

  private scrollSelectedLevelIntoView(): void {
    const rowIndex = Math.floor(this.selectedLevelIndex / this.levelListGridColumns);
    const rowTop = this.levelListTopPadding + rowIndex * (this.levelListItemHeight + this.levelListItemGap);
    const rowBottom = rowTop + this.levelListItemHeight;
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
    this.levelListContainer.setPosition(
      this.levelListViewport.x,
      this.levelListViewport.y - Math.round(this.levelListScrollOffset),
    );
    this.updateLevelScrollbarThumb();
    this.refreshLevelListVisibility();
  }

  private isPointInsideLevelListViewport(x: number, y: number): boolean {
    return Phaser.Geom.Rectangle.Contains(this.levelListViewport, x, y);
  }

  private scrollLevelListTo(offset: number): void {
    if (this.levelListMaxScroll <= 0) {
      this.levelListScrollOffset = 0;
      this.applyLevelListScroll();
      return;
    }
    this.levelListScrollOffset = Phaser.Math.Clamp(offset, 0, this.levelListMaxScroll);
    this.applyLevelListScroll();
  }

  private scrollLevelListToScrollbarPointer(pointerY: number, isThumbDrag: boolean): void {
    if (this.levelListMaxScroll <= 0) return;
    const trackTop = this.levelPanel.y + this.levelListScrollbarTrack.y - this.levelListScrollbarTrack.displayHeight / 2;
    const trackHeight = this.levelListScrollbarTrack.displayHeight;
    const thumbHeight = this.levelListScrollbarThumb.displayHeight;
    const dragTargetY = isThumbDrag ? pointerY - this.scrollbarDragPointerOffsetY : pointerY;
    const minThumbCenter = trackTop + thumbHeight / 2;
    const maxThumbCenter = trackTop + trackHeight - thumbHeight / 2;
    const clampedThumbCenter = Phaser.Math.Clamp(dragTargetY, minThumbCenter, maxThumbCenter);
    const thumbTravel = maxThumbCenter - minThumbCenter;
    const ratio = thumbTravel <= 0 ? 0 : (clampedThumbCenter - minThumbCenter) / thumbTravel;
    this.scrollLevelListTo(ratio * this.levelListMaxScroll);
  }

  private updateLevelScrollbarThumb(): void {
    const trackHeight = this.levelListScrollbarTrack.displayHeight;
    const thumbWidth = this.levelListScrollbarThumb.displayWidth;
    const trackTopLocal = this.levelListScrollbarTrack.y - trackHeight / 2;

    if (this.levelListMaxScroll <= 0 || this.levelListContentHeight <= 0) {
      this.levelListScrollbarThumb.setVisible(this.levelPanelOpen);
      this.levelListScrollbarThumb.setSize(thumbWidth, trackHeight);
      this.levelListScrollbarThumb.setDisplaySize(thumbWidth, trackHeight);
      this.levelListScrollbarThumb.setY(this.levelListScrollbarTrack.y);
      return;
    }

    const viewportRatio = Phaser.Math.Clamp(
      this.levelListViewport.height / this.levelListContentHeight,
      0.12,
      1,
    );
    const thumbHeight = Math.max(24, Math.round(trackHeight * viewportRatio));
    const thumbTravel = Math.max(0, trackHeight - thumbHeight);
    const scrollRatio = this.levelListMaxScroll <= 0 ? 0 : this.levelListScrollOffset / this.levelListMaxScroll;
    const thumbY = trackTopLocal + thumbHeight / 2 + thumbTravel * scrollRatio;

    this.levelListScrollbarThumb.setVisible(this.levelPanelOpen);
    this.levelListScrollbarThumb.setSize(thumbWidth, thumbHeight);
    this.levelListScrollbarThumb.setDisplaySize(thumbWidth, thumbHeight);
    this.levelListScrollbarThumb.setY(Math.round(thumbY));
  }

  private isPointInsideLevelScrollbar(x: number, y: number): boolean {
    const trackBounds = this.levelListScrollbarTrack.getBounds();
    const thumbBounds = this.levelListScrollbarThumb.getBounds();
    return trackBounds.contains(x, y) || thumbBounds.contains(x, y);
  }

  private isPointInsideScrollbarThumb(x: number, y: number): boolean {
    return this.levelListScrollbarThumb.getBounds().contains(x, y);
  }

  private refreshLevelListVisibility(): void {
    const isVisible = this.levelPanelOpen;
    this.levelListViewportArea.setVisible(isVisible);
    this.levelListScrollbarTrack.setVisible(isVisible);
    this.levelListScrollbarThumb.setVisible(isVisible);
    if (!isVisible) {
      for (const row of this.levelListRows) {
        this.setLevelRowVisibility(row, false);
      }
      return;
    }

    // Mirror the "scroll-body only" rendering model from connect-puzzle:
    // rows are rendered only while intersecting the dedicated viewport band.
    const clipInset = 2;
    const viewportTop = this.levelListViewport.y + clipInset;
    const viewportBottom = this.levelListViewport.y + this.levelListViewport.height - clipInset;
    for (const row of this.levelListRows) {
      const worldY = this.levelListContainer.y + row.bg.y;
      const halfH = row.bg.displayHeight / 2;
      const intersectsViewportY =
        worldY + halfH >= viewportTop &&
        worldY - halfH <= viewportBottom;
      this.setLevelRowVisibility(row, intersectsViewportY);
    }
  }

  private setLevelRowVisibility(row: LevelListRowUI, visible: boolean): void {
    row.bg.setVisible(visible);
    row.numberText.setVisible(visible);
    row.completionDot.setVisible(visible);
    row.completionMark.setVisible(visible && row.completed && !row.locked);
  }

  private fitIconToTarget(
    icon: Phaser.GameObjects.Image,
    centerX: number,
    centerY: number,
    targetIconSize: number,
  ): void {
    const frame = icon.frame;
    const frameWidth = Math.max(1, Math.round(frame.realWidth || frame.width || 1));
    const frameHeight = Math.max(1, Math.round(frame.realHeight || frame.height || 1));
    const metrics = this.resolveIconContentMetrics(icon.texture.key, frame, frameWidth, frameHeight);
    const fitScale = Math.min(
      targetIconSize / metrics.contentWidth,
      targetIconSize / metrics.contentHeight,
    );
    const displayWidth = Math.max(8, Math.round(metrics.frameWidth * fitScale));
    const displayHeight = Math.max(8, Math.round(metrics.frameHeight * fitScale));
    icon.setDisplaySize(displayWidth, displayHeight);

    const scaleX = displayWidth / metrics.frameWidth;
    const scaleY = displayHeight / metrics.frameHeight;
    icon.setPosition(
      centerX + metrics.centerOffsetX * scaleX,
      centerY + metrics.centerOffsetY * scaleY,
    );
  }

  private resolveIconContentMetrics(
    textureKey: string,
    frame: Phaser.Textures.Frame,
    frameWidth: number,
    frameHeight: number,
  ): IconContentMetrics {
    const texture = this.textures.get(textureKey);
    const fallback: IconContentMetrics = {
      frameWidth,
      frameHeight,
      contentWidth: frameWidth,
      contentHeight: frameHeight,
      centerOffsetX: 0,
      centerOffsetY: 0,
    };
    if (!texture) {
      return fallback;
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
    const cacheKey = `${textureKey}|${frame.name}|${sourceId}|${frameWidth}x${frameHeight}`;
    const cached = MainMenuScene.ICON_CONTENT_METRICS_CACHE.get(cacheKey);
    if (cached) {
      return cached;
    }

    if (!sourceImage || typeof document === 'undefined') {
      MainMenuScene.ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
      return fallback;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = frameWidth;
      canvas.height = frameHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        MainMenuScene.ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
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
          if (alpha <= SETTINGS_ICON_ALPHA_BOUNDS_THRESHOLD) {
            continue;
          }

          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }

      if (maxX < minX || maxY < minY) {
        MainMenuScene.ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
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
      MainMenuScene.ICON_CONTENT_METRICS_CACHE.set(cacheKey, metrics);
      return metrics;
    } catch {
      MainMenuScene.ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
      return fallback;
    }
  }

  private getUiScale(): number {
    const zoom = this.scale.zoom;
    if (!Number.isFinite(zoom) || zoom <= 0) return 1;
    return 1 / zoom;
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.layoutBackground(width, height);
    this.layoutAtmosphere(width, height);
    this.layoutLogo(width, height);
    this.layoutActionPanel(width, height);
    this.layoutLevelPanel(width, height);
    this.layoutSettingsPanel(width, height);
  }

  private layoutBackground(width: number, height: number): void {
    this.background.setPosition(width / 2, height / 2);

    const frame = this.background.frame;
    const sourceWidth = frame.realWidth || frame.width;
    const sourceHeight = frame.realHeight || frame.height;
    const coverScale = Math.max(width / sourceWidth, height / sourceHeight);

    this.background.setScale(coverScale);
  }

  private layoutAtmosphere(width: number, height: number): void {
    const uiScale = this.getUiScale();
    const logicalWidth = width / uiScale;
    const logicalHeight = height / uiScale;
    const isDesktop = logicalWidth >= 960 && logicalHeight >= 620;
    const isUltraWide = logicalWidth / Math.max(1, logicalHeight) >= 1.8;

    const baseShadeAlpha = isDesktop ? 0.5 : 0.56;

    this.backdropShade.setPosition(width / 2, height / 2);
    this.backdropShade.setSize(width, height);
    this.backdropShade.setDisplaySize(width, height);
    this.backdropShade.setFillStyle(this.theme.colors.ink900, baseShadeAlpha);

    this.topShade.setVisible(false);
    this.bottomShade.setVisible(false);

    this.centerGlow.setPosition(width * 0.5, height * (isDesktop ? 0.76 : 0.72));
    this.centerGlow.setSize(
      Math.max(220, Math.round(width * (isUltraWide ? 0.34 : isDesktop ? 0.38 : 0.45))),
      Math.max(180, Math.round(height * (isDesktop ? 0.21 : 0.24))),
    );
    this.centerGlow.setFillStyle(this.theme.colors.gold, isDesktop ? 0.09 : 0.11);
  }

  private layoutLogo(width: number, height: number): void {
    const uiScale = this.getUiScale();
    const ui = (px: number): number => Math.round(px * uiScale);
    const logicalWidth = width / uiScale;
    const logicalHeight = height / uiScale;
    const shortEdge = Math.min(logicalWidth, logicalHeight);
    const isDesktop = logicalWidth >= 960 && logicalHeight >= 620;
    const isMobile = logicalWidth < 560;
    const isShortViewport = logicalHeight < 560;

    const logoY = Math.round(
      height * (isDesktop ? 0.145 : isShortViewport ? 0.15 : isMobile ? 0.19 : 0.17),
    );
    const ringRadius = ui(
      Phaser.Math.Clamp(
        Math.round(shortEdge * (isDesktop ? 0.1 : isMobile ? 0.12 : 0.11)),
        isDesktop ? 62 : isShortViewport ? 42 : 56,
        isDesktop ? 146 : 128,
      ),
    );

    this.logoBaseX = width / 2;
    this.logoBaseY = logoY;
    this.logoContainer.setPosition(this.logoBaseX, this.logoBaseY);
    this.logoHalo.setSize(ringRadius * 2.4, ringRadius * 1.4);

    this.logoRing.clear();
    this.logoRing.lineStyle(
      Math.max(ui(2), Math.round(ringRadius * 0.11)),
      this.theme.colors.gold,
      0.76,
    );
    this.logoRing.beginPath();
    this.logoRing.arc(0, 0, ringRadius, Phaser.Math.DegToRad(24), Phaser.Math.DegToRad(344), false);
    this.logoRing.strokePath();

    const titleSize = ui(
      Phaser.Math.Clamp(
        Math.round(shortEdge * (isDesktop ? 0.082 : isMobile ? 0.12 : 0.09)),
        isDesktop ? 58 : isShortViewport ? 34 : 48,
        isDesktop ? 112 : 96,
      ),
    );
    this.logoTitle.setFontSize(`${titleSize}px`);

    if (this.menuSettings.cinematicMotion) {
      this.applyLogoMotion(this.logoMotionPhase);
    }
  }

  private layoutActionPanel(width: number, height: number): void {
    const uiScale = this.getUiScale();
    const ui = (px: number): number => Math.round(px * uiScale);
    const logicalWidth = width / uiScale;
    const logicalHeight = height / uiScale;

    const isNarrow = logicalWidth < 900;
    const isDesktop = logicalWidth >= 960 && logicalHeight >= 620;
    const isLargeDesktop = logicalWidth >= 1400;
    const isPhonePortrait = logicalWidth < 560 && logicalHeight >= logicalWidth;
    const isShortLandscape = logicalHeight < 520 && logicalWidth > logicalHeight;

    const panelWidth = isDesktop
      ? Phaser.Math.Clamp(Math.round(width * (isLargeDesktop ? 0.27 : 0.32)), ui(340), ui(560))
      : isShortLandscape
        ? Phaser.Math.Clamp(Math.round(width * 0.7), ui(320), ui(760))
        : isPhonePortrait
          ? Phaser.Math.Clamp(Math.round(width * 0.9), ui(300), ui(700))
          : isNarrow
            ? Phaser.Math.Clamp(Math.round(width * 0.66), ui(360), ui(760))
            : Phaser.Math.Clamp(Math.round(width * 0.5), ui(420), ui(760));
    const panelHeight = isDesktop
      ? Phaser.Math.Clamp(Math.round(height * (isLargeDesktop ? 0.37 : 0.4)), ui(260), ui(430))
      : isShortLandscape
        ? Phaser.Math.Clamp(Math.round(height * 0.68), ui(250), ui(420))
        : isPhonePortrait
          ? Phaser.Math.Clamp(Math.round(height * 0.42), ui(300), ui(520))
          : Phaser.Math.Clamp(Math.round(height * (isNarrow ? 0.46 : 0.4)), ui(260), ui(430));
    const panelY = isDesktop
      ? Math.round(height * 0.63)
      : isShortLandscape
        ? Math.round(height * 0.58)
        : isPhonePortrait
          ? Math.round(height * 0.66)
          : Math.round(height * (isNarrow ? 0.61 : 0.56));

    this.actionPanel.setPosition(width / 2, panelY);
    this.actionPanelBg.setSize(panelWidth, panelHeight);
    this.actionPanelBg.setDisplaySize(panelWidth, panelHeight);
    this.actionPanelBorder.setSize(panelWidth - ui(8), panelHeight - ui(8));
    this.actionPanelBorder.setDisplaySize(panelWidth - ui(8), panelHeight - ui(8));

    const buttonWidth = panelWidth - Phaser.Math.Clamp(Math.round(panelWidth * 0.09), ui(22), ui(56));
    const panelPaddingY = Phaser.Math.Clamp(Math.round(panelHeight * 0.12), ui(16), ui(40));
    let buttonHeight = Phaser.Math.Clamp(
      Math.round(panelHeight * (isShortLandscape ? 0.2 : 0.22)),
      ui(isShortLandscape ? 44 : 56),
      ui(102),
    );
    const buttonGap = Phaser.Math.Clamp(Math.round(buttonHeight * 0.22), ui(10), ui(22));
    const maxButtonHeight = Math.floor((panelHeight - panelPaddingY * 2 - buttonGap * 2) / 3);
    buttonHeight = Phaser.Math.Clamp(Math.min(buttonHeight, maxButtonHeight), ui(40), ui(102));
    const totalButtonsHeight = buttonHeight * 3 + buttonGap * 2;
    const startY = -Math.round(totalButtonsHeight / 2) + Math.round(buttonHeight / 2);

    this.playButton.container.setPosition(0, startY);
    this.levelsButton.container.setPosition(0, startY + buttonHeight + buttonGap);
    this.settingsButton.container.setPosition(0, startY + (buttonHeight + buttonGap) * 2);

    const labelSize = Phaser.Math.Clamp(Math.round(buttonHeight * 0.42), ui(19), ui(40));
    this.resizeMenuButton(this.playButton, buttonWidth, buttonHeight, labelSize);
    this.resizeMenuButton(this.levelsButton, buttonWidth, buttonHeight, labelSize);
    this.resizeMenuButton(this.settingsButton, buttonWidth, buttonHeight, labelSize);
  }

  private layoutLevelPanel(width: number, height: number): void {
    this.levelPanelOverlay.setPosition(width / 2, height / 2);
    this.levelPanelOverlay.setSize(width, height);
    this.levelPanelOverlay.setDisplaySize(width, height);

    const uiScale = this.getUiScale();
    const ui = (px: number): number => Math.round(px * uiScale);
    const logicalWidth = width / uiScale;
    const logicalHeight = height / uiScale;
    const isPhone = logicalWidth < 560;
    const isShortViewport = logicalHeight < 560;

    const panelWidth = Phaser.Math.Clamp(
      Math.round(width * (isPhone ? 0.92 : 0.76)),
      ui(isPhone ? 280 : 420),
      ui(800),
    );
    const panelHeight = Phaser.Math.Clamp(
      Math.round(height * (isShortViewport ? 0.93 : 0.88)),
      ui(isShortViewport ? 320 : 400),
      ui(780),
    );
    this.levelPanel.setPosition(width / 2, height / 2);
    this.levelPanelBg.setSize(panelWidth, panelHeight);
    this.levelPanelBg.setDisplaySize(panelWidth, panelHeight);

    const topPadding = Phaser.Math.Clamp(Math.round(panelHeight * 0.08), ui(30), ui(56));
    const sidePadding = Phaser.Math.Clamp(Math.round(panelWidth * 0.065), ui(12), ui(30));

    const titleY = -panelHeight / 2 + topPadding;
    this.levelPanelTitle.setPosition(0, titleY);
    this.levelPanelTitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(panelHeight * 0.06), ui(isPhone ? 20 : 24), ui(42))}px`,
    );

    const selectedY = titleY + Phaser.Math.Clamp(Math.round(panelHeight * 0.08), ui(24), ui(44));
    this.levelPanelSelectedText.setPosition(
      0,
      selectedY,
    );
    this.levelPanelSelectedText.setFontSize(
      `${Phaser.Math.Clamp(Math.round(panelHeight * 0.03), ui(isPhone ? 11 : 13), ui(20))}px`,
    );

    const closeWidth = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.2),
      ui(isPhone ? 80 : 90),
      ui(136),
    );
    const closeHeight = Phaser.Math.Clamp(
      Math.round(panelHeight * 0.088),
      ui(isPhone ? 34 : 36),
      ui(56),
    );
    this.levelPanelCloseButton.bg.setPosition(
      panelWidth / 2 - closeWidth / 2 - sidePadding,
      titleY + Math.round(closeHeight * 0.02),
    );
    this.levelPanelCloseButton.bg.setSize(closeWidth, closeHeight);
    this.levelPanelCloseButton.bg.setDisplaySize(closeWidth, closeHeight);
    this.levelPanelCloseButton.text.setPosition(
      this.levelPanelCloseButton.bg.x,
      this.levelPanelCloseButton.bg.y,
    );
    this.levelPanelCloseButton.text.setFontSize(
      `${Phaser.Math.Clamp(Math.round(closeHeight * 0.38), ui(14), ui(22))}px`,
    );

    const playWidth = Phaser.Math.Clamp(
      Math.round(panelWidth * (isPhone ? 0.56 : 0.44)),
      ui(isPhone ? 150 : 170),
      ui(320),
    );
    const playHeight = Phaser.Math.Clamp(
      Math.round(panelHeight * 0.094),
      ui(isPhone ? 34 : 38),
      ui(60),
    );
    const playY = panelHeight / 2 - ui(16) - playHeight / 2;
    this.levelPanelPlayButton.bg.setPosition(0, playY);
    this.levelPanelPlayButton.bg.setSize(playWidth, playHeight);
    this.levelPanelPlayButton.bg.setDisplaySize(playWidth, playHeight);
    this.levelPanelPlayButton.text.setPosition(
      this.levelPanelPlayButton.bg.x,
      this.levelPanelPlayButton.bg.y,
    );
    this.levelPanelPlayButton.text.setFontSize(
      `${Phaser.Math.Clamp(Math.round(playHeight * 0.37), ui(13), ui(23))}px`,
    );

    const frameTopLocal = selectedY + ui(18);
    const frameBottomLocal = playY - playHeight / 2 - ui(14);
    const frameHeight = Math.max(ui(136), frameBottomLocal - frameTopLocal);
    const frameY = Math.round((frameTopLocal + frameBottomLocal) / 2);
    const frameWidth = Math.max(ui(220), panelWidth - sidePadding * 2);

    this.levelListFrame.setPosition(0, frameY);
    this.levelListFrame.setSize(frameWidth, frameHeight);
    this.levelListFrame.setDisplaySize(frameWidth, frameHeight);

    const frameLeft = width / 2 + this.levelListFrame.x - frameWidth / 2;
    const frameTop = height / 2 + this.levelListFrame.y - frameHeight / 2;
    const frameInset = Phaser.Math.Clamp(
      Math.round(Math.min(frameWidth, frameHeight) * 0.055),
      ui(8),
      ui(16),
    );
    const scrollbarWidth = Phaser.Math.Clamp(
      Math.round(frameWidth * 0.045),
      ui(8),
      ui(14),
    );
    const scrollbarGap = Phaser.Math.Clamp(
      Math.round(frameWidth * 0.025),
      ui(5),
      ui(10),
    );
    const viewportX = Math.round(frameLeft + frameInset);
    const viewportY = Math.round(frameTop + frameInset);
    const viewportWidth = Math.max(ui(104), frameWidth - frameInset * 2 - scrollbarWidth - scrollbarGap);
    const viewportHeight = Math.max(ui(104), frameHeight - frameInset * 2);

    this.levelListViewport.setTo(viewportX, viewportY, viewportWidth, viewportHeight);

    const viewportAreaLocalX = this.levelListFrame.x - frameWidth / 2 + frameInset + viewportWidth / 2;
    const viewportAreaLocalY = this.levelListFrame.y;
    this.levelListViewportArea.setPosition(Math.round(viewportAreaLocalX), Math.round(viewportAreaLocalY));
    this.levelListViewportArea.setSize(viewportWidth, viewportHeight);
    this.levelListViewportArea.setDisplaySize(viewportWidth, viewportHeight);

    const scrollbarLocalX = this.levelListFrame.x + frameWidth / 2 - frameInset - scrollbarWidth / 2;
    this.levelListScrollbarTrack.setPosition(Math.round(scrollbarLocalX), this.levelListFrame.y);
    this.levelListScrollbarTrack.setSize(scrollbarWidth, viewportHeight);
    this.levelListScrollbarTrack.setDisplaySize(scrollbarWidth, viewportHeight);
    this.levelListScrollbarThumb.setX(Math.round(scrollbarLocalX));
    this.levelListScrollbarThumb.setSize(Math.max(6, scrollbarWidth - ui(2)), this.levelListScrollbarThumb.displayHeight);
    this.levelListScrollbarThumb.setDisplaySize(Math.max(6, scrollbarWidth - ui(2)), this.levelListScrollbarThumb.displayHeight);

    this.levelListGridColumns = Math.max(1, Math.min(3, this.levels.length));
    const gridRows = Math.max(1, Math.ceil(this.levelListRows.length / this.levelListGridColumns));

    const contentInsetX = Phaser.Math.Clamp(Math.round(viewportWidth * 0.06), ui(6), ui(14));
    const contentInsetY = Phaser.Math.Clamp(Math.round(viewportHeight * 0.03), ui(4), ui(10));
    const contentWidth = Math.max(ui(96), viewportWidth - contentInsetX * 2);

    const colGap = Phaser.Math.Clamp(Math.round(contentWidth * 0.04), ui(4), ui(12));
    const rowGap = Phaser.Math.Clamp(Math.round(viewportHeight * 0.03), ui(6), ui(12));
    const cardWidth = Math.max(
      ui(26),
      Math.floor((contentWidth - colGap * (this.levelListGridColumns - 1)) / this.levelListGridColumns),
    );
    const cardHeight = Phaser.Math.Clamp(Math.round(cardWidth * 0.86), ui(28), ui(86));
    const gridWidth = cardWidth * this.levelListGridColumns + colGap * (this.levelListGridColumns - 1);
    const gridStartX = Math.round(contentInsetX + (contentWidth - gridWidth) / 2 + cardWidth / 2);

    this.levelListTopPadding = contentInsetY;
    const gridStartY = Math.round(this.levelListTopPadding + cardHeight / 2);
    const numberFontSize = Phaser.Math.Clamp(
      Math.round(cardHeight * 0.52),
      ui(isPhone ? 14 : 16),
      ui(34),
    );

    this.levelListItemHeight = cardHeight;
    this.levelListItemGap = rowGap;

    for (let i = 0; i < this.levelListRows.length; i++) {
      const row = this.levelListRows[i];
      const gridRow = Math.floor(i / this.levelListGridColumns);
      const gridCol = i % this.levelListGridColumns;
      const rowX = gridStartX + gridCol * (cardWidth + colGap);
      const rowY = gridStartY + gridRow * (cardHeight + rowGap);

      row.bg.setPosition(rowX, rowY);
      row.bg.setSize(cardWidth, cardHeight);
      row.bg.setDisplaySize(cardWidth, cardHeight);
      row.numberText.setPosition(rowX, rowY);
      row.numberText.setFontSize(`${numberFontSize}px`);
      row.completionDot.setPosition(
        rowX + cardWidth / 2 - Phaser.Math.Clamp(Math.round(cardWidth * 0.11), ui(10), ui(16)),
        rowY - cardHeight / 2 + Phaser.Math.Clamp(Math.round(cardHeight * 0.11), ui(10), ui(16)),
      );
      row.completionDot.setRadius(Phaser.Math.Clamp(Math.round(cardHeight * 0.08), ui(7), ui(12)));
      row.completionMark.setPosition(row.completionDot.x, row.completionDot.y);
      row.completionMark.setFontSize(`${Phaser.Math.Clamp(Math.round(cardHeight * 0.14), ui(10), ui(16))}px`);
    }

    const contentBottomPadding = contentInsetY;
    const contentHeight =
      this.levelListTopPadding + gridRows * cardHeight + (gridRows - 1) * rowGap + contentBottomPadding;
    this.levelListContentHeight = contentHeight;
    this.levelListMaxScroll = Math.max(0, contentHeight - viewportHeight);
    this.levelListScrollOffset = Phaser.Math.Clamp(this.levelListScrollOffset, 0, this.levelListMaxScroll);
    this.applyLevelListScroll();
  }

  private layoutSettingsPanel(width: number, height: number): void {
    this.settingsOverlay.setPosition(width / 2, height / 2);
    this.settingsOverlay.setSize(width, height);
    this.settingsOverlay.setDisplaySize(width, height);

    const uiScale = this.getUiScale();
    const ui = (px: number): number => Math.round(px * uiScale);
    const logicalWidth = width / uiScale;
    const logicalHeight = height / uiScale;
    const isPhone = logicalWidth < 560;
    const isShortViewport = logicalHeight < 560;
    const panelWidth = Phaser.Math.Clamp(
      Math.round(width * (isPhone ? 0.92 : 0.76)),
      ui(isPhone ? 280 : 320),
      ui(700),
    );
    const rowCount = Math.max(1, this.settingsRows.length);
    const rowHeight = Phaser.Math.Clamp(
      ui(isPhone ? 52 : 50),
      ui(38),
      ui(82),
    );
    const rowSpacing = Phaser.Math.Clamp(
      ui(isPhone ? 12 : 10),
      ui(6),
      ui(22),
    );
    const rowsBlockHeight = rowCount * rowHeight + Math.max(0, rowCount - 1) * rowSpacing;
    const panelChromeHeight = Phaser.Math.Clamp(
      ui(isPhone ? 108 : 114),
      ui(92),
      ui(172),
    );
    const panelHeight = Phaser.Math.Clamp(
      rowsBlockHeight + panelChromeHeight,
      ui(isShortViewport ? 250 : 270),
      ui(620),
    );
    this.settingsPanel.setPosition(width / 2, height / 2);
    this.settingsPanelBg.setSize(panelWidth, panelHeight);
    this.settingsPanelBg.setDisplaySize(panelWidth, panelHeight);

    const titleY = -panelHeight / 2 + Phaser.Math.Clamp(Math.round(panelHeight * 0.12), ui(40), ui(72));
    this.settingsTitle.setPosition(0, titleY);
    this.settingsTitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(panelHeight * 0.07), ui(isPhone ? 18 : 22), ui(34))}px`,
    );

    const closeDiameter = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.1),
      ui(isPhone ? 40 : 44),
      ui(68),
    );
    const closeRadius = Math.round(closeDiameter / 2);
    const sidePadding = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.08),
      ui(isPhone ? 14 : 22),
      ui(36),
    );
    const closeInsetX = Phaser.Math.Clamp(Math.round(panelWidth * 0.03), ui(isPhone ? 6 : 8), ui(18));
    const closeInsetY = Phaser.Math.Clamp(Math.round(panelHeight * 0.025), ui(isPhone ? 6 : 8), ui(16));
    const closeX = Math.round(-panelWidth / 2 + closeRadius + closeInsetX);
    const closeY = Math.round(-panelHeight / 2 + closeRadius + closeInsetY);
    this.settingsCloseButtonBg.setPosition(closeX, closeY);
    this.settingsCloseButtonBg.setRadius(closeRadius);
    const closeHitRadius = closeRadius + Math.max(ui(8), Math.round(closeDiameter * 0.2));
    if (this.settingsCloseButtonBg.input) {
      this.settingsCloseButtonBg.input.hitArea = new Phaser.Geom.Circle(
        this.settingsCloseButtonBg.displayOriginX,
        this.settingsCloseButtonBg.displayOriginY,
        closeHitRadius,
      );
      this.settingsCloseButtonBg.input.hitAreaCallback = Phaser.Geom.Circle.Contains;
    }
    this.settingsCloseButtonRing.setPosition(closeX, closeY);
    this.settingsCloseButtonRing.setRadius(closeRadius + Math.max(2, ui(3)));
    const iconSize = Phaser.Math.Clamp(
      Math.round(closeDiameter * 0.58),
      ui(18),
      ui(36),
    );
    this.fitIconToTarget(this.settingsCloseButtonIcon, closeX, closeY, iconSize);

    const topContentInset = Phaser.Math.Clamp(
      Math.round(panelHeight * 0.22),
      Math.round(closeDiameter + closeInsetY + ui(12)),
      ui(126),
    );
    const bottomContentInset = Phaser.Math.Clamp(
      Math.round(panelHeight * 0.065),
      ui(isPhone ? 10 : 12),
      ui(26),
    );
    const rowAreaTop = -panelHeight / 2 + topContentInset + rowHeight / 2;
    const rowAreaBottom = panelHeight / 2 - bottomContentInset - rowHeight / 2;
    const desiredRowStride = rowHeight + rowSpacing;
    const minRowStride = rowHeight + ui(4);
    const maxRowStride = rowCount > 1 ? (rowAreaBottom - rowAreaTop) / (rowCount - 1) : 0;
    const rowStride = rowCount > 1
      ? Phaser.Math.Clamp(desiredRowStride, minRowStride, Math.max(minRowStride, maxRowStride))
      : 0;
    const rowWidth = panelWidth - sidePadding * 2;
    const innerPadding = Phaser.Math.Clamp(
      Math.round(rowWidth * 0.08),
      ui(isPhone ? 12 : 16),
      ui(30),
    );
    const toggleWidth = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.18),
      ui(isPhone ? 52 : 58),
      ui(86),
    );
    const toggleHeight = Phaser.Math.Clamp(
      Math.round(rowHeight * 0.46),
      ui(isPhone ? 18 : 20),
      ui(30),
    );
    const knobRadius = Phaser.Math.Clamp(
      Math.round(toggleHeight * 0.34),
      ui(6),
      ui(11),
    );
    const labelX = -panelWidth / 2 + sidePadding + innerPadding;
    const toggleCenterX = panelWidth / 2 - sidePadding - innerPadding - toggleWidth / 2;
    const trackLeftX = Math.round(toggleCenterX - toggleWidth / 2);
    const trackRightX = Math.round(toggleCenterX + toggleWidth / 2);
    const knobInset = Math.max(ui(3), Math.round(toggleHeight * 0.2));
    const knobLeftX = trackLeftX + knobInset + knobRadius;
    const knobRightX = trackRightX - knobInset - knobRadius;
    const labelMaxWidth = Math.max(ui(72), Math.round(trackLeftX - ui(12) - labelX));

    for (let i = 0; i < this.settingsRows.length; i++) {
      const row = this.settingsRows[i];
      const rowY = rowAreaTop + i * rowStride;

      row.rowBg.setPosition(0, Math.round(rowY));
      row.rowBg.setSize(rowWidth, rowHeight);
      row.rowBg.setDisplaySize(rowWidth, rowHeight);
      row.rowBg.setStrokeStyle(Math.max(1, ui(1)), this.theme.colors.gold, 0.36);

      row.label.setPosition(labelX, Math.round(rowY));
      row.label.setFontSize(
        `${Phaser.Math.Clamp(Math.round(rowHeight * 0.4), ui(isPhone ? 12 : 14), ui(24))}px`,
      );
      row.label.setWordWrapWidth(labelMaxWidth, true);

      row.toggleZone.setPosition(Math.round(toggleCenterX), Math.round(rowY));
      row.toggleZone.setSize(
        Math.max(ui(24), toggleWidth + ui(12)),
        Math.max(ui(24), toggleHeight + ui(10)),
      );
      const centerY = Math.round(rowY);
      row.toggleTrack.setPosition(Math.round(toggleCenterX), centerY);
      row.toggleTrack.setSize(toggleWidth, toggleHeight);
      row.toggleTrack.setDisplaySize(toggleWidth, toggleHeight);
      row.toggleTrack.setStrokeStyle(Math.max(1, ui(1)), this.theme.colors.gold, 0.92);
      row.toggleKnobShadow.setPosition(knobLeftX + 1, centerY + 1);
      row.toggleKnobShadow.setRadius(knobRadius + Math.max(1, ui(1)));
      row.toggleKnob.setPosition(knobLeftX, centerY);
      row.toggleKnob.setRadius(knobRadius);
      row.toggleLeftX = knobLeftX;
      row.toggleRightX = Math.max(knobLeftX, knobRightX);
    }

    this.refreshSettingsRows(false);
  }
}
