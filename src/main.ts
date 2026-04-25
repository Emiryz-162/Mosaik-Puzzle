import * as Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { MainMenuScene } from './scenes/MainMenuScene';

const MAX_RENDER_DPR_DESKTOP = 3;
const MAX_RENDER_DPR_MOBILE = 2;

let bootErrorShown = false;

const showBootError = (reason: unknown): void => {
  if (bootErrorShown) return;
  bootErrorShown = true;

  const message = reason instanceof Error ? reason.message : String(reason ?? 'Unknown error');
  console.error('[mosaik] boot error:', reason);

  const host = document.getElementById('game-root') ?? document.body;
  const panel = document.createElement('div');
  panel.setAttribute('role', 'alert');
  panel.style.position = 'fixed';
  panel.style.inset = '0';
  panel.style.zIndex = '9999';
  panel.style.display = 'grid';
  panel.style.placeItems = 'center';
  panel.style.padding = '16px';
  panel.style.background = 'rgba(19, 13, 12, 0.95)';
  panel.style.color = '#f9f1e6';
  panel.style.fontFamily = 'system-ui, sans-serif';
  panel.style.fontSize = '15px';
  panel.style.textAlign = 'center';
  panel.textContent = `Mosaik baslatilamadi: ${message}`;
  host.appendChild(panel);
};

const bindGlobalBootErrorHandlers = (): void => {
  window.addEventListener('error', event => {
    showBootError(event.error ?? event.message);
  });

  window.addEventListener('unhandledrejection', event => {
    showBootError(event.reason);
  });
};

const getRenderDpr = (): number => {
  const raw = window.devicePixelRatio || 1;
  let isCoarsePointer = false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    } catch {
      isCoarsePointer = false;
    }
  }
  const maxDpr = isCoarsePointer ? MAX_RENDER_DPR_MOBILE : MAX_RENDER_DPR_DESKTOP;
  // Keep fractional DPR for smoother scaling while capping mobile GPU load.
  return Math.max(1, Math.min(maxDpr, raw));
};

const getViewportSize = (): { width: number; height: number } => {
  const viewport = window.visualViewport;
  const width = Math.max(1, Math.round(viewport?.width ?? window.innerWidth));
  const height = Math.max(1, Math.round(viewport?.height ?? window.innerHeight));
  return { width, height };
};

const syncViewportCssVars = (): void => {
  const { width, height } = getViewportSize();
  const root = document.documentElement;
  root.style.setProperty('--app-vw', `${width}px`);
  root.style.setProperty('--app-vh', `${height}px`);
};

const createConfig = (): Phaser.Types.Core.GameConfig => {
  const dpr = getRenderDpr();
  const { width, height } = getViewportSize();

  return {
    type: Phaser.AUTO,
    width: Math.max(1, Math.round(width * dpr)),
    height: Math.max(1, Math.round(height * dpr)),
    autoRound: true,
    backgroundColor: '#130d0c',
    scene: [MainMenuScene, LevelSelectScene, GameScene],
    parent: 'game-root',
    scale: {
      mode: Phaser.Scale.NONE,
      expandParent: true,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      zoom: 1 / dpr,
    },
    render: {
      antialias: true,
      pixelArt: false,
    },
  };
};

bindGlobalBootErrorHandlers();
syncViewportCssVars();
let game: Phaser.Game | null = null;

try {
  game = new Phaser.Game(createConfig());
} catch (error) {
  showBootError(error);
}

const syncHighDpiCanvas = (): void => {
  if (!game) return;
  syncViewportCssVars();
  const dpr = getRenderDpr();
  const { width, height } = getViewportSize();
  const targetGameWidth = Math.max(1, Math.round(width * dpr));
  const targetGameHeight = Math.max(1, Math.round(height * dpr));
  const targetZoom = 1 / dpr;

  if (Math.abs(game.scale.zoom - targetZoom) > 0.0001) {
    game.scale.setZoom(targetZoom);
  }

  const currentWidth = Math.round(game.scale.gameSize.width);
  const currentHeight = Math.round(game.scale.gameSize.height);
  if (currentWidth !== targetGameWidth || currentHeight !== targetGameHeight) {
    game.scale.resize(targetGameWidth, targetGameHeight);
  }
};

let resizeRaf = 0;
const queueSyncHighDpiCanvas = (): void => {
  if (resizeRaf !== 0) return;
  resizeRaf = window.requestAnimationFrame(() => {
    resizeRaf = 0;
    syncHighDpiCanvas();
  });
};

window.addEventListener('resize', queueSyncHighDpiCanvas, { passive: true });
window.addEventListener('orientationchange', queueSyncHighDpiCanvas, { passive: true });
window.visualViewport?.addEventListener('resize', queueSyncHighDpiCanvas, { passive: true });
window.visualViewport?.addEventListener('scroll', queueSyncHighDpiCanvas, { passive: true });
