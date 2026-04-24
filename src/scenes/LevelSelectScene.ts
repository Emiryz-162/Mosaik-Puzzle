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
  private static readonly STYLE_ID = 'mosaik-level-select-style';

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
    this.ensureStyles();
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

  private ensureStyles(): void {
    if (document.getElementById(LevelSelectScene.STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = LevelSelectScene.STYLE_ID;
    style.textContent = `
.mosaik-level-select-root {
  position: fixed;
  inset: 0;
  z-index: 50;
  pointer-events: none;
  touch-action: auto;
}

.mosaik-level-select-root .sections-overlay {
  position: absolute;
  inset: 0;
  display: none;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 72% 10%, rgba(216, 180, 118, 0.22), rgba(216, 180, 118, 0) 38%),
    radial-gradient(circle at 18% 84%, rgba(159, 47, 31, 0.22), rgba(159, 47, 31, 0) 45%),
    rgba(19, 13, 12, 0.62);
  backdrop-filter: blur(4px);
  pointer-events: none;
  padding: 14px;
  touch-action: auto;
}

.mosaik-level-select-root .sections-overlay.is-open {
  display: flex;
  pointer-events: auto;
}

.mosaik-level-select-root .sections-panel {
  width: min(620px, calc(var(--app-vw, 100vw) - 18px));
  height: clamp(360px, 86vh, 780px);
  border-radius: 18px;
  border: 1px solid rgba(216, 180, 118, 0.72);
  background:
    linear-gradient(180deg, rgba(42, 27, 24, 0.96), rgba(23, 16, 14, 0.95)),
    radial-gradient(circle at 12% 6%, rgba(216, 180, 118, 0.1), rgba(216, 180, 118, 0) 45%);
  box-shadow:
    0 26px 40px rgba(0, 0, 0, 0.52),
    inset 0 0 0 1px rgba(243, 231, 210, 0.17);
  padding: 14px;
  pointer-events: auto;
  font-family: var(--jp-font-ui, "Yu Gothic UI", "Hiragino Kaku Gothic ProN", "Meiryo", "Noto Sans JP", sans-serif);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: 12px;
  overflow: hidden;
  touch-action: pan-y;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.mosaik-level-select-root .sections-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(216, 180, 118, 0.26);
}

.mosaik-level-select-root .sections-title {
  margin: 0;
  font-size: clamp(30px, 5vw, 46px);
  line-height: 1;
  letter-spacing: 0.04em;
  font-weight: 700;
  color: var(--jp-text-light, #f9f1e6);
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.44);
  font-family: var(--jp-font-display, "Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", "Noto Serif JP", serif);
}

.mosaik-level-select-root .sections-subtitle {
  margin: 7px 0 0;
  color: var(--jp-text-muted, #d8c6a8);
  font-size: 14px;
  letter-spacing: 0.02em;
  font-weight: 600;
}

.mosaik-level-select-root .sections-close-btn {
  min-width: 102px;
  min-height: 46px;
  border-radius: 6px;
  border: 2px solid rgba(216, 180, 118, 0.62);
  background: linear-gradient(180deg, rgba(35, 56, 78, 0.95), rgba(26, 42, 58, 0.95));
  color: var(--jp-text-light, #f9f1e6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.02em;
  transition: transform 120ms ease, filter 120ms ease;
  box-shadow: inset 0 0 0 1px rgba(243, 231, 210, 0.16);
}

.mosaik-level-select-root .sections-close-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.07);
}

.mosaik-level-select-root .sections-close-btn:active {
  transform: translateY(1px);
}

.mosaik-level-select-root .sections-scroll {
  min-height: 0;
  border-radius: 12px;
  border: 1px solid rgba(216, 180, 118, 0.36);
  background:
    linear-gradient(180deg, rgba(19, 13, 12, 0.5), rgba(19, 13, 12, 0.5)),
    radial-gradient(circle at 100% 0%, rgba(216, 180, 118, 0.08), rgba(216, 180, 118, 0) 36%);
  padding: 10px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: rgba(216, 180, 118, 0.88) rgba(19, 13, 12, 0.72);
}

.mosaik-level-select-root .sections-scroll::-webkit-scrollbar {
  width: 11px;
}

.mosaik-level-select-root .sections-scroll::-webkit-scrollbar-track {
  border-radius: 999px;
  background: rgba(19, 13, 12, 0.76);
}

.mosaik-level-select-root .sections-scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  border: 2px solid rgba(19, 13, 12, 0.64);
  background: linear-gradient(180deg, rgba(216, 180, 118, 0.96), rgba(180, 137, 74, 0.94));
}

.mosaik-level-select-root .sections-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  align-content: start;
}

.mosaik-level-select-root .sections-level-btn {
  min-height: 74px;
  aspect-ratio: 1 / 1;
  border-radius: 6px;
  border: 1px solid rgba(216, 180, 118, 0.54);
  background: linear-gradient(180deg, rgba(243, 231, 210, 0.96), rgba(219, 200, 172, 0.95));
  box-shadow:
    0 7px 16px rgba(0, 0, 0, 0.35),
    inset 0 0 0 1px rgba(255, 255, 255, 0.34);
  color: var(--jp-text-deep, #352015);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 10px;
  cursor: pointer;
  transition: transform 120ms ease, filter 120ms ease, opacity 120ms ease, border-color 120ms ease;
  text-align: center;
  width: 100%;
  appearance: none;
  -webkit-appearance: none;
}

.mosaik-level-select-root .sections-level-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.02);
}

.mosaik-level-select-root .sections-level-btn:active {
  transform: translateY(1px);
}

.mosaik-level-select-root .sections-level-number {
  font-family: var(--jp-font-display, "Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", "Noto Serif JP", serif);
  font-size: clamp(26px, 5.2vw, 40px);
  line-height: 1;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.mosaik-level-select-root .sections-level-btn.done {
  border-color: rgba(61, 111, 99, 0.96);
}

.mosaik-level-select-root .sections-level-btn.current {
  background: linear-gradient(180deg, rgba(168, 55, 35, 0.98), rgba(139, 42, 26, 0.98));
  border-color: rgba(216, 180, 118, 0.95);
  color: var(--jp-text-light, #f9f1e6);
  box-shadow:
    0 10px 18px rgba(0, 0, 0, 0.44),
    inset 0 0 0 1px rgba(243, 231, 210, 0.24);
}

.mosaik-level-select-root .sections-level-btn.locked {
  background: linear-gradient(180deg, rgba(76, 60, 55, 0.8), rgba(56, 44, 39, 0.84));
  color: rgba(216, 198, 168, 0.66);
  border-color: rgba(216, 180, 118, 0.26);
  cursor: default;
  box-shadow: none;
}

.mosaik-level-select-root .sections-level-btn.locked:hover,
.mosaik-level-select-root .sections-level-btn.locked:active {
  transform: none;
  filter: none;
}

.mosaik-level-select-root .sections-actions {
  display: block;
  padding-top: 2px;
}

.mosaik-level-select-root .sections-action-btn {
  min-height: 56px;
  width: 100%;
  border-radius: 6px;
  border: 2px solid transparent;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.03em;
  cursor: pointer;
  transition: transform 120ms ease, filter 120ms ease;
  appearance: none;
  -webkit-appearance: none;
  font-family: var(--jp-font-display, "Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", "Noto Serif JP", serif);
}

.mosaik-level-select-root .sections-action-btn.primary {
  background: linear-gradient(180deg, rgba(168, 55, 35, 0.98), rgba(139, 42, 26, 0.98));
  color: var(--jp-text-light, #f9f1e6);
  border-color: rgba(216, 180, 118, 0.82);
  box-shadow:
    0 12px 18px rgba(0, 0, 0, 0.4),
    inset 0 0 0 1px rgba(243, 231, 210, 0.26);
}

.mosaik-level-select-root .sections-action-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.03);
}

.mosaik-level-select-root .sections-action-btn:active {
  transform: translateY(1px);
}

.mosaik-level-select-root .sections-action-btn:disabled {
  opacity: 0.6;
  cursor: default;
  transform: none;
  filter: none;
}

@media (max-width: 560px) {
  .mosaik-level-select-root .sections-panel {
    width: calc(var(--app-vw, 100vw) - 12px);
    border-radius: 14px;
    padding: 11px;
    gap: 10px;
  }

  .mosaik-level-select-root .sections-title {
    font-size: clamp(26px, 7vw, 36px);
  }

  .mosaik-level-select-root .sections-subtitle {
    font-size: 13px;
  }

  .mosaik-level-select-root .sections-close-btn {
    min-width: 92px;
    min-height: 42px;
    font-size: 16px;
  }

  .mosaik-level-select-root .sections-grid {
    gap: 7px;
  }

  .mosaik-level-select-root .sections-level-btn {
    min-height: 68px;
    border-radius: 6px;
  }

  .mosaik-level-select-root .sections-level-number {
    font-size: clamp(24px, 7.2vw, 34px);
  }

  .mosaik-level-select-root .sections-action-btn {
    min-height: 52px;
    font-size: 19px;
  }
}

@media (max-width: 380px) {
  .mosaik-level-select-root .sections-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
`;

    document.head.appendChild(style);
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
