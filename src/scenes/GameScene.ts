import * as Phaser from 'phaser';
import { Board, type BoardPlayfieldBounds } from '../game/Board';
import { SelectionManager } from '../game/SelectionManager';
import { Tile } from '../game/Tile';
import {
  TILE_THEME_SEQUENCE,
  TILE_TYPES,
  UNDO_MOVE_PENALTY,
  HINT_MOVE_PENALTY,
  HINT_REVEAL_DURATION,
  ROTATION_MATCH_INTERVAL,
  ROTATION_TELEGRAPH_DURATION,
  ROTATION_ANIM_DURATION,
  TILE_BASE_TEXTURE_KEY,
} from '../config';
import { GameState } from '../types';
import { DEFAULT_LEVEL_ID, listLevels } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';
import {
  computeSequentialUnlockedLevelCount,
  getAllLevelProgress,
  recordLevelCompletion,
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

type HudIconButtonUI = {
  ring: Phaser.GameObjects.Arc;
  bg: Phaser.GameObjects.Arc;
  icon: Phaser.GameObjects.Image;
  hitZone: Phaser.GameObjects.Zone;
  enabledFill: number;
  enabledStroke: number;
  disabledFill: number;
  disabledStroke: number;
  iconEnabledAlpha: number;
  iconDisabledAlpha: number;
  frameless: boolean;
  enabled: boolean;
};

type ActionButtonUI = {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
};

type HudIconContentMetrics = {
  frameWidth: number;
  frameHeight: number;
  contentWidth: number;
  contentHeight: number;
  centerOffsetX: number;
  centerOffsetY: number;
};

type GameTheme = {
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

type GameSceneStartData = {
  levelId?: string;
};

type HapticPattern = 'light' | 'medium' | 'heavy' | 'success' | 'error';
type ThemeFolder = (typeof TILE_THEME_SEQUENCE)[number]['folder'];

const SFX_ASSETS = {
  tileSelect: { key: 'sfx_tile_select', path: 'assets/audio/sfx/tile_select.ogg', volume: 0.34 },
  pairMatch: { key: 'sfx_pair_match', path: 'assets/audio/sfx/pair_match.ogg', volume: 0.46 },
  pairMismatch: { key: 'sfx_pair_mismatch', path: 'assets/audio/sfx/pair_mismatch.ogg', volume: 0.42 },
  pairCollisionImpact: { key: 'sfx_pair_collision_impact', path: 'assets/audio/sfx/pair_collision_impact.ogg', volume: 0.62 },
  layerUncover: { key: 'sfx_layer_uncover', path: 'assets/audio/sfx/layer_uncover.ogg', volume: 0.4 },
  boardRotate: { key: 'sfx_board_rotate', path: 'assets/audio/sfx/board_rotate_whoosh.ogg', volume: 0.5 },
  hintReveal: { key: 'sfx_hint_reveal', path: 'assets/audio/sfx/hint_reveal.ogg', volume: 0.38 },
  undoRewind: { key: 'sfx_undo_rewind', path: 'assets/audio/sfx/undo_rewind.ogg', volume: 0.45 },
  puzzleComplete: { key: 'sfx_puzzle_complete', path: 'assets/audio/sfx/puzzle_complete.ogg', volume: 0.5 },
} as const;

const AMBIENCE_ASSETS: Record<ThemeFolder, { key: string; path: string; volume: number }> = {
  nature: {
    key: 'ambience_nature_loop',
    path: 'assets/audio/ambience/nature/nature_ambient.wav',
    volume: 0.3,
  },
  traditional: {
    key: 'ambience_traditional_loop',
    path: 'assets/audio/ambience/traditional/traditional_ambient.wav',
    volume: 0.28,
  },
  masks: {
    key: 'ambience_masks_loop',
    path: 'assets/audio/ambience/masks/mask-ambient.wav',
    volume: 0.28,
  },
} as const;

const GAMEPLAY_PULSE_DEPTH = 460;
const GAMEPLAY_VFX_DEPTH = 470;
const HUD_ICON_ALPHA_BOUNDS_THRESHOLD = 8;

const readCssVar = (name: string, fallback: string): string => {
  if (typeof window === 'undefined') return fallback;
  const value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
};

const cssPxToNumber = (value: string, fallback: number = 0): number => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const cssHexToNumber = (value: string, fallback: number): number => {
  const normalized = value.trim().replace('#', '');
  if (!/^[\da-fA-F]{6}$/.test(normalized)) return fallback;
  return parseInt(normalized, 16);
};

const buildGameTheme = (): GameTheme => {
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

export class GameScene extends Phaser.Scene {
  private static readonly HUD_ICON_BACK_KEY = 'game_hud_back_icon';
  private static readonly HUD_ICON_HINT_KEY = 'game_hud_hint_icon';
  private static readonly HUD_ICON_UNDO_KEY = 'game_hud_undo_icon';
  private static readonly HUD_ICON_SETTINGS_KEY = 'game_hud_settings_icon';
  private static readonly SETTINGS_CLOSE_ICON_KEY = 'game_settings_close_icon';
  private static readonly HUD_ICON_CONTENT_METRICS_CACHE = new Map<string, HudIconContentMetrics>();

  private theme!: GameTheme;
  private board!: Board;
  private selectionManager!: SelectionManager;
  private availableLevels: LevelDefinition[] = [];
  private activeLevel!: LevelDefinition;
  private activeLevelIndex: number = 0;
  private background!: Phaser.GameObjects.Image;
  private gameplayPulseOverlay!: Phaser.GameObjects.Rectangle;
  private hudStatsShadow!: Phaser.GameObjects.Rectangle;
  private hudStatsBg!: Phaser.GameObjects.Rectangle;
  private hudStatsBorder!: Phaser.GameObjects.Rectangle;
  private hudStatsDivider!: Phaser.GameObjects.Rectangle;
  private hudStatsDividerTopDot!: Phaser.GameObjects.Arc;
  private hudStatsDividerBottomDot!: Phaser.GameObjects.Arc;
  private moveCount: number = 0;
  private moveText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private rotationTurnsText!: Phaser.GameObjects.Text;
  private rotationLabelText!: Phaser.GameObjects.Text;
  private rotationCompass!: Phaser.GameObjects.Container;
  private rotationCompassNeedle!: Phaser.GameObjects.Rectangle;
  private backButton!: HudIconButtonUI;
  private hintButton!: HudIconButtonUI;
  private undoButton!: HudIconButtonUI;
  private settingsButton!: HudIconButtonUI;
  private settingsOverlay!: Phaser.GameObjects.Rectangle;
  private settingsPanel!: Phaser.GameObjects.Container;
  private settingsPanelBg!: Phaser.GameObjects.Rectangle;
  private settingsTitle!: Phaser.GameObjects.Text;
  private settingsCloseRing!: Phaser.GameObjects.Arc;
  private settingsCloseBg!: Phaser.GameObjects.Arc;
  private settingsCloseIcon!: Phaser.GameObjects.Image;
  private settingsRows: SettingsRowUI[] = [];
  private settingsOpen: boolean = false;
  private stalemateOpen: boolean = false;
  private stalemateOverlay!: Phaser.GameObjects.Rectangle;
  private stalematePanel!: Phaser.GameObjects.Container;
  private stalematePanelShadow!: Phaser.GameObjects.Rectangle;
  private stalematePanelBg!: Phaser.GameObjects.Rectangle;
  private stalematePanelInner!: Phaser.GameObjects.Rectangle;
  private stalemateAccentBar!: Phaser.GameObjects.Rectangle;
  private stalemateTitle!: Phaser.GameObjects.Text;
  private stalemateSubtitle!: Phaser.GameObjects.Text;
  private stalemateBodyText!: Phaser.GameObjects.Text;
  private stalemateRestartButton!: ActionButtonUI;
  private stalemateUndoButton!: ActionButtonUI;
  private stalemateExitButton!: ActionButtonUI;
  private stalemateButtonOrder: ActionButtonUI[] = [];
  private levelCompleteOpen: boolean = false;
  private levelCompleteOverlay!: Phaser.GameObjects.Rectangle;
  private levelCompletePanel!: Phaser.GameObjects.Container;
  private levelCompletePanelShadow!: Phaser.GameObjects.Rectangle;
  private levelCompletePanelBg!: Phaser.GameObjects.Rectangle;
  private levelCompletePanelInner!: Phaser.GameObjects.Rectangle;
  private levelCompleteAccentBar!: Phaser.GameObjects.Rectangle;
  private levelCompleteTitle!: Phaser.GameObjects.Text;
  private levelCompleteSubtitle!: Phaser.GameObjects.Text;
  private levelCompleteSummaryBg!: Phaser.GameObjects.Rectangle;
  private levelCompleteSummaryInner!: Phaser.GameObjects.Rectangle;
  private levelCompleteMovesLabel!: Phaser.GameObjects.Text;
  private levelCompleteMovesText!: Phaser.GameObjects.Text;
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
  private activeThemeFolder: ThemeFolder = TILE_THEME_SEQUENCE[0].folder;
  private ambienceSound?: Phaser.Sound.BaseSound;
  private ambienceSoundKey?: string;
  private pendingAmbienceLoadKey?: string;
  private settingsState: AppSettings = { ...DEFAULT_APP_SETTINGS };

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: GameSceneStartData): void {
    this.preloadLevelId = this.resolvePlayableLevelId(data?.levelId ?? DEFAULT_LEVEL_ID);
  }

  preload(): void {
    const levels = listLevels();
    const preloadLevelIndex = levels.findIndex(level => level.id === this.preloadLevelId);
    const normalizedLevelIndex = preloadLevelIndex >= 0 ? preloadLevelIndex : 0;
    const theme = TILE_THEME_SEQUENCE[normalizedLevelIndex % TILE_THEME_SEQUENCE.length];
    this.activeThemeFolder = theme.folder;
    this.preloadThemeBackgroundKey = `theme_background_${theme.folder}`;

    for (const type of TILE_TYPES) {
      const typeSuffix = type.split('_').pop() ?? '01';
      const themeTextureName = `${theme.tilePrefix}_${typeSuffix}`;
      if (this.textures.exists(type)) {
        this.textures.remove(type);
      }
      this.load.image(type, assetUrl(`assets/tiles/${theme.folder}/${themeTextureName}.png`));
    }

    if (!this.textures.exists(this.preloadThemeBackgroundKey)) {
      this.load.image(
        this.preloadThemeBackgroundKey,
        assetUrl(`assets/backgrounds/${theme.backgroundFilename}`),
      );
    }
    if (!this.textures.exists(TILE_BASE_TEXTURE_KEY)) {
      this.load.image(TILE_BASE_TEXTURE_KEY, assetUrl('assets/tiles/tile.png'));
    }

    if (!this.textures.exists(GameScene.HUD_ICON_BACK_KEY)) {
      this.load.image(GameScene.HUD_ICON_BACK_KEY, assetUrl('assets/icons/back-v3.svg'));
    }
    if (!this.textures.exists(GameScene.HUD_ICON_HINT_KEY)) {
      this.load.image(GameScene.HUD_ICON_HINT_KEY, assetUrl('assets/icons/game-hint.svg'));
    }
    if (!this.textures.exists(GameScene.HUD_ICON_UNDO_KEY)) {
      this.load.image(GameScene.HUD_ICON_UNDO_KEY, assetUrl('assets/icons/game_undo.svg'));
    }
    if (!this.textures.exists(GameScene.HUD_ICON_SETTINGS_KEY)) {
      this.load.image(GameScene.HUD_ICON_SETTINGS_KEY, assetUrl('assets/icons/settings.svg'));
    }
    if (!this.textures.exists(GameScene.SETTINGS_CLOSE_ICON_KEY)) {
      this.load.image(GameScene.SETTINGS_CLOSE_ICON_KEY, assetUrl('assets/icons/close.svg'));
    }

    this.preloadSfxAssets();
  }

  private preloadSfxAssets(): void {
    for (const asset of Object.values(SFX_ASSETS)) {
      if (!this.cache.audio.exists(asset.key)) {
        this.load.audio(asset.key, assetUrl(asset.path));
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

  private triggerHaptic(type: HapticPattern): void {
    if (!this.settingsState.haptic) return;
    const trigger = (window as unknown as { triggerHaptic?: (pattern: HapticPattern) => void }).triggerHaptic;
    if (typeof trigger === 'function') {
      try {
        trigger(type);
        return;
      } catch {
        // Fall back to Vibration API when host bridge is unavailable.
      }
    }

    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (typeof navigator.vibrate !== 'function') return;
    const isTouchDevice =
      navigator.maxTouchPoints > 0 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    if (!isTouchDevice) return;

    const pattern: number | number[] =
      type === 'heavy'
        ? 36
        : type === 'medium'
          ? 24
          : type === 'success'
            ? [18, 40, 24]
            : type === 'error'
              ? [30, 50, 30]
              : 14;

    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibration calls gracefully.
    }
  }

  private syncAmbienceState(): void {
    if (!this.settingsState.music) {
      this.stopAmbience();
      return;
    }

    const ambienceAsset = AMBIENCE_ASSETS[this.activeThemeFolder];
    if (!this.cache.audio.exists(ambienceAsset.key)) {
      if (this.pendingAmbienceLoadKey === ambienceAsset.key) {
        return;
      }

      this.pendingAmbienceLoadKey = ambienceAsset.key;
      this.load.audio(ambienceAsset.key, assetUrl(ambienceAsset.path));
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        if (this.pendingAmbienceLoadKey === ambienceAsset.key) {
          this.pendingAmbienceLoadKey = undefined;
        }
        this.syncAmbienceState();
      });
      if (!this.load.isLoading()) {
        this.load.start();
      }
      return;
    }
    this.pendingAmbienceLoadKey = undefined;

    if (this.ambienceSound && this.ambienceSoundKey === ambienceAsset.key) {
      if (!this.ambienceSound.isPlaying) {
        this.ambienceSound.play({ loop: true, volume: ambienceAsset.volume });
      }
      return;
    }

    this.stopAmbience();
    const ambienceSound = this.sound.add(ambienceAsset.key, {
      loop: true,
      volume: ambienceAsset.volume,
    });
    ambienceSound.play();
    this.ambienceSound = ambienceSound;
    this.ambienceSoundKey = ambienceAsset.key;
  }

  private stopAmbience(): void {
    if (!this.ambienceSound) {
      this.ambienceSoundKey = undefined;
      return;
    }

    this.ambienceSound.stop();
    this.ambienceSound.destroy();
    this.ambienceSound = undefined;
    this.ambienceSoundKey = undefined;
  }

  private computeCompletionScore(): number {
    const levelBase = (this.activeLevelIndex + 1) * 1000;
    const efficiencyBonus = Math.max(0, 1200 - this.moveCount * 12);
    return levelBase + efficiencyBonus;
  }

  private submitFinalScore(score: number): void {
    const submitScore = (window as unknown as { submitScore?: (value: number) => void }).submitScore;
    if (typeof submitScore !== 'function') return;
    try {
      submitScore(Math.max(0, Math.round(score)));
    } catch {
      // Ignore bridge errors so game flow never breaks.
    }
  }

  private resolvePlayableLevelId(requestedLevelId: string): string {
    const levels = listLevels();
    if (levels.length === 0) {
      return requestedLevelId;
    }

    const requestedIndex = levels.findIndex(level => level.id === requestedLevelId);
    const normalizedRequestedIndex = requestedIndex >= 0 ? requestedIndex : 0;
    const progressByLevelId = getAllLevelProgress();
    const unlockedThroughLevel = computeSequentialUnlockedLevelCount(
      levels.map(level => level.id),
      progressByLevelId,
    );
    const maxUnlockedIndex = Math.max(0, unlockedThroughLevel - 1);
    const playableLevelIndex = Math.min(normalizedRequestedIndex, maxUnlockedIndex);
    return levels[playableLevelIndex]?.id ?? levels[0].id;
  }

  create(data?: GameSceneStartData): void {
    (window as any).gameScene = this;
    this.cameras.main.roundPixels = true;
    this.theme = buildGameTheme();
    this.settingsState = readAppSettings();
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
    const requestedLevelId = data?.levelId ?? this.preloadLevelId ?? DEFAULT_LEVEL_ID;
    const playableLevelId = this.resolvePlayableLevelId(requestedLevelId);
    this.preloadLevelId = playableLevelId;
    const requestedLevelIndex = this.availableLevels.findIndex(level => level.id === playableLevelId);
    this.activeLevelIndex = requestedLevelIndex >= 0 ? requestedLevelIndex : 0;
    this.activeLevel = this.availableLevels[this.activeLevelIndex];
    this.activeThemeFolder = TILE_THEME_SEQUENCE[this.activeLevelIndex % TILE_THEME_SEQUENCE.length].folder;

    const { width, height } = this.scale.gameSize;
    this.background = this.add.image(width / 2, height / 2, this.preloadThemeBackgroundKey).setDepth(-100);
    this.background.setScrollFactor(0);

    this.board = new Board(this, (tile) => this.selectionManager.onTileClick(tile));
    this.selectionManager = new SelectionManager(this, this.board);
    this.board.build(width, height, this.activeLevel);
    this.createUiLayer();
    this.updateMoveText();
    this.updateLevelText();
    this.updateRotationTurnsText();
    this.refreshSettingsRows();
    this.syncAmbienceState();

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
    this.events.on('pair:impact', this.handlePairImpact, this);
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
    this.board.resize(width, height);
    this.layout(width, height);
  }

  private handleMoveMade(): void {
    this.moveCount += 1;
    this.updateMoveText();
    this.updateRotationTurnsText();
    this.syncUndoButtonState();
    this.syncHintButtonState();
  }

  private handleTileSelected(): void {
    this.playSfx(SFX_ASSETS.tileSelect);
  }

  private handlePairMatch(): void {
    this.playSfx(SFX_ASSETS.pairMatch);
    this.triggerHaptic('medium');
  }

  private handlePairImpact(firstTileId?: number, secondTileId?: number): void {
    this.playSfx(SFX_ASSETS.pairCollisionImpact);
    const firstTile =
      typeof firstTileId === 'number'
        ? this.board.getTileById(firstTileId)
        : undefined;
    const secondTile =
      typeof secondTileId === 'number'
        ? this.board.getTileById(secondTileId)
        : undefined;

    if (firstTile && secondTile) {
      const impactX = (firstTile.worldX + secondTile.worldX) / 2;
      const impactY = (firstTile.worldY + secondTile.worldY) / 2;
      this.playMatchBurstVfx(impactX, impactY);
    }

    this.playSoftScreenPulse(this.theme.colors.gold, 0.13);
  }

  private handlePairMismatch(): void {
    this.playSfx(SFX_ASSETS.pairMismatch);
    this.triggerHaptic('error');
  }

  private handleLayerUncover(revealedTileIds?: number[] | number): void {
    this.playSfx(SFX_ASSETS.layerUncover);
    const ids = Array.isArray(revealedTileIds) ? revealedTileIds : [];
    if (ids.length > 0) {
      this.playLayerRevealPopVfx(ids);
    }
    this.playSoftScreenPulse(this.theme.colors.jade, 0.09);
  }

  private playMatchBurstVfx(centerX: number, centerY: number): void {
    const ring = this.add.circle(centerX, centerY, 12, this.theme.colors.gold, 0)
      .setStrokeStyle(2, this.theme.colors.gold, 0.94)
      .setDepth(GAMEPLAY_VFX_DEPTH)
      .setScale(0.74);
    const core = this.add.circle(centerX, centerY, 7, this.theme.colors.paper, 0.9)
      .setDepth(GAMEPLAY_VFX_DEPTH + 1)
      .setScale(0.94);

    this.tweens.add({
      targets: ring,
      scaleX: 2.2,
      scaleY: 2.2,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        ring.destroy();
      },
    });
    this.tweens.add({
      targets: core,
      scaleX: 0.36,
      scaleY: 0.36,
      alpha: 0,
      duration: 180,
      ease: 'Sine.easeOut',
      onComplete: () => {
        core.destroy();
      },
    });

    const sparkCount = this.settingsState.cinematicMotion ? 8 : 5;
    for (let i = 0; i < sparkCount; i++) {
      const angle = Phaser.Math.DegToRad(i * (360 / sparkCount) + Phaser.Math.Between(-9, 9));
      const spark = this.add.rectangle(centerX, centerY, 3, 12, this.theme.colors.gold, 0.96)
        .setDepth(GAMEPLAY_VFX_DEPTH + 2)
        .setOrigin(0.5)
        .setRotation(angle)
        .setScale(1, 1);

      const travelDistance = Phaser.Math.Between(18, 40);
      const targetX = centerX + Math.cos(angle) * travelDistance;
      const targetY = centerY + Math.sin(angle) * travelDistance;

      this.tweens.add({
        targets: spark,
        x: targetX,
        y: targetY,
        alpha: 0,
        scaleX: Phaser.Math.FloatBetween(0.45, 0.72),
        scaleY: Phaser.Math.FloatBetween(0.24, 0.38),
        duration: Phaser.Math.Between(150, 230),
        ease: 'Cubic.easeOut',
        onComplete: () => {
          spark.destroy();
        },
      });
    }
  }

  private playLayerRevealPopVfx(revealedTileIds: number[]): void {
    const revealTiles: Tile[] = [];
    const maxTileCount = this.settingsState.cinematicMotion ? 8 : 5;
    for (const tileId of revealedTileIds) {
      const tile = this.board.getTileById(tileId);
      if (!tile || tile.isRemoved) continue;
      revealTiles.push(tile);
      if (revealTiles.length >= maxTileCount) break;
    }

    if (revealTiles.length === 0) return;

    for (const tile of revealTiles) {
      const pop = this.add.rectangle(
        tile.worldX,
        tile.worldY,
        Math.max(16, Math.round(tile.width * 0.76)),
        Math.max(16, Math.round(tile.height * 0.76)),
        this.theme.colors.gold,
        0,
      )
        .setDepth(GAMEPLAY_VFX_DEPTH)
        .setScale(0.9);

      this.tweens.add({
        targets: pop,
        scaleX: 1.08,
        scaleY: 1.08,
        alpha: 0.24,
        yoyo: true,
        duration: 120,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          pop.destroy();
        },
      });
    }

    let sumX = 0;
    let sumY = 0;
    for (const tile of revealTiles) {
      sumX += tile.worldX;
      sumY += tile.worldY;
    }
    const centerX = sumX / revealTiles.length;
    const centerY = sumY / revealTiles.length;
    const crest = this.add.circle(centerX, centerY, 12, this.theme.colors.jade, 0.22)
      .setDepth(GAMEPLAY_VFX_DEPTH + 1)
      .setScale(0.84);
    this.tweens.add({
      targets: crest,
      scaleX: 2.1,
      scaleY: 2.1,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        crest.destroy();
      },
    });
  }

  private playSoftScreenPulse(color: number, strength: number): void {
    const pulseAlpha = Phaser.Math.Clamp(strength, 0.05, 0.2);
    this.tweens.killTweensOf(this.gameplayPulseOverlay);
    this.gameplayPulseOverlay
      .setFillStyle(color, 1)
      .setVisible(true)
      .setAlpha(0);

    this.tweens.add({
      targets: this.gameplayPulseOverlay,
      alpha: pulseAlpha,
      duration: this.settingsState.cinematicMotion ? 86 : 72,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.gameplayPulseOverlay.setAlpha(0).setVisible(false);
      },
    });
  }

  private handleBoardCleared(): void {
    this.successfulMatchCount = 0;
    this.rotationPending = false;
    this.rotationInProgress = false;
    this.updateRotationTurnsText();
    this.hideStalemateOverlay();
    this.toggleSettingsMenu(false);
    this.syncUndoButtonState();
    this.syncHintButtonState();
    this.playSfx(SFX_ASSETS.puzzleComplete);
    this.triggerHaptic('success');
    recordLevelCompletion(this.activeLevel.id);
    const submittedScore = this.computeCompletionScore();
    this.submitFinalScore(submittedScore);
    this.showLevelCompleteOverlay();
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
      if (this.tryRescueStalemate()) {
        this.hideStalemateOverlay();
        this.syncUndoButtonState();
        this.syncHintButtonState();
        return;
      }
      this.showStalemateOverlay();
      return;
    }
    this.hideStalemateOverlay();
  }

  private tryRescueStalemate(): boolean {
    const rescuedPair = this.board.rescueStalemate();
    if (!rescuedPair) {
      return false;
    }

    this.playSfx(SFX_ASSETS.hintReveal);
    const pulseDuration = Math.max(320, Math.round(HINT_REVEAL_DURATION * 0.72));
    const [first, second] = rescuedPair;
    first.playHintPulse(pulseDuration, 1);
    second.playHintPulse(pulseDuration, -1);
    return true;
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
    this.updateRotationTurnsText();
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
    this.updateRotationTurnsText();
    this.input.enabled = false;
    this.syncUndoButtonState();
    this.syncHintButtonState();

    this.playRotationTelegraph(() => {
      this.playSfx(SFX_ASSETS.boardRotate);
      this.triggerHaptic('heavy');
      const quarterTurns = this.activeLevel.rotationStepDegrees === 90 ? 1 : 2;
      const started = this.board.rotateLayoutByQuarterTurns(quarterTurns, ROTATION_ANIM_DURATION, () => {
        this.rotationInProgress = false;
        this.updateRotationTurnsText();
        this.input.enabled = !this.hintInProgress;
        this.syncUndoButtonState();
        this.syncHintButtonState();
        this.evaluateStalemate();
      });

      if (started) return;

      this.rotationInProgress = false;
      this.updateRotationTurnsText();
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

    this.rotationCompass.setVisible(true).setAlpha(0.34).setScale(0.9);
    this.rotationCompassNeedle.setAngle(-24);

    const compassPulseDuration = Math.max(90, Math.round(ROTATION_TELEGRAPH_DURATION * 0.46));
    const needleSweepDuration = Math.max(90, Math.round(ROTATION_TELEGRAPH_DURATION * 0.42));

    this.tweens.add({
      targets: this.rotationCompass,
      alpha: 0.98,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: compassPulseDuration,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });

    this.tweens.add({
      targets: this.rotationCompassNeedle,
      angle: 24,
      duration: needleSweepDuration,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });

    this.rotationTelegraphTimer = this.time.delayedCall(ROTATION_TELEGRAPH_DURATION, () => {
      this.rotationTelegraphTimer = undefined;
      this.tweens.killTweensOf([this.rotationCompass, this.rotationCompassNeedle]);
      this.rotationCompass.setVisible(false).setAlpha(0.92).setScale(1);
      this.rotationCompassNeedle.setAngle(0);
      onComplete();
    });
  }

  private handleStalemateRestartPressed(): void {
    this.restartWithLevel(this.activeLevel.id);
  }

  private handleBackPressed(): void {
    this.scene.start('MainMenuScene', { levelId: this.activeLevel.id });
  }

  private handleStalemateUndoPressed(): void {
    this.handleUndoPressed();
  }

  private handleStalemateExitPressed(): void {
    this.handleBackPressed();
  }

  private showLevelCompleteOverlay(): void {
    this.levelCompleteOpen = true;
    this.levelCompleteMovesText.setText(`${this.moveCount}`);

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
    this.handleBackPressed();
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

    this.playHintIconShake();
    this.moveCount += HINT_MOVE_PENALTY;
    this.updateMoveText();
    this.hintInProgress = true;
    this.input.enabled = false;
    this.syncHintButtonState();
    this.syncUndoButtonState();
    this.playSfx(SFX_ASSETS.hintReveal);
    this.triggerHaptic('medium');

    const [first, second] = hintPair;
    first.playHintPulse(HINT_REVEAL_DURATION, 1);
    second.playHintPulse(HINT_REVEAL_DURATION, -1);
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

  private playHintIconShake(): void {
    const icon = this.hintButton.icon;
    this.tweens.killTweensOf(icon);
    icon.setAngle(-15);
    this.tweens.add({
      targets: icon,
      angle: 15,
      duration: 56,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        if (!icon.active) return;
        icon.setAngle(0);
      },
    });
  }

  private handleUndoPressed(): void {
    if (this.levelCompleteOpen) return;
    if (!this.selectionManager.canUndo()) {
      this.syncUndoButtonState();
      return;
    }

    this.hideStalemateOverlay();
    this.playUndoIconSpin();
    this.playSfx(SFX_ASSETS.undoRewind);
    this.triggerHaptic('light');
    this.selectionManager.undoLastMove();
  }

  private playUndoIconSpin(): void {
    const icon = this.undoButton.icon;
    this.tweens.killTweensOf(icon);
    icon.setAngle(0);
    this.tweens.add({
      targets: icon,
      angle: -360,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!icon.active) return;
        icon.setAngle(0);
      },
    });
  }

  private handleUndoApplied(): void {
    this.moveCount += UNDO_MOVE_PENALTY;
    this.updateMoveText();
    this.updateRotationTurnsText();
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
    this.setHudIconButtonEnabled(this.undoButton, canUndo);
  }

  private syncHintButtonState(): void {
    const canHint = !this.stalemateOpen && !this.levelCompleteOpen && this.canUseHint();
    this.setHudIconButtonEnabled(this.hintButton, canHint);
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
    this.events.off('pair:impact', this.handlePairImpact, this);
    this.events.off('pair:mismatch', this.handlePairMismatch, this);
    this.events.off('layer:uncover', this.handleLayerUncover, this);
    this.rotationTelegraphTimer?.remove(false);
    this.rotationTelegraphTimer = undefined;
    this.tweens.killTweensOf([
      this.gameplayPulseOverlay,
      this.rotationCompass,
      this.rotationCompassNeedle,
      this.backButton.bg,
      this.backButton.ring,
      this.backButton.icon,
      this.settingsButton.bg,
      this.settingsButton.ring,
      this.settingsButton.icon,
      this.undoButton.bg,
      this.undoButton.ring,
      this.undoButton.icon,
      this.hintButton.bg,
      this.hintButton.ring,
      this.hintButton.icon,
      this.settingsCloseBg,
      this.settingsCloseRing,
      this.settingsCloseIcon,
      this.stalemateOverlay,
      this.stalematePanel,
      this.stalematePanelShadow,
      this.stalematePanelBg,
      this.stalematePanelInner,
      this.stalemateAccentBar,
      this.stalemateTitle,
      this.stalemateSubtitle,
      this.stalemateBodyText,
      this.stalemateRestartButton.bg,
      this.stalemateRestartButton.text,
      this.stalemateUndoButton.bg,
      this.stalemateUndoButton.text,
      this.stalemateExitButton.bg,
      this.stalemateExitButton.text,
      this.levelCompleteOverlay,
      this.levelCompletePanel,
      this.levelCompletePanelShadow,
      this.levelCompletePanelBg,
      this.levelCompletePanelInner,
      this.levelCompleteAccentBar,
      this.levelCompleteTitle,
      this.levelCompleteSubtitle,
      this.levelCompleteSummaryBg,
      this.levelCompleteSummaryInner,
      this.levelCompleteMovesLabel,
      this.levelCompleteMovesText,
      this.levelCompleteNextButton.bg,
      this.levelCompleteNextButton.text,
      this.levelCompleteReplayButton.bg,
      this.levelCompleteReplayButton.text,
      this.levelCompleteMenuButton.bg,
      this.levelCompleteMenuButton.text,
    ]);
    this.gameplayPulseOverlay.setAlpha(0).setVisible(false);
    this.stalemateOpen = false;
    this.levelCompleteOpen = false;
    this.rotationPending = false;
    this.rotationInProgress = false;
    this.hintInProgress = false;
    this.stopAmbience();
    this.input.enabled = true;
  }

  private createUiLayer(): void {
    this.gameplayPulseOverlay = this.add.rectangle(0, 0, 10, 10, this.theme.colors.gold, 1)
      .setDepth(GAMEPLAY_PULSE_DEPTH)
      .setVisible(false)
      .setAlpha(0);

    this.hudStatsShadow = this.add.rectangle(0, 0, 320, 110, this.theme.colors.ink900, 0.16)
      .setDepth(296);
    this.hudStatsBg = this.add.rectangle(0, 0, 312, 102, this.theme.colors.lacquer, 0.84)
      .setDepth(297);
    this.hudStatsBorder = this.add.rectangle(0, 0, 312, 102, this.theme.colors.ink700, 0)
      .setDepth(298)
      .setStrokeStyle(2, this.theme.colors.gold, 0.9);
    this.hudStatsDivider = this.add.rectangle(0, 0, 2, 60, this.theme.colors.gold, 0.64)
      .setDepth(299);
    this.hudStatsDividerTopDot = this.add.circle(0, 0, 3, this.theme.colors.paperDeep, 0.92)
      .setStrokeStyle(1, this.theme.colors.gold, 0.9)
      .setDepth(299);
    this.hudStatsDividerBottomDot = this.add.circle(0, 0, 3, this.theme.colors.paperDeep, 0.92)
      .setStrokeStyle(1, this.theme.colors.gold, 0.9)
      .setDepth(299);

    this.moveText = this.add.text(0, 0, '0', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '30px',
      fontStyle: 'bold',
      color: this.theme.text.light,
      stroke: '#130d0c',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(300);

    this.levelText = this.add.text(0, 0, 'MOVES', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '18px',
      fontStyle: 'bold',
      color: this.theme.text.muted,
      stroke: '#130d0c',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(300);

    this.rotationTurnsText = this.add.text(0, 0, `${ROTATION_MATCH_INTERVAL}`, {
      fontFamily: this.theme.fonts.ui,
      fontSize: '30px',
      fontStyle: 'bold',
      color: this.theme.text.light,
      stroke: '#130d0c',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(300);

    this.rotationLabelText = this.add.text(0, 0, 'ROTATE', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '18px',
      fontStyle: 'bold',
      color: this.theme.text.muted,
      stroke: '#130d0c',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(300);

    const compassOuter = this.add.circle(0, 0, 15, this.theme.colors.ink700, 0.92)
      .setStrokeStyle(2, this.theme.colors.gold, 0.84);
    const compassInner = this.add.circle(0, 0, 3, this.theme.colors.paper, 0.94);
    this.rotationCompassNeedle = this.add.rectangle(0, -2, 3, 14, this.theme.colors.vermillion, 1)
      .setOrigin(0.5, 0.8);
    this.rotationCompass = this.add.container(0, 0, [compassOuter, this.rotationCompassNeedle, compassInner])
      .setDepth(309)
      .setAlpha(0.92)
      .setVisible(false);

    this.backButton = this.createHudIconButton(
      GameScene.HUD_ICON_BACK_KEY,
      () => this.handleBackPressed(),
      {
        enabledFill: this.theme.colors.ink900,
        enabledStroke: this.theme.colors.paperDeep,
        disabledFill: this.theme.colors.ink700,
        disabledStroke: this.theme.colors.paperDeep,
        iconEnabledAlpha: 0.92,
      },
    );
    this.settingsButton = this.createHudIconButton(
      GameScene.HUD_ICON_SETTINGS_KEY,
      () => this.toggleSettingsMenu(),
      {
        enabledFill: this.theme.colors.ink900,
        enabledStroke: this.theme.colors.paperDeep,
        disabledFill: this.theme.colors.ink700,
        disabledStroke: this.theme.colors.paperDeep,
        iconEnabledAlpha: 0.92,
      },
    );
    this.undoButton = this.createHudIconButton(
      GameScene.HUD_ICON_UNDO_KEY,
      () => this.handleUndoPressed(),
      {
        enabledFill: this.theme.colors.ink900,
        enabledStroke: this.theme.colors.paperDeep,
        disabledFill: this.theme.colors.ink700,
        disabledStroke: this.theme.colors.paperDeep,
        iconEnabledAlpha: 0.92,
        iconDisabledAlpha: 0.5,
      },
    );
    this.hintButton = this.createHudIconButton(
      GameScene.HUD_ICON_HINT_KEY,
      () => this.handleHintPressed(),
      {
        enabledFill: this.theme.colors.ink900,
        enabledStroke: this.theme.colors.paperDeep,
        disabledFill: this.theme.colors.ink700,
        disabledStroke: this.theme.colors.paperDeep,
        iconEnabledAlpha: 0.92,
        iconDisabledAlpha: 0.5,
      },
    );
    this.setHudIconButtonEnabled(this.backButton, true);
    this.setHudIconButtonEnabled(this.settingsButton, true);

    this.settingsOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.58)
      .setDepth(500)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.settingsOverlay.on('pointerdown', () => this.toggleSettingsMenu(false));

    this.settingsPanel = this.add.container(0, 0).setDepth(510).setVisible(false).setAlpha(0);
    this.settingsPanelBg = this.add.rectangle(0, 0, 340, 250, this.theme.colors.ink700, 0.97)
      .setStrokeStyle(2, this.theme.colors.gold, 0.88)
      .setInteractive();
    this.settingsTitle = this.add.text(0, 0, 'Settings', {
      fontFamily: this.theme.fonts.display,
      fontSize: '24px',
      color: this.theme.text.light,
      fontStyle: 'bold',
      stroke: '#130d0c',
      strokeThickness: 2,
    }).setOrigin(0.5);

    this.settingsCloseRing = this.add.circle(0, 0, 24, this.theme.colors.gold, 0)
      .setStrokeStyle(1, this.theme.colors.gold, 0.28);
    this.settingsCloseBg = this.add.circle(0, 0, 20, 0x291b18, 0.96)
      .setStrokeStyle(2, this.theme.colors.gold, 0.92)
      .setInteractive({ useHandCursor: true });
    this.settingsCloseIcon = this.add.image(0, 0, GameScene.SETTINGS_CLOSE_ICON_KEY)
      .setOrigin(0.5)
      .setAlpha(0.95);
    const applySettingsCloseHover = (hovered: boolean): void => {
      this.settingsCloseBg.setFillStyle(0x291b18, hovered ? 1 : 0.96);
      this.settingsCloseBg.setStrokeStyle(2, this.theme.colors.gold, hovered ? 1 : 0.92);
      this.settingsCloseRing.setStrokeStyle(1, this.theme.colors.gold, hovered ? 0.56 : 0.28);
      this.settingsCloseIcon.setAlpha(hovered ? 1 : 0.95);
    };
    this.settingsCloseBg.on('pointerover', () => applySettingsCloseHover(true));
    this.settingsCloseBg.on('pointerout', () => applySettingsCloseHover(false));
    this.settingsCloseBg.on('pointerdown', () => {
      this.tweens.add({
        targets: [this.settingsCloseBg, this.settingsCloseRing, this.settingsCloseIcon],
        scaleX: 0.94,
        scaleY: 0.94,
        duration: 70,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
      this.toggleSettingsMenu(false);
    });

    this.settingsPanel.add([
      this.settingsPanelBg,
      this.settingsTitle,
      this.settingsCloseRing,
      this.settingsCloseBg,
      this.settingsCloseIcon,
    ]);

    this.stalemateOverlay = this.add.rectangle(0, 0, 10, 10, 0x060403, 0.74)
      .setDepth(520)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.stalematePanel = this.add.container(0, 0).setDepth(530).setVisible(false).setAlpha(0);
    this.stalematePanelShadow = this.add.rectangle(0, 0, 380, 320, this.theme.colors.ink900, 0.42);
    this.stalematePanelBg = this.add.rectangle(0, 0, 380, 320, this.theme.colors.ink700, 0.97)
      .setStrokeStyle(2, this.theme.colors.gold, 0.9)
      .setInteractive();
    this.stalematePanelInner = this.add.rectangle(0, 0, 348, 286, 0x000000, 0)
      .setStrokeStyle(1, this.theme.colors.paperDeep, 0.34);
    this.stalemateAccentBar = this.add.rectangle(0, 0, 230, 6, this.theme.colors.gold, 0.8);
    this.stalemateTitle = this.add.text(0, 0, 'No More Moves', {
      fontFamily: this.theme.fonts.display,
      fontSize: '34px',
      fontStyle: 'bold',
      color: this.theme.text.accent,
      stroke: '#130d0c',
      strokeThickness: 3,
    }).setOrigin(0.5);
    this.stalemateSubtitle = this.add.text(0, 0, 'Board is locked right now', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '19px',
      color: this.theme.text.light,
    }).setOrigin(0.5);
    this.stalemateBodyText = this.add.text(0, 0, 'Use Hint or Undo to reveal a fresh pair.', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '17px',
      color: this.theme.text.muted,
      align: 'center',
    }).setOrigin(0.5);

    this.stalemateRestartButton = this.createActionButton(
      'Retry Level',
      () => this.handleStalemateRestartPressed(),
      this.theme.colors.indigo,
      this.theme.colors.gold,
      this.theme.colors.ink700,
      this.theme.colors.paperDeep,
    );
    this.stalemateUndoButton = this.createActionButton(
      'Use Undo (+3)',
      () => this.handleStalemateUndoPressed(),
      this.theme.colors.jade,
      this.theme.colors.gold,
      this.theme.colors.ink700,
      this.theme.colors.paperDeep,
    );
    this.stalemateExitButton = this.createActionButton(
      'Exit Menu',
      () => this.handleStalemateExitPressed(),
      this.theme.colors.vermillion,
      this.theme.colors.gold,
      this.theme.colors.ink700,
      this.theme.colors.paperDeep,
    );
    this.stalemateButtonOrder = [
      this.stalemateRestartButton,
      this.stalemateUndoButton,
      this.stalemateExitButton,
    ];

    this.stalematePanel.add([
      this.stalematePanelShadow,
      this.stalematePanelBg,
      this.stalematePanelInner,
      this.stalemateAccentBar,
      this.stalemateTitle,
      this.stalemateSubtitle,
      this.stalemateBodyText,
      this.stalemateRestartButton.bg,
      this.stalemateRestartButton.text,
      this.stalemateUndoButton.bg,
      this.stalemateUndoButton.text,
      this.stalemateExitButton.bg,
      this.stalemateExitButton.text,
    ]);

    this.levelCompleteOverlay = this.add.rectangle(0, 0, 10, 10, 0x060403, 0.74)
      .setDepth(540)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true });
    this.levelCompletePanel = this.add.container(0, 0).setDepth(550).setVisible(false).setAlpha(0);
    this.levelCompletePanelShadow = this.add.rectangle(0, 0, 390, 360, this.theme.colors.ink900, 0.42);
    this.levelCompletePanelBg = this.add.rectangle(0, 0, 390, 360, this.theme.colors.ink700, 0.97)
      .setStrokeStyle(2, this.theme.colors.gold, 0.9)
      .setInteractive();
    this.levelCompletePanelInner = this.add.rectangle(0, 0, 360, 324, 0x000000, 0)
      .setStrokeStyle(1, this.theme.colors.paperDeep, 0.34);
    this.levelCompleteAccentBar = this.add.rectangle(0, 0, 244, 6, this.theme.colors.gold, 0.82);
    this.levelCompleteTitle = this.add.text(0, 0, 'Level Complete', {
      fontFamily: this.theme.fonts.display,
      fontSize: '34px',
      fontStyle: 'bold',
      color: this.theme.text.accent,
      stroke: '#130d0c',
      strokeThickness: 3,
    }).setOrigin(0.5);
    this.levelCompleteSubtitle = this.add.text(0, 0, 'Clean finish. Keep the rhythm.', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '19px',
      color: this.theme.text.light,
    }).setOrigin(0.5);
    this.levelCompleteSummaryBg = this.add.rectangle(0, 0, 320, 120, this.theme.colors.lacquer, 0.62)
      .setStrokeStyle(2, this.theme.colors.gold, 0.52);
    this.levelCompleteSummaryInner = this.add.rectangle(0, 0, 300, 104, 0x000000, 0)
      .setStrokeStyle(1, this.theme.colors.paperDeep, 0.36);
    this.levelCompleteMovesLabel = this.add.text(0, 0, 'MOVES', {
      fontFamily: this.theme.fonts.ui,
      fontSize: '15px',
      color: this.theme.text.muted,
      fontStyle: 'bold',
      align: 'center',
    }).setOrigin(0.5);
    this.levelCompleteMovesText = this.add.text(0, 0, '0', {
      fontFamily: this.theme.fonts.display,
      fontSize: '34px',
      color: this.theme.text.light,
      fontStyle: 'bold',
      align: 'center',
    }).setOrigin(0.5);

    this.levelCompleteNextButton = this.createActionButton(
      'Next Level',
      () => this.handleLevelCompleteNextPressed(),
      this.theme.colors.jade,
      this.theme.colors.gold,
      this.theme.colors.ink700,
      this.theme.colors.paperDeep,
    );
    this.levelCompleteReplayButton = this.createActionButton(
      'Replay Level',
      () => this.handleLevelCompleteReplayPressed(),
      this.theme.colors.indigo,
      this.theme.colors.gold,
      this.theme.colors.ink700,
      this.theme.colors.paperDeep,
    );
    this.levelCompleteMenuButton = this.createActionButton(
      'Main Menu',
      () => this.handleLevelCompleteMenuPressed(),
      this.theme.colors.vermillion,
      this.theme.colors.gold,
      this.theme.colors.ink700,
      this.theme.colors.paperDeep,
    );
    this.levelCompleteButtonOrder = [
      this.levelCompleteNextButton,
      this.levelCompleteReplayButton,
      this.levelCompleteMenuButton,
    ];

    this.levelCompletePanel.add([
      this.levelCompletePanelShadow,
      this.levelCompletePanelBg,
      this.levelCompletePanelInner,
      this.levelCompleteAccentBar,
      this.levelCompleteTitle,
      this.levelCompleteSubtitle,
      this.levelCompleteSummaryBg,
      this.levelCompleteSummaryInner,
      this.levelCompleteMovesLabel,
      this.levelCompleteMovesText,
      this.levelCompleteNextButton.bg,
      this.levelCompleteNextButton.text,
      this.levelCompleteReplayButton.bg,
      this.levelCompleteReplayButton.text,
      this.levelCompleteMenuButton.bg,
      this.levelCompleteMenuButton.text,
    ]);

    this.settingsRows = APP_SETTING_ITEMS.map(setting =>
      this.createSettingsRow(setting.key, setting.label),
    );
  }

  private createHudIconButton(
    iconKey: string,
    onPress: () => void,
    palette: {
      enabledFill: number;
      enabledStroke: number;
      disabledFill: number;
      disabledStroke: number;
      iconEnabledAlpha?: number;
      iconDisabledAlpha?: number;
      frameless?: boolean;
    },
  ): HudIconButtonUI {
    const frameless = palette.frameless ?? false;
    const ring = this.add.circle(0, 0, 24, this.theme.colors.gold, 0)
      .setStrokeStyle(1, this.theme.colors.gold, 0.24)
      .setDepth(312);
    const bg = this.add.circle(0, 0, 20, palette.enabledFill, 0.9)
      .setStrokeStyle(1, palette.enabledStroke, 0.84)
      .setDepth(313);
    const icon = this.add.image(0, 0, iconKey)
      .setOrigin(0.5)
      .setDepth(314)
      .setAlpha(palette.iconEnabledAlpha ?? 0.95)
      .setTint(this.theme.colors.paper);
    const hitZone = this.add.zone(0, 0, 56, 56)
      .setDepth(315)
      .setInteractive({ useHandCursor: true });

    const button: HudIconButtonUI = {
      ring,
      bg,
      icon,
      hitZone,
      enabledFill: palette.enabledFill,
      enabledStroke: palette.enabledStroke,
      disabledFill: palette.disabledFill,
      disabledStroke: palette.disabledStroke,
      iconEnabledAlpha: palette.iconEnabledAlpha ?? 0.95,
      iconDisabledAlpha: palette.iconDisabledAlpha ?? 0.52,
      frameless,
      enabled: true,
    };
    if (frameless) {
      button.bg.setAlpha(0);
      button.ring.setAlpha(0);
    }

    hitZone.on('pointerover', () => this.setHudIconButtonHover(button, true));
    hitZone.on('pointerout', () => this.setHudIconButtonHover(button, false));
    hitZone.on('pointerdown', () => {
      if (!button.enabled) return;
      onPress();
    });
    return button;
  }

  private setHudIconButtonHover(button: HudIconButtonUI, hovered: boolean): void {
    if (button.frameless) {
      if (!button.enabled) return;
      button.icon.setAlpha(hovered ? 1 : button.iconEnabledAlpha);
      return;
    }
    if (!button.enabled) {
      button.bg.setFillStyle(button.disabledFill, 0.92);
      button.bg.setStrokeStyle(1, button.disabledStroke, 0.68);
      button.ring.setStrokeStyle(1, this.theme.colors.paperDeep, 0.16);
      button.icon.setAlpha(button.iconDisabledAlpha);
      return;
    }
    button.bg.setFillStyle(button.enabledFill, hovered ? 0.96 : 0.9);
    button.bg.setStrokeStyle(1, button.enabledStroke, hovered ? 0.96 : 0.84);
    button.ring.setStrokeStyle(1, this.theme.colors.gold, hovered ? 0.38 : 0.24);
    button.icon.setAlpha(hovered ? 0.98 : button.iconEnabledAlpha);
  }

  private setHudIconButtonEnabled(button: HudIconButtonUI, enabled: boolean): void {
    button.enabled = enabled;
    if (button.frameless) {
      button.icon.setAlpha(enabled ? button.iconEnabledAlpha : button.iconDisabledAlpha);
      button.bg.setAlpha(0);
      button.ring.setAlpha(0);
      if (enabled) {
        button.hitZone.setInteractive({ useHandCursor: true });
      } else {
        button.hitZone.disableInteractive();
      }
      return;
    }
    if (enabled) {
      button.bg.setFillStyle(button.enabledFill, 0.9);
      button.bg.setStrokeStyle(1, button.enabledStroke, 0.84);
      button.ring.setStrokeStyle(1, this.theme.colors.gold, 0.24);
      button.icon.setAlpha(button.iconEnabledAlpha);
      button.bg.setAlpha(1);
      button.ring.setAlpha(1);
      button.hitZone.setInteractive({ useHandCursor: true });
      return;
    }

    button.bg.setFillStyle(button.disabledFill, 0.92);
    button.bg.setStrokeStyle(1, button.disabledStroke, 0.68);
    button.ring.setStrokeStyle(1, this.theme.colors.paperDeep, 0.16);
    button.icon.setAlpha(button.iconDisabledAlpha);
    button.bg.setAlpha(1);
    button.ring.setAlpha(1);
    button.hitZone.disableInteractive();
  }

  private createSettingsRow(key: AppSettingKey, labelText: string): SettingsRowUI {
    const rowBg = this.add.rectangle(0, 0, 300, 64, this.theme.colors.ink900, 0.36)
      .setStrokeStyle(1, this.theme.colors.gold, 0.42)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(0, 0, labelText, {
      fontFamily: this.theme.fonts.display,
      fontSize: '20px',
      color: this.theme.text.light,
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const toggleZone = this.add.zone(0, 0, 96, 46).setInteractive({ useHandCursor: true });
    const toggleTrack = this.add.rectangle(0, 0, 66, 28, 0x291b18, 0.98)
      .setStrokeStyle(1, this.theme.colors.gold, 0.92);
    const toggleKnobShadow = this.add.circle(0, 0, 10, this.theme.colors.ink900, 0.34);
    const toggleKnob = this.add.circle(0, 0, 9, this.theme.colors.vermillion, 0.98);

    const onPress = (): void => {
      this.toggleSetting(key);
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

  private createActionButton(
    labelText: string,
    onPress: () => void,
    enabledFill: number,
    enabledStroke: number,
    disabledFill: number,
    disabledStroke: number,
  ): ActionButtonUI {
    const bg = this.add.rectangle(0, 0, 140, 42, enabledFill, 0.94)
      .setStrokeStyle(2, enabledStroke, 0.95)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(0, 0, labelText, {
      fontFamily: this.theme.fonts.ui,
      fontSize: '17px',
      color: this.theme.text.warm,
      fontStyle: 'bold',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    bg.setDataEnabled();
    bg.data?.set('enabledFill', enabledFill);
    bg.data?.set('enabledStroke', enabledStroke);
    bg.data?.set('disabledFill', disabledFill);
    bg.data?.set('disabledStroke', disabledStroke);

    const applyHover = (hovered: boolean): void => {
      if (!bg.input?.enabled) return;
      bg.setFillStyle(enabledFill, hovered ? 1 : 0.94);
      bg.setStrokeStyle(2, enabledStroke, hovered ? 1 : 0.95);
      text.setColor(hovered ? this.theme.text.accent : this.theme.text.warm);
    };

    const handlePress = (): void => {
      this.tweens.add({
        targets: [bg, text],
        scaleX: 0.97,
        scaleY: 0.97,
        duration: 72,
        yoyo: true,
        ease: 'Sine.easeInOut',
      });
      onPress();
    };
    bg.on('pointerover', () => applyHover(true));
    bg.on('pointerout', () => applyHover(false));
    text.on('pointerover', () => applyHover(true));
    text.on('pointerout', () => applyHover(false));
    bg.on('pointerdown', handlePress);
    text.on('pointerdown', handlePress);
    return { bg, text };
  }

  private setActionButtonEnabled(button: ActionButtonUI, enabled: boolean): void {
    const enabledFill = button.bg.getData('enabledFill') as number;
    const enabledStroke = button.bg.getData('enabledStroke') as number;
    const disabledFill = button.bg.getData('disabledFill') as number;
    const disabledStroke = button.bg.getData('disabledStroke') as number;

    if (enabled) {
      button.bg.setFillStyle(enabledFill, 0.94);
      button.bg.setStrokeStyle(2, enabledStroke, 0.95);
      button.bg.setAlpha(1);
      button.text.setAlpha(1);
      button.text.setColor(this.theme.text.warm);
      button.bg.setInteractive({ useHandCursor: true });
      button.text.setInteractive({ useHandCursor: true });
      return;
    }

    button.bg.setFillStyle(disabledFill, 0.82);
    button.bg.setStrokeStyle(2, disabledStroke, 0.72);
    button.bg.setAlpha(0.92);
    button.text.setAlpha(0.58);
    button.text.setColor(this.theme.text.muted);
    button.bg.disableInteractive();
    button.text.disableInteractive();
  }

  private refreshStalemateButtons(): void {
    if (!this.stalemateOpen) return;

    this.setActionButtonEnabled(this.stalemateRestartButton, true);
    this.setActionButtonEnabled(this.stalemateExitButton, true);
    this.setActionButtonEnabled(this.stalemateUndoButton, this.selectionManager.canUndo());
  }

  private toggleSetting(key: AppSettingKey): void {
    this.settingsState[key] = !this.settingsState[key];
    persistAppSettings(this.settingsState);
    if (key === 'music') {
      this.syncAmbienceState();
    }
    this.refreshSettingsRows(true, key);
  }

  private refreshSettingsRows(animateKnob: boolean = false, animatedKey?: AppSettingKey): void {
    for (const row of this.settingsRows) {
      const enabled = this.settingsState[row.key];
      const shouldAnimate = animateKnob && row.key === animatedKey;
      const knobFill = enabled ? 0x4ecf6f : 0x9f2f1f;
      const trackFill = enabled ? this.theme.colors.jade : 0x291b18;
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
    this.moveText.setText(`${this.moveCount}`);
  }

  private updateLevelText(): void {
    this.levelText.setText('MOVES');
    this.rotationLabelText.setText('ROTATE');
  }

  private updateRotationTurnsText(): void {
    const interval = Math.max(1, ROTATION_MATCH_INTERVAL);
    if (this.rotationInProgress || this.rotationPending) {
      this.rotationTurnsText.setText('0');
      return;
    }

    const progress = this.successfulMatchCount % interval;
    const turnsLeft = progress === 0 ? interval : interval - progress;
    this.rotationTurnsText.setText(`${turnsLeft}`);
  }

  private layoutHudIconButton(button: HudIconButtonUI, x: number, y: number, diameter: number): void {
    const radius = Math.round(diameter / 2);
    const bgRadius = Math.max(11, radius - Math.max(1, Math.round(diameter * 0.08)));
    const ringRadius = bgRadius + 1;
    const iconSize = button.frameless
      ? Math.max(20, Math.round(diameter * 0.84))
      : Math.max(16, Math.round(bgRadius * 1.36));
    button.bg.setPosition(x, y);
    button.bg.setRadius(bgRadius);
    button.ring.setPosition(x, y);
    button.ring.setRadius(ringRadius);
    this.fitHudIconToButton(button.icon, x, y, iconSize);
    button.hitZone.setPosition(x, y);
    button.hitZone.setSize(Math.max(42, diameter + 12), Math.max(42, diameter + 12));
  }

  private fitHudIconToButton(
    icon: Phaser.GameObjects.Image,
    centerX: number,
    centerY: number,
    targetIconSize: number,
  ): void {
    const frame = icon.frame;
    const frameWidth = Math.max(1, Math.round(frame.realWidth || frame.width || 1));
    const frameHeight = Math.max(1, Math.round(frame.realHeight || frame.height || 1));
    const metrics = this.resolveHudIconContentMetrics(icon.texture.key, frame, frameWidth, frameHeight);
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

  private resolveHudIconContentMetrics(
    textureKey: string,
    frame: Phaser.Textures.Frame,
    frameWidth: number,
    frameHeight: number,
  ): HudIconContentMetrics {
    const texture = this.textures.get(textureKey);
    const fallback: HudIconContentMetrics = {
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
    const cached = GameScene.HUD_ICON_CONTENT_METRICS_CACHE.get(cacheKey);
    if (cached) {
      return cached;
    }

    if (!sourceImage || typeof document === 'undefined') {
      GameScene.HUD_ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
      return fallback;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = frameWidth;
      canvas.height = frameHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        GameScene.HUD_ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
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
          if (alpha <= HUD_ICON_ALPHA_BOUNDS_THRESHOLD) {
            continue;
          }

          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }

      if (maxX < minX || maxY < minY) {
        GameScene.HUD_ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
        return fallback;
      }

      const contentWidth = Math.max(1, maxX - minX + 1);
      const contentHeight = Math.max(1, maxY - minY + 1);
      const contentCenterX = (minX + maxX + 1) / 2;
      const contentCenterY = (minY + maxY + 1) / 2;
      const frameCenterX = frameWidth / 2;
      const frameCenterY = frameHeight / 2;

      const metrics: HudIconContentMetrics = {
        frameWidth,
        frameHeight,
        contentWidth,
        contentHeight,
        centerOffsetX: frameCenterX - contentCenterX,
        centerOffsetY: frameCenterY - contentCenterY,
      };
      GameScene.HUD_ICON_CONTENT_METRICS_CACHE.set(cacheKey, metrics);
      return metrics;
    } catch {
      GameScene.HUD_ICON_CONTENT_METRICS_CACHE.set(cacheKey, fallback);
      return fallback;
    }
  }

  private isEmbeddedFrame(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }

  private hasPlatformBridge(): boolean {
    if (typeof window === 'undefined') return false;
    const hostWindow = window as unknown as {
      submitScore?: unknown;
      triggerHaptic?: unknown;
      shareRoomCode?: unknown;
    };
    return (
      typeof hostWindow.submitScore === 'function' ||
      typeof hostWindow.triggerHaptic === 'function' ||
      typeof hostWindow.shareRoomCode === 'function'
    );
  }

  private layout(width: number, height: number): void {
    this.cameras.main.setViewport(0, 0, width, height);
    this.layoutBackground(width, height);
    this.gameplayPulseOverlay.setPosition(width / 2, height / 2);
    this.gameplayPulseOverlay.setSize(width, height);
    this.gameplayPulseOverlay.setDisplaySize(width, height);
    const zoom = Math.max(0.0001, this.scale.zoom);
    const cssWidth = width * zoom;
    const cssHeight = height * zoom;
    const isPhone = cssWidth < 900 || cssHeight < 760;
    const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    const isPortrait = cssHeight >= cssWidth;
    const isCompactWidth = cssWidth < 430;
    const isEmbeddedFrame = this.isEmbeddedFrame();
    const isPlatformBridgeActive = this.hasPlatformBridge();
    const shouldUsePlatformSafeTop = isEmbeddedFrame || isPlatformBridgeActive;
    const safeAreaTopCssPx = cssPxToNumber(readCssVar('--safe-area-top', '0px'));
    const safeAreaBottomCssPx = cssPxToNumber(readCssVar('--safe-area-bottom', '0px'));
    const safeAreaTopInset = Math.ceil(safeAreaTopCssPx / zoom);
    const safeAreaBottomInset = Math.ceil(safeAreaBottomCssPx / zoom);
    const platformTopSafePx = (isPhone || isCoarsePointer)
      ? (shouldUsePlatformSafeTop ? 120 : 68)
      : 45;
    const platformBottomSafePx = (isPhone || isCoarsePointer)
      ? (
        shouldUsePlatformSafeTop
          ? (isPortrait ? 28 : 18)
          : (isPortrait ? 12 : 10)
      )
      : 10;
    const uiScale = Phaser.Math.Clamp(
      Math.min(cssWidth / 1320, cssHeight / 880),
      isPhone ? 0.88 : 0.82,
      1.14,
    );
    const ui = (px: number): number => Math.round((px * uiScale) / zoom);
    const platformTopSafeInset = Math.max(
      Math.ceil(platformTopSafePx / zoom),
      safeAreaTopInset + ui(isPhone ? 8 : 6),
    );
    const platformBottomSafeInset = Math.max(
      Math.ceil(platformBottomSafePx / zoom),
      safeAreaBottomInset + ui(isPhone ? 10 : 8),
    );
    const logicalWidth = cssWidth / uiScale;
    const logicalHeight = cssHeight / uiScale;
    const isNarrow = logicalWidth < 760;
    const isShortViewport = logicalHeight < 620;

    const pad = Phaser.Math.Clamp(
      Math.round(Math.min(width, height) * 0.032),
      ui(10),
      ui(30),
    );
    const moveFont = Phaser.Math.Clamp(
      Math.round(Math.min(width, height) * (isNarrow ? 0.048 : 0.043)),
      ui(isPhone ? 24 : 28),
      ui(isPhone ? 44 : 50),
    );
    const statValueFont = Math.round(moveFont * 1.1);
    this.moveText.setFontSize(`${statValueFont}px`);
    this.rotationTurnsText.setFontSize(`${statValueFont}px`);
    const statValueStroke = Math.max(2, Math.round(statValueFont * 0.12));
    this.moveText.setStroke('#130d0c', statValueStroke);
    this.rotationTurnsText.setStroke('#130d0c', statValueStroke);

    const moveLabelFont = Phaser.Math.Clamp(
      Math.round(moveFont * 0.52),
      ui(isPhone ? 14 : 15),
      ui(isPhone ? 26 : 28),
    );
    this.levelText.setVisible(true);
    this.rotationLabelText.setVisible(true);
    this.levelText.setFontSize(`${moveLabelFont}px`);
    this.rotationLabelText.setFontSize(`${moveLabelFont}px`);
    this.levelText.setStroke('#130d0c', Math.max(1, Math.round(moveLabelFont * 0.14)));
    this.rotationLabelText.setStroke('#130d0c', Math.max(1, Math.round(moveLabelFont * 0.14)));

    const valueColumnWidth = Math.max(
      Math.round(statValueFont * 1.9),
      ui(isPhone ? 62 : 74),
    );
    const statsColumnsGap = Math.max(ui(28), Math.round(valueColumnWidth * 0.44));
    const statsSidePadding = Math.max(ui(14), Math.round(valueColumnWidth * 0.22));
    const statsWidth = Phaser.Math.Clamp(
      valueColumnWidth * 2 + statsColumnsGap + statsSidePadding * 2,
      ui(isPhone ? 210 : 238),
      ui(isPhone ? 332 : 420),
    );
    const statsHeight = Phaser.Math.Clamp(
      Math.round(moveFont * 2.05),
      ui(isPhone ? 82 : 80),
      ui(isPhone ? 146 : 156),
    );
    const topInsetY = Math.max(platformTopSafeInset + ui(4), pad, ui(14));
    const topInsetX = Math.max(pad, ui(12));
    const topIconDiameter = Phaser.Math.Clamp(
      Math.round(statsHeight * (isCompactWidth ? 0.95 : 1.05)),
      ui(isPhone ? 56 : 50),
      ui(isPhone ? 86 : 86),
    );
    const minCenterX = Math.round(topIconDiameter / 2 + ui(8));
    const maxCenterX = Math.round(width - topIconDiameter / 2 - ui(8));
    const minCenterY = Math.round(topIconDiameter / 2 + ui(8));
    const maxCenterY = Math.round(height - topIconDiameter / 2 - ui(8));
    const topY = Phaser.Math.Clamp(
      Math.round(topInsetY + topIconDiameter / 2),
      minCenterY,
      maxCenterY,
    );
    const backX = Phaser.Math.Clamp(
      Math.round(topInsetX + topIconDiameter / 2),
      minCenterX,
      maxCenterX,
    );
    const settingsX = Phaser.Math.Clamp(
      Math.round(width - topInsetX - topIconDiameter / 2),
      minCenterX,
      maxCenterX,
    );
    const shouldWrapTopStats = isPhone && cssWidth < 360;
    const maxStatsX = Math.round(width - topInsetX - statsWidth / 2);
    const minStatsX = Math.round(
      settingsX +
      topIconDiameter / 2 +
      Math.max(ui(10), Math.round(statsWidth * 0.04)) +
      statsWidth / 2,
    );
    const centeredStatsX = Phaser.Math.Clamp(Math.round(width / 2), minCenterX, maxCenterX);
    const rightAlignedStatsX = maxStatsX >= minStatsX
      ? maxStatsX
      : Phaser.Math.Clamp(Math.round((maxStatsX + minStatsX) / 2), minCenterX, maxCenterX);
    const isDesktopHud = !isPhone && !isCoarsePointer;
    const statsX = isDesktopHud
      ? centeredStatsX
      : isPhone || shouldWrapTopStats
        ? centeredStatsX
        : rightAlignedStatsX;
    const statsY = shouldWrapTopStats
      ? Phaser.Math.Clamp(
        Math.round(topY + topIconDiameter / 2 + statsHeight / 2 + ui(8)),
        minCenterY,
        maxCenterY,
      )
      : topY;
    this.hudStatsShadow.setPosition(statsX, statsY + ui(3));
    this.hudStatsShadow.setSize(statsWidth + ui(10), statsHeight + ui(10));
    this.hudStatsShadow.setDisplaySize(statsWidth + ui(10), statsHeight + ui(10));
    this.hudStatsBg.setPosition(statsX, statsY);
    this.hudStatsBg.setSize(statsWidth, statsHeight);
    this.hudStatsBg.setDisplaySize(statsWidth, statsHeight);
    this.hudStatsBorder.setPosition(statsX, statsY);
    this.hudStatsBorder.setSize(statsWidth - ui(4), statsHeight - ui(4));
    this.hudStatsBorder.setDisplaySize(statsWidth - ui(4), statsHeight - ui(4));
    const dividerHeight = Math.max(ui(30), Math.round(statsHeight * 0.56));
    const dividerY = statsY + Math.round(statsHeight * 0.04);
    this.hudStatsDivider.setPosition(statsX, dividerY);
    this.hudStatsDivider.setSize(Math.max(1, ui(2)), dividerHeight);
    this.hudStatsDivider.setDisplaySize(Math.max(1, ui(2)), dividerHeight);
    const dividerDotRadius = Math.max(2, Math.round(ui(3)));
    const dividerDotOffset = Math.round(dividerHeight / 2 + Math.max(ui(4), Math.round(statsHeight * 0.03)));
    this.hudStatsDividerTopDot.setPosition(statsX, dividerY - dividerDotOffset);
    this.hudStatsDividerBottomDot.setPosition(statsX, dividerY + dividerDotOffset);
    this.hudStatsDividerTopDot.setRadius(dividerDotRadius);
    this.hudStatsDividerBottomDot.setRadius(dividerDotRadius);
    const labelYOffset = Math.round(statsHeight * 0.22);
    const valueYOffset = Math.round(statsHeight * 0.14);
    const valueColumnOffset = Math.round((valueColumnWidth + statsColumnsGap) / 2);
    const leftColumnX = statsX - valueColumnOffset;
    const rightColumnX = statsX + valueColumnOffset;
    this.levelText.setPosition(leftColumnX, statsY - labelYOffset);
    this.moveText.setPosition(leftColumnX, statsY + valueYOffset);
    this.rotationLabelText.setPosition(rightColumnX, statsY - labelYOffset);
    this.rotationTurnsText.setPosition(rightColumnX, statsY + valueYOffset);
    const compassGap = Math.max(ui(10), Math.round(topIconDiameter * 0.22));
    const compassX = Phaser.Math.Clamp(
      Math.round(statsX - statsWidth / 2 - compassGap),
      minCenterX,
      maxCenterX,
    );
    this.rotationCompass.setPosition(compassX, statsY);

    const bottomIconDiameter = Phaser.Math.Clamp(
      Math.round(topIconDiameter * (isShortViewport ? 0.92 : 1.0)),
      ui(isPhone ? 74 : 62),
      ui(isPhone ? 108 : 110),
    );
    const bottomInset = Math.max(platformBottomSafeInset + ui(18), pad, ui(isPhone ? 30 : 24));
    const bottomMinCenterX = Math.round(bottomIconDiameter / 2 + ui(8));
    const bottomMaxCenterX = Math.round(width - bottomIconDiameter / 2 - ui(8));
    const bottomMinCenterY = Math.round(bottomIconDiameter / 2 + ui(8));
    const bottomMaxCenterY = Math.round(height - bottomIconDiameter / 2 - ui(8));
    const useVerticalBottomActions = isPhone && !isPortrait && cssHeight < 500;
    let hintX = 0;
    let hintY = 0;
    let undoX = 0;
    let undoY = 0;
    let bottomHudTop = 0;
    const boardHudBottomGap = Math.max(
      ui(isPhone ? 24 : 18),
      Math.round(bottomIconDiameter * (isPhone ? 0.24 : 0.19)),
    );

    if (useVerticalBottomActions) {
      const stackGap = Math.max(ui(8), Math.round(bottomIconDiameter * 0.18));
      const actionX = Phaser.Math.Clamp(
        Math.round(width * 0.72),
        bottomMinCenterX,
        bottomMaxCenterX,
      );
      const lowerY = Phaser.Math.Clamp(
        Math.round(height - bottomInset - bottomIconDiameter / 2),
        bottomMinCenterY,
        bottomMaxCenterY,
      );
      const upperY = Phaser.Math.Clamp(
        Math.round(lowerY - bottomIconDiameter - stackGap),
        bottomMinCenterY,
        bottomMaxCenterY,
      );
      hintX = actionX;
      hintY = upperY;
      undoX = actionX;
      undoY = lowerY;
      bottomHudTop = Math.round(upperY - bottomIconDiameter / 2 - boardHudBottomGap);
    } else {
      const bottomY = Phaser.Math.Clamp(
        Math.round(height - bottomInset - bottomIconDiameter / 2),
        bottomMinCenterY,
        bottomMaxCenterY,
      );
      const actionGap = Math.max(ui(16), Math.round(bottomIconDiameter * 0.3));
      const halfSpan = Math.round(bottomIconDiameter / 2 + actionGap / 2);
      hintX = Phaser.Math.Clamp(
        Math.round(width / 2 - halfSpan),
        bottomMinCenterX,
        bottomMaxCenterX,
      );
      hintY = bottomY;
      undoX = Phaser.Math.Clamp(
        Math.round(width / 2 + halfSpan),
        bottomMinCenterX,
        bottomMaxCenterX,
      );
      undoY = bottomY;
      bottomHudTop = Math.round(bottomY - bottomIconDiameter / 2 - boardHudBottomGap);
    }

    this.layoutHudIconButton(this.backButton, backX, topY, topIconDiameter);
    this.layoutHudIconButton(this.settingsButton, settingsX, topY, topIconDiameter);
    this.layoutHudIconButton(this.hintButton, hintX, hintY, bottomIconDiameter);
    this.layoutHudIconButton(this.undoButton, undoX, undoY, bottomIconDiameter);

    const topHudBottom = Math.round(
      Math.max(
        topY + topIconDiameter / 2,
        statsY + statsHeight / 2,
        this.rotationCompass.y + Math.max(ui(12), Math.round(topIconDiameter * 0.34)),
      ) + Math.max(ui(isPhone ? 14 : 10), Math.round(topIconDiameter * 0.16)),
    );
    const playfieldSideInset = Math.max(pad, ui(8));
    const topUiBand = Math.round(topHudBottom + Math.max(ui(6), Math.round(topIconDiameter * 0.1)));
    const bottomUiBand = Math.round(
      (height - bottomHudTop) + Math.max(ui(6), Math.round(bottomIconDiameter * 0.1)),
    );
    const symmetricBand = Math.max(topUiBand, bottomUiBand);

    const minPlayfieldTop = topHudBottom + Math.max(ui(4), Math.round(topIconDiameter * 0.06));
    const maxPlayfieldBottom = bottomHudTop - Math.max(ui(4), Math.round(bottomIconDiameter * 0.06));
    const minPlayfieldHeight = ui(isPhone ? (isEmbeddedFrame ? 134 : 118) : 126);

    const useSymmetricBand = isEmbeddedFrame || (!isPhone && !isShortViewport);
    let playfieldTop = useSymmetricBand ? symmetricBand : topUiBand;
    let playfieldBottom = useSymmetricBand ? (height - symmetricBand) : (height - bottomUiBand);

    playfieldTop = Math.max(playfieldTop, minPlayfieldTop);
    playfieldBottom = Math.min(playfieldBottom, maxPlayfieldBottom);

    if (playfieldBottom - playfieldTop < minPlayfieldHeight) {
      playfieldTop = minPlayfieldTop;
      playfieldBottom = maxPlayfieldBottom;
    }

    const targetCenterY = height / 2;
    const currentCenterY = (playfieldTop + playfieldBottom) / 2;
    const desiredShift = targetCenterY - currentCenterY;
    const maxShiftUp = playfieldTop - minPlayfieldTop;
    const maxShiftDown = maxPlayfieldBottom - playfieldBottom;
    const appliedShift = Phaser.Math.Clamp(desiredShift, -maxShiftUp, maxShiftDown);
    playfieldTop += appliedShift;
    playfieldBottom += appliedShift;

    playfieldTop = Phaser.Math.Clamp(playfieldTop, ui(8), height - ui(140));
    playfieldBottom = Phaser.Math.Clamp(
      playfieldBottom,
      playfieldTop + ui(120),
      height - platformBottomSafeInset - ui(isPhone ? 10 : 6),
    );
    const playfieldBounds: BoardPlayfieldBounds = {
      x: playfieldSideInset,
      y: playfieldTop,
      width: Math.max(ui(160), width - playfieldSideInset * 2),
      height: Math.max(ui(120), playfieldBottom - playfieldTop),
    };
    this.board.setPlayfieldBounds(playfieldBounds);

    this.settingsOverlay.setPosition(width / 2, height / 2);
    this.settingsOverlay.setSize(width, height);
    this.settingsOverlay.setDisplaySize(width, height);
    this.stalemateOverlay.setPosition(width / 2, height / 2);
    this.stalemateOverlay.setSize(width, height);
    this.stalemateOverlay.setDisplaySize(width, height);
    this.levelCompleteOverlay.setPosition(width / 2, height / 2);
    this.levelCompleteOverlay.setSize(width, height);
    this.levelCompleteOverlay.setDisplaySize(width, height);

    const panelWidth = Phaser.Math.Clamp(
      Math.round(width * (isNarrow ? 0.92 : 0.72)),
      ui(isNarrow ? 300 : 320),
      ui(640),
    );
    const rowCount = Math.max(1, this.settingsRows.length);
    const rowHeight = Phaser.Math.Clamp(
      ui(isNarrow ? 56 : 54),
      ui(isNarrow ? 42 : 40),
      ui(86),
    );
    const rowSpacing = Phaser.Math.Clamp(
      ui(isNarrow ? 14 : 12),
      ui(8),
      ui(24),
    );
    const rowsBlockHeight = rowCount * rowHeight + Math.max(0, rowCount - 1) * rowSpacing;
    const panelChromeHeight = Phaser.Math.Clamp(
      ui(isNarrow ? 112 : 118),
      ui(96),
      ui(176),
    );
    const panelHeight = Phaser.Math.Clamp(
      rowsBlockHeight + panelChromeHeight,
      ui(isShortViewport ? 270 : 290),
      ui(560),
    );
    const settingsPanelTopSafeInset = platformTopSafeInset + ui(10);
    const minSettingsPanelY = Math.round(settingsPanelTopSafeInset + panelHeight / 2);
    const maxSettingsPanelY = Math.round(height - panelHeight / 2 - ui(10));
    const settingsPanelY = minSettingsPanelY <= maxSettingsPanelY
      ? Phaser.Math.Clamp(Math.round(height / 2), minSettingsPanelY, maxSettingsPanelY)
      : Math.round(height / 2);
    this.settingsPanel.setPosition(width / 2, settingsPanelY);
    this.settingsPanelBg.setSize(panelWidth, panelHeight);
    this.settingsPanelBg.setDisplaySize(panelWidth, panelHeight);

    const titleY = -panelHeight / 2 + Phaser.Math.Clamp(
      Math.round(panelHeight * 0.12),
      ui(isNarrow ? 38 : 40),
      ui(68),
    );
    this.settingsTitle.setPosition(0, titleY);
    this.settingsTitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(panelHeight * 0.075), ui(isNarrow ? 20 : 22), ui(36))}px`,
    );

    const closeDiameter = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.1),
      ui(isNarrow ? 44 : 44),
      ui(64),
    );
    const closeRadius = Math.round(closeDiameter / 2);
    const closeInsetX = Phaser.Math.Clamp(Math.round(panelWidth * 0.03), ui(isNarrow ? 6 : 8), ui(18));
    const closeInsetY = Phaser.Math.Clamp(Math.round(panelHeight * 0.025), ui(isNarrow ? 6 : 8), ui(16));
    const closeX = Math.round(-panelWidth / 2 + closeRadius + closeInsetX);
    const closeY = Math.round(-panelHeight / 2 + closeRadius + closeInsetY);
    this.settingsCloseBg.setPosition(closeX, closeY);
    this.settingsCloseBg.setRadius(closeRadius);
    const closeHitRadius = closeRadius + Math.max(ui(8), Math.round(closeDiameter * 0.2));
    if (this.settingsCloseBg.input) {
      this.settingsCloseBg.input.hitArea = new Phaser.Geom.Circle(
        this.settingsCloseBg.displayOriginX,
        this.settingsCloseBg.displayOriginY,
        closeHitRadius,
      );
      this.settingsCloseBg.input.hitAreaCallback = Phaser.Geom.Circle.Contains;
    }
    this.settingsCloseRing.setPosition(closeX, closeY);
    this.settingsCloseRing.setRadius(closeRadius + Math.max(2, ui(3)));
    this.settingsCloseIcon.setPosition(closeX, closeY);
    const closeIconSize = Phaser.Math.Clamp(Math.round(closeDiameter * 0.44), ui(14), ui(28));
    this.settingsCloseIcon.setDisplaySize(closeIconSize, closeIconSize);

    const sidePadding = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.08),
      ui(isNarrow ? 14 : 22),
      ui(36),
    );
    const topContentInset = Phaser.Math.Clamp(
      Math.round(panelHeight * 0.22),
      Math.round(closeDiameter + closeInsetY + ui(12)),
      ui(128),
    );
    const bottomContentInset = Phaser.Math.Clamp(
      Math.round(panelHeight * 0.065),
      ui(isNarrow ? 10 : 12),
      ui(28),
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
      ui(isNarrow ? 14 : 16),
      ui(30),
    );
    const toggleWidth = Phaser.Math.Clamp(
      Math.round(panelWidth * 0.19),
      ui(isNarrow ? 60 : 58),
      ui(92),
    );
    const toggleHeight = Phaser.Math.Clamp(
      Math.round(rowHeight * 0.48),
      ui(isNarrow ? 22 : 20),
      ui(34),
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
      const y = rowAreaTop + i * rowStride;
      row.rowBg.setPosition(0, y);
      row.rowBg.setSize(rowWidth, rowHeight);
      row.rowBg.setDisplaySize(rowWidth, rowHeight);
      row.rowBg.setStrokeStyle(Math.max(1, ui(1)), this.theme.colors.gold, 0.36);

      row.label.setPosition(labelX, y);
      row.label.setFontSize(
        `${Phaser.Math.Clamp(Math.round(rowHeight * 0.42), ui(isNarrow ? 15 : 14), ui(26))}px`,
      );
      row.label.setWordWrapWidth(labelMaxWidth, true);

      row.toggleZone.setPosition(toggleCenterX, y);
      row.toggleZone.setSize(
        Math.max(ui(24), toggleWidth + ui(12)),
        Math.max(ui(24), toggleHeight + ui(10)),
      );
      const centerY = Math.round(y);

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

    const lockPanelWidth = Phaser.Math.Clamp(
      Math.round(width * (isNarrow ? 0.9 : 0.62)),
      ui(320),
      ui(560),
    );
    const lockPanelHeight = Phaser.Math.Clamp(
      Math.round(height * (isShortViewport ? 0.62 : 0.52)),
      ui(320),
      ui(470),
    );
    const lockPanelMinY = Math.round(platformTopSafeInset + lockPanelHeight / 2 + ui(8));
    const lockPanelMaxY = Math.round(height - lockPanelHeight / 2 - ui(12));
    const lockPanelY = lockPanelMinY <= lockPanelMaxY
      ? Phaser.Math.Clamp(Math.round(height / 2), lockPanelMinY, lockPanelMaxY)
      : Math.round(height / 2);
    this.stalematePanel.setPosition(width / 2, lockPanelY);
    this.stalematePanelShadow.setPosition(ui(4), ui(6));
    this.stalematePanelShadow.setSize(lockPanelWidth + ui(8), lockPanelHeight + ui(10));
    this.stalematePanelShadow.setDisplaySize(lockPanelWidth + ui(8), lockPanelHeight + ui(10));
    this.stalematePanelBg.setPosition(0, 0);
    this.stalematePanelBg.setSize(lockPanelWidth, lockPanelHeight);
    this.stalematePanelBg.setDisplaySize(lockPanelWidth, lockPanelHeight);
    this.stalematePanelInner.setPosition(0, 0);
    this.stalematePanelInner.setSize(lockPanelWidth - ui(20), lockPanelHeight - ui(20));
    this.stalematePanelInner.setDisplaySize(lockPanelWidth - ui(20), lockPanelHeight - ui(20));
    this.stalemateAccentBar.setPosition(0, -lockPanelHeight / 2 + ui(28));
    this.stalemateAccentBar.setSize(lockPanelWidth * 0.58, ui(6));
    this.stalemateAccentBar.setDisplaySize(lockPanelWidth * 0.58, ui(6));

    const stalemateTitleY = -lockPanelHeight / 2 + Phaser.Math.Clamp(
      Math.round(lockPanelHeight * 0.18),
      ui(52),
      ui(94),
    );
    this.stalemateTitle.setPosition(0, stalemateTitleY);
    this.stalemateTitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(lockPanelHeight * 0.095), ui(28), ui(44))}px`,
    );
    const stalemateSubtitleY = stalemateTitleY + Phaser.Math.Clamp(
      Math.round(lockPanelHeight * 0.14),
      ui(38),
      ui(58),
    );
    this.stalemateSubtitle.setPosition(0, stalemateSubtitleY);
    this.stalemateSubtitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(lockPanelHeight * 0.048), ui(16), ui(24))}px`,
    );
    const stalemateBodyY = stalemateSubtitleY + Phaser.Math.Clamp(
      Math.round(lockPanelHeight * 0.11),
      ui(28),
      ui(48),
    );
    this.stalemateBodyText.setPosition(0, stalemateBodyY);
    this.stalemateBodyText.setFontSize(
      `${Phaser.Math.Clamp(Math.round(lockPanelHeight * 0.043), ui(14), ui(22))}px`,
    );
    this.stalemateBodyText.setWordWrapWidth(Math.round(lockPanelWidth * 0.78), true);

    const staleButtonRows = this.stalemateButtonOrder.length;
    const staleActionTop = stalemateBodyY + Phaser.Math.Clamp(
      Math.round(lockPanelHeight * 0.12),
      ui(28),
      ui(56),
    );
    const staleActionBottom = lockPanelHeight / 2 - Phaser.Math.Clamp(
      Math.round(lockPanelHeight * 0.08),
      ui(16),
      ui(34),
    );
    const staleActionArea = Math.max(ui(126), staleActionBottom - staleActionTop);
    const staleButtonGap = Phaser.Math.Clamp(Math.round(staleActionArea * 0.09), ui(8), ui(16));
    const staleButtonHeight = Phaser.Math.Clamp(
      Math.floor((staleActionArea - staleButtonGap * Math.max(0, staleButtonRows - 1)) / staleButtonRows),
      ui(38),
      ui(58),
    );
    const staleButtonWidth = Phaser.Math.Clamp(
      Math.round(lockPanelWidth * 0.72),
      ui(210),
      ui(360),
    );
    const staleButtonStartY = staleActionTop + staleButtonHeight / 2;
    for (let i = 0; i < this.stalemateButtonOrder.length; i++) {
      const button = this.stalemateButtonOrder[i];
      const y = staleButtonStartY + i * (staleButtonHeight + staleButtonGap);
      button.bg.setPosition(0, y);
      button.bg.setSize(staleButtonWidth, staleButtonHeight);
      button.bg.setDisplaySize(staleButtonWidth, staleButtonHeight);
      button.text.setPosition(0, y);
      button.text.setFontSize(`${Phaser.Math.Clamp(Math.round(staleButtonHeight * 0.4), ui(15), ui(24))}px`);
    }

    const winPanelWidth = Phaser.Math.Clamp(
      Math.round(width * (isNarrow ? 0.92 : 0.68)),
      ui(336),
      ui(620),
    );
    const winPanelHeight = Phaser.Math.Clamp(
      Math.round(height * (isShortViewport ? 0.74 : 0.62)),
      ui(360),
      ui(560),
    );
    const winPanelMinY = Math.round(platformTopSafeInset + winPanelHeight / 2 + ui(8));
    const winPanelMaxY = Math.round(height - winPanelHeight / 2 - ui(12));
    const winPanelY = winPanelMinY <= winPanelMaxY
      ? Phaser.Math.Clamp(Math.round(height / 2), winPanelMinY, winPanelMaxY)
      : Math.round(height / 2);
    this.levelCompletePanel.setPosition(width / 2, winPanelY);
    this.levelCompletePanelShadow.setPosition(ui(4), ui(6));
    this.levelCompletePanelShadow.setSize(winPanelWidth + ui(8), winPanelHeight + ui(10));
    this.levelCompletePanelShadow.setDisplaySize(winPanelWidth + ui(8), winPanelHeight + ui(10));
    this.levelCompletePanelBg.setPosition(0, 0);
    this.levelCompletePanelBg.setSize(winPanelWidth, winPanelHeight);
    this.levelCompletePanelBg.setDisplaySize(winPanelWidth, winPanelHeight);
    this.levelCompletePanelInner.setPosition(0, 0);
    this.levelCompletePanelInner.setSize(winPanelWidth - ui(20), winPanelHeight - ui(20));
    this.levelCompletePanelInner.setDisplaySize(winPanelWidth - ui(20), winPanelHeight - ui(20));
    this.levelCompleteAccentBar.setPosition(0, -winPanelHeight / 2 + ui(30));
    this.levelCompleteAccentBar.setSize(winPanelWidth * 0.6, ui(6));
    this.levelCompleteAccentBar.setDisplaySize(winPanelWidth * 0.6, ui(6));

    const winTitleY = -winPanelHeight / 2 + Phaser.Math.Clamp(
      Math.round(winPanelHeight * 0.16),
      ui(52),
      ui(98),
    );
    this.levelCompleteTitle.setPosition(0, winTitleY);
    this.levelCompleteTitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(winPanelHeight * 0.095), ui(28), ui(46))}px`,
    );
    const winSubtitleY = winTitleY + Phaser.Math.Clamp(
      Math.round(winPanelHeight * 0.13),
      ui(36),
      ui(58),
    );
    this.levelCompleteSubtitle.setPosition(0, winSubtitleY);
    this.levelCompleteSubtitle.setFontSize(
      `${Phaser.Math.Clamp(Math.round(winPanelHeight * 0.045), ui(15), ui(23))}px`,
    );

    const summaryWidth = Phaser.Math.Clamp(
      Math.round(winPanelWidth * 0.84),
      ui(250),
      ui(500),
    );
    const summaryHeight = Phaser.Math.Clamp(
      Math.round(winPanelHeight * 0.26),
      ui(112),
      ui(170),
    );
    const summaryY = winSubtitleY + Phaser.Math.Clamp(
      Math.round(winPanelHeight * 0.2),
      ui(68),
      ui(112),
    );
    this.levelCompleteSummaryBg.setPosition(0, summaryY);
    this.levelCompleteSummaryBg.setSize(summaryWidth, summaryHeight);
    this.levelCompleteSummaryBg.setDisplaySize(summaryWidth, summaryHeight);
    this.levelCompleteSummaryInner.setPosition(0, summaryY);
    this.levelCompleteSummaryInner.setSize(summaryWidth - ui(16), summaryHeight - ui(14));
    this.levelCompleteSummaryInner.setDisplaySize(summaryWidth - ui(16), summaryHeight - ui(14));

    const summaryLabelY = summaryY - Math.round(summaryHeight * 0.2);
    const summaryValueY = summaryY + Math.round(summaryHeight * 0.14);
    this.levelCompleteMovesLabel.setPosition(0, summaryLabelY);
    this.levelCompleteMovesLabel.setFontSize(
      `${Phaser.Math.Clamp(Math.round(summaryHeight * 0.18), ui(13), ui(20))}px`,
    );
    this.levelCompleteMovesText.setPosition(0, summaryValueY);
    this.levelCompleteMovesText.setFontSize(
      `${Phaser.Math.Clamp(Math.round(summaryHeight * 0.44), ui(26), ui(46))}px`,
    );

    const winButtonRows = this.levelCompleteButtonOrder.length;
    const winActionTop = summaryY + summaryHeight / 2 + Phaser.Math.Clamp(
      Math.round(winPanelHeight * 0.08),
      ui(20),
      ui(38),
    );
    const winActionBottom = winPanelHeight / 2 - Phaser.Math.Clamp(
      Math.round(winPanelHeight * 0.08),
      ui(16),
      ui(34),
    );
    const winActionArea = Math.max(ui(132), winActionBottom - winActionTop);
    const winButtonGap = Phaser.Math.Clamp(Math.round(winActionArea * 0.09), ui(8), ui(16));
    const winButtonHeight = Phaser.Math.Clamp(
      Math.floor((winActionArea - winButtonGap * Math.max(0, winButtonRows - 1)) / winButtonRows),
      ui(38),
      ui(56),
    );
    const winButtonWidth = Phaser.Math.Clamp(
      Math.round(winPanelWidth * 0.74),
      ui(220),
      ui(380),
    );
    const winButtonStartY = winActionTop + winButtonHeight / 2;
    for (let i = 0; i < this.levelCompleteButtonOrder.length; i++) {
      const button = this.levelCompleteButtonOrder[i];
      const y = winButtonStartY + i * (winButtonHeight + winButtonGap);
      button.bg.setPosition(0, y);
      button.bg.setSize(winButtonWidth, winButtonHeight);
      button.bg.setDisplaySize(winButtonWidth, winButtonHeight);
      button.text.setPosition(0, y);
      button.text.setFontSize(`${Phaser.Math.Clamp(Math.round(winButtonHeight * 0.4), ui(15), ui(24))}px`);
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
