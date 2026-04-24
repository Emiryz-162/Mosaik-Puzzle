import * as Phaser from 'phaser';
import { MAIN_MENU_BACKGROUND_FILENAME } from '../config';
import { DEFAULT_LEVEL_ID, getLevelById, listLevels } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';
import { getAllLevelProgress, type LevelProgress } from '../progress/levelProgress';
import { readAppSettings } from '../settings/appSettings';

type LevelSelectStartData = {
  levelId?: string;
};

interface UiMetrics {
  isMobile: boolean;
  safeTopMinPx: number;
}

type HapticPattern = 'light' | 'medium' | 'heavy' | 'success' | 'error';

const getUiMetrics = (): UiMetrics => {
  const isCoarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const narrowViewport = typeof window !== 'undefined' && window.innerWidth <= 820;
  const isMobile = isCoarse || narrowViewport;

  return {
    isMobile,
    safeTopMinPx: isMobile ? 120 : 45,
  };
};

const getSafeTopOffsetCss = (extraPx: number): string => {
  const metrics = getUiMetrics();
  return `max(${metrics.safeTopMinPx}px, calc(env(safe-area-inset-top, 0px) + ${extraPx}px))`;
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

type LevelTheme = {
  colors: {
    ink900: number;
    gold: number;
  };
};

const buildLevelTheme = (): LevelTheme => {
  return {
    colors: {
      ink900: cssHexToNumber(readCssVar('--jp-color-ink-900', '#130d0c'), 0x130d0c),
      gold: cssHexToNumber(readCssVar('--jp-color-gold', '#d8b476'), 0xd8b476),
    },
  };
};

export class LevelSelectScene extends Phaser.Scene {
  private static readonly BACKGROUND_KEY = 'level_select_background';

  private theme!: LevelTheme;
  private levels: LevelDefinition[] = [];
  private selectedLevelIndex = 0;
  private unlockedThroughLevel = 1;
  private progressByLevelId: Record<string, LevelProgress> = {};

  private background!: Phaser.GameObjects.Image;
  private shade!: Phaser.GameObjects.Rectangle;
  private glow!: Phaser.GameObjects.Ellipse;

  private root: HTMLDivElement | null = null;
  private sectionsOverlay: HTMLDivElement | null = null;
  private sectionsPanel: HTMLDivElement | null = null;
  private sectionsScroll: HTMLDivElement | null = null;
  private sectionsGrid: HTMLDivElement | null = null;
  private sectionsCloseButton: HTMLButtonElement | null = null;
  private selectedLevelCaption: HTMLParagraphElement | null = null;
  private levelButtons: HTMLButtonElement[] = [];
  private playButton: HTMLButtonElement | null = null;
  private isTransitioning = false;
  private hapticEnabled = true;

  constructor() {
    super({ key: 'LevelSelectScene' });
  }

  preload(): void {
    if (!this.textures.exists(LevelSelectScene.BACKGROUND_KEY)) {
      this.load.image(
        LevelSelectScene.BACKGROUND_KEY,
        `/assets/backgrounds/${MAIN_MENU_BACKGROUND_FILENAME}`,
      );
    }
  }

  create(data?: LevelSelectStartData): void {
    this.cameras.main.roundPixels = false;
    this.isTransitioning = false;
    this.hapticEnabled = readAppSettings().haptic;
    this.theme = buildLevelTheme();
    this.levels = listLevels();
    this.progressByLevelId = getAllLevelProgress();

    const requestedLevelId = data?.levelId ?? DEFAULT_LEVEL_ID;
    const requested = getLevelById(requestedLevelId);
    const index = requested ? this.levels.findIndex(level => level.id === requested.id) : -1;
    this.selectedLevelIndex = index >= 0 ? index : 0;

    this.createBackdrop();
    this.createDomLevelPanel();
    this.renderSections();
    this.applyResponsiveStyles();

    const { width, height } = this.scale.gameSize;
    this.layoutBackground(width, height);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    window.addEventListener('resize', this.handleWindowResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleWindowResize, { passive: true });
    document.addEventListener('keydown', this.handleDocumentKeyDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  private createBackdrop(): void {
    this.background = this.add.image(0, 0, LevelSelectScene.BACKGROUND_KEY).setDepth(-40);
    this.background.setScrollFactor(0);

    this.shade = this.add.rectangle(0, 0, 10, 10, this.theme.colors.ink900, 0.72).setDepth(-30);
    this.glow = this.add.ellipse(0, 0, 300, 200, this.theme.colors.gold, 0.12).setDepth(-29);
  }

  private createDomLevelPanel(): void {
    this.root = document.createElement('div');
    this.root.className = 'mosaik-level-select-root';

    this.sectionsOverlay = document.createElement('div');
    this.sectionsOverlay.className = 'sections-overlay is-open';

    this.sectionsPanel = document.createElement('div');
    this.sectionsPanel.className = 'sections-panel';

    const sectionsHeader = document.createElement('div');
    sectionsHeader.className = 'sections-header';

    const headingWrap = document.createElement('div');
    const sectionsTitle = document.createElement('h2');
    sectionsTitle.className = 'sections-title';
    sectionsTitle.textContent = 'LEVELS';

    this.selectedLevelCaption = document.createElement('p');
    this.selectedLevelCaption.className = 'sections-subtitle';
    this.selectedLevelCaption.textContent = 'Selected Level: 01';
    headingWrap.append(sectionsTitle, this.selectedLevelCaption);

    this.sectionsCloseButton = document.createElement('button');
    this.sectionsCloseButton.className = 'sections-close-btn';
    this.sectionsCloseButton.type = 'button';
    this.sectionsCloseButton.textContent = 'Back';
    this.sectionsCloseButton.setAttribute('aria-label', 'Back to menu');
    this.sectionsCloseButton.addEventListener('click', this.handleBackClick);

    sectionsHeader.append(headingWrap, this.sectionsCloseButton);

    this.sectionsScroll = document.createElement('div');
    this.sectionsScroll.className = 'sections-scroll';

    this.sectionsGrid = document.createElement('div');
    this.sectionsGrid.className = 'sections-grid';
    this.syncLevelButtons();
    this.sectionsScroll.appendChild(this.sectionsGrid);

    const actions = document.createElement('div');
    actions.className = 'sections-actions';

    this.playButton = document.createElement('button');
    this.playButton.type = 'button';
    this.playButton.className = 'sections-action-btn primary';
    this.playButton.textContent = 'Play Level';
    this.playButton.addEventListener('click', this.handlePlayClick);

    actions.append(this.playButton);
    this.sectionsPanel.append(sectionsHeader, this.sectionsScroll, actions);
    this.sectionsOverlay.appendChild(this.sectionsPanel);
    this.sectionsOverlay.addEventListener('click', this.handleOverlayClick);
    this.root.appendChild(this.sectionsOverlay);
    document.body.appendChild(this.root);
  }

  private syncLevelButtons(): void {
    if (!this.sectionsGrid) {
      return;
    }

    while (this.levelButtons.length < this.levels.length) {
      const levelId = this.levelButtons.length + 1;
      const levelButton = document.createElement('button');
      levelButton.type = 'button';
      levelButton.className = 'sections-level-btn';

      const levelNumber = document.createElement('span');
      levelNumber.className = 'sections-level-number';

      levelButton.append(levelNumber);
      levelButton.addEventListener('click', () => this.handleLevelPick(levelId));
      this.levelButtons.push(levelButton);
      this.sectionsGrid.appendChild(levelButton);
    }
  }

  private renderSections(): void {
    this.syncLevelButtons();
    this.unlockedThroughLevel = this.computeUnlockedThroughLevel();

    for (let i = 0; i < this.levelButtons.length; i++) {
      const button = this.levelButtons[i];
      const level = this.levels[i];
      const levelId = i + 1;
      const levelNumber = button.firstElementChild;

      if (!(levelNumber instanceof HTMLSpanElement)) {
        continue;
      }
      if (!level) {
        button.style.display = 'none';
        continue;
      }

      const progress = this.progressByLevelId[level.id];
      const isLocked = levelId > this.unlockedThroughLevel;
      const isCurrent = i === this.selectedLevelIndex;
      const isDone = progress?.completed === true;

      levelNumber.textContent = String(levelId).padStart(2, '0');
      button.classList.toggle('locked', isLocked);
      button.classList.toggle('current', isCurrent);
      button.classList.toggle('done', isDone && !isCurrent);
      button.disabled = isLocked;
      button.dataset.levelId = String(levelId);
      button.title = `${level.name} (${level.difficulty})`;
      button.style.display = 'flex';
    }

    const selected = this.levels[this.selectedLevelIndex];
    if (this.selectedLevelCaption) {
      const selectedNumber = this.selectedLevelIndex + 1;
      this.selectedLevelCaption.textContent = selected
        ? `Selected Level: ${String(selectedNumber).padStart(2, '0')}`
        : 'Selected Level: --';
    }

    if (this.playButton) {
      this.playButton.disabled = this.selectedLevelIndex + 1 > this.unlockedThroughLevel;
    }
  }

  private computeUnlockedThroughLevel(): number {
    return this.levels.length;
  }

  private layoutBackground(width: number, height: number): void {
    this.background.setPosition(width / 2, height / 2);
    const frame = this.background.frame;
    const sourceWidth = frame.realWidth || frame.width;
    const sourceHeight = frame.realHeight || frame.height;
    const coverScale = Math.max(width / sourceWidth, height / sourceHeight);
    this.background.setScale(coverScale);

    this.shade.setPosition(width / 2, height / 2);
    this.shade.setSize(width, height);
    this.shade.setDisplaySize(width, height);

    this.glow.setPosition(width * 0.5, height * 0.72);
    this.glow.setSize(
      Math.max(220, Math.round(width * 0.45)),
      Math.max(180, Math.round(height * 0.24)),
    );
  }

  private applyResponsiveStyles(): void {
    if (!this.sectionsOverlay || !this.sectionsPanel) {
      return;
    }

    const metrics = getUiMetrics();
    const overlaySidePadding = 14;
    const levelsTopInset = metrics.isMobile ? '2vh' : '3vh';
    const levelsBottomInset = metrics.isMobile ? '2.5vh' : '3vh';
    const safeTopCss = getSafeTopOffsetCss(0);

    this.sectionsOverlay.style.alignItems = 'flex-start';
    this.sectionsOverlay.style.paddingTop = `calc(${safeTopCss} + ${levelsTopInset})`;
    this.sectionsOverlay.style.paddingRight = `${overlaySidePadding}px`;
    this.sectionsOverlay.style.paddingBottom =
      `calc(env(safe-area-inset-bottom, 0px) + ${overlaySidePadding}px + ${levelsBottomInset})`;
    this.sectionsOverlay.style.paddingLeft = `${overlaySidePadding}px`;
    const panelHeight =
      `calc(var(--app-vh, 100dvh) - (${safeTopCss}) - env(safe-area-inset-bottom, 0px) - ${levelsTopInset} - ${levelsBottomInset} - ${overlaySidePadding}px)`;
    this.sectionsPanel.style.height = panelHeight;
    this.sectionsPanel.style.maxHeight = panelHeight;
  }

  private handleLevelPick(levelId: number): void {
    if (levelId < 1 || levelId > this.levels.length) {
      return;
    }
    if (levelId > this.unlockedThroughLevel) {
      return;
    }

    this.selectedLevelIndex = levelId - 1;
    this.renderSections();
  }

  private startSelectedLevel(): void {
    const level = this.levels[this.selectedLevelIndex];
    if (!level) {
      return;
    }
    this.transitionTo('GameScene', { levelId: level.id });
  }

  private goBackToMenu(): void {
    const level = this.levels[this.selectedLevelIndex];
    this.transitionTo('MainMenuScene', { levelId: level?.id ?? DEFAULT_LEVEL_ID });
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.layoutBackground(gameSize.width, gameSize.height);
    this.applyResponsiveStyles();
  }

  private handleShutdown(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    window.removeEventListener('resize', this.handleWindowResize);
    window.visualViewport?.removeEventListener('resize', this.handleWindowResize);
    document.removeEventListener('keydown', this.handleDocumentKeyDown);
    this.destroyDomLevelPanel();
  }

  private destroyDomLevelPanel(): void {
    if (this.sectionsOverlay) {
      this.sectionsOverlay.removeEventListener('click', this.handleOverlayClick);
    }
    if (this.sectionsCloseButton) {
      this.sectionsCloseButton.removeEventListener('click', this.handleBackClick);
    }
    if (this.playButton) {
      this.playButton.removeEventListener('click', this.handlePlayClick);
    }

    this.levelButtons = [];
    this.sectionsScroll = null;
    this.sectionsGrid = null;
    this.sectionsCloseButton = null;
    this.playButton = null;
    this.sectionsPanel = null;
    this.sectionsOverlay = null;
    this.selectedLevelCaption = null;

    this.root?.remove();
    this.root = null;
  }

  private transitionTo(sceneKey: string, data?: Record<string, unknown>): void {
    if (this.isTransitioning) {
      return;
    }
    this.isTransitioning = true;

    // Ensure DOM overlay and listeners are gone before swapping scenes.
    this.destroyDomLevelPanel();
    window.removeEventListener('resize', this.handleWindowResize);
    window.visualViewport?.removeEventListener('resize', this.handleWindowResize);
    document.removeEventListener('keydown', this.handleDocumentKeyDown);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);

    this.time.delayedCall(0, () => {
      this.scene.start(sceneKey, data);
    });
  }

  private readonly handleWindowResize = (): void => {
    this.applyResponsiveStyles();
  };

  private readonly handleOverlayClick = (event: MouseEvent): void => {
    if (!this.sectionsOverlay) {
      return;
    }
    if (event.target === this.sectionsOverlay) {
      this.goBackToMenu();
    }
  };

  private readonly handleBackClick = (): void => {
    this.goBackToMenu();
  };

  private readonly handlePlayClick = (): void => {
    this.startSelectedLevel();
  };

  private readonly handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (!this.root) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.goBackToMenu();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      this.startSelectedLevel();
    }
  };

  private triggerHaptic(type: HapticPattern): void {
    if (!this.hapticEnabled) return;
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
}

