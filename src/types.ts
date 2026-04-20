export enum GameState {
  IDLE = 'idle',
  SELECTING = 'selecting',
  RESOLVING = 'resolving',
  REVEALING = 'revealing',
  HIDING = 'hiding',
}

export interface ITileData {
  id: number;
  type: string;
  layer: number;
  gridX: number;
  gridY: number;
  isRemoved: boolean;
  isRevealed: boolean;
}
