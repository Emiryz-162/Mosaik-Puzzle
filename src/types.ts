export enum GameState {
  IDLE = 'idle',
  SELECTING = 'selecting',
  RESOLVING = 'resolving',
  REVEALING = 'revealing',
  HIDING = 'hiding',
}

export type MoveKind = 'match' | 'mismatch';

export interface MoveRecord {
  id: number;
  kind: MoveKind;
  firstTileId: number;
  secondTileId: number;
  removedTileIds: number[];
  revealCandidateIds: number[];
  createdAt: number;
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
