import * as Phaser from 'phaser';
import { Tile } from './Tile';
import { Board } from './Board';
import { GameState, type MoveKind, type MoveRecord } from '../types';
import { REVEAL_DURATION, MATCH_CONFIRM_DURATION, UNDO_REWIND_DURATION } from '../config';

export class SelectionManager {
  private scene: Phaser.Scene;
  private board: Board;
  private state: GameState = GameState.IDLE;
  private selected: Tile[] = [];
  private moveHistory: MoveRecord[] = [];
  private nextMoveRecordId: number = 1;

  constructor(scene: Phaser.Scene, board: Board) {
    this.scene = scene;
    this.board = board;
  }

  onTileClick(tile: Tile): void {
    if (this.state === GameState.IDLE && this.selected.length === 0) {
      const rebalanced = this.board.ensurePlayableState();
      if (rebalanced) this.scene.events.emit('board:rebalanced');
    }

    if (this.state !== GameState.IDLE && this.state !== GameState.SELECTING) return;
    if (!this.board.isTileAccessible(tile)) return;
    if (this.selected.includes(tile)) return;

    tile.setSelected(true);
    this.selected.push(tile);

    if (this.selected.length === 1) {
      this.state = GameState.SELECTING;
    } else {
      this.resolveSelection();
    }
  }

  private resolveSelection(): void {
    this.state = GameState.RESOLVING;
    const [a, b] = this.selected;
    const isMatch = a.type === b.type;
    this.scene.events.emit('move:made');

    if (!isMatch) {
      a.playWrongSelectionShake(REVEAL_DURATION);
      b.playWrongSelectionShake(REVEAL_DURATION);
    }

    this.board.revealTemporarily([a, b], () => {
      if (isMatch) {
        this.handleMatch(a, b);
        return;
      }
      this.handleNoMatch(a, b);
    }, REVEAL_DURATION);
  }

  private handleMatch(a: Tile, b: Tile): void {
    // 1. Find tiles that will be revealed before removing a & b
    const revealCandidates = this.board.getRevealCandidates(a, b);
    const revealCandidateIds = revealCandidates.map(tile => tile.id);

    // 2. Match confirm pop
    let confirmedCount = 0;
    const onConfirmDone = () => {
      confirmedCount++;
      if (confirmedCount < 2) return;

      // 3. Remove matched tiles
      let removedCount = 0;
      const onTileRemoved = () => {
        removedCount++;
        if (removedCount < 2) return;

        this.board.refreshAccessibility();
        this.recordMove('match', a, b, [a.id, b.id], revealCandidateIds);

        if (this.board.isCleared()) {
          this.state = GameState.IDLE;
          this.selected = [];
          this.scene.events.emit('board:cleared');
          return;
        }

        // 4. Memory reveal flash
        this.state = GameState.REVEALING;
        this.board.revealTemporarily(revealCandidates, () => {
          this.state = GameState.IDLE;
          this.selected = [];
          const rebalanced = this.board.ensurePlayableState();
          if (rebalanced) this.scene.events.emit('board:rebalanced');
          this.scene.events.emit('match:complete');
        });
      };

      const onTileRemoveStart = () => {
        this.board.refreshExposedFaces();
      };

      a.playRemoveAnim(onTileRemoved, onTileRemoveStart);
      b.playRemoveAnim(onTileRemoved, onTileRemoveStart);
    };

    a.playMatchConfirmPop(MATCH_CONFIRM_DURATION, onConfirmDone);
    b.playMatchConfirmPop(MATCH_CONFIRM_DURATION, onConfirmDone);
  }

  private handleNoMatch(a: Tile, b: Tile): void {
    this.state = GameState.HIDING;
    a.setSelected(false);
    b.setSelected(false);
    this.recordMove('mismatch', a, b, [], []);
    this.selected = [];
    this.state = GameState.IDLE;
    const rebalanced = this.board.ensurePlayableState();
    if (rebalanced) this.scene.events.emit('board:rebalanced');
    this.scene.events.emit('mismatch:reset');
  }

  getState(): GameState {
    return this.state;
  }

  getLastMoveRecord(): MoveRecord | undefined {
    if (this.moveHistory.length === 0) return undefined;
    return this.moveHistory[this.moveHistory.length - 1];
  }

  canUndo(): boolean {
    return this.state === GameState.IDLE && this.selected.length === 0 && this.moveHistory.length > 0;
  }

  undoLastMove(): MoveRecord | undefined {
    if (!this.canUndo()) return undefined;

    const lastMove = this.popLastMoveRecord();
    if (!lastMove) return undefined;

    this.board.getTileById(lastMove.firstTileId)?.setSelected(false);
    this.board.getTileById(lastMove.secondTileId)?.setSelected(false);
    this.selected = [];

    if (lastMove.kind === 'match') {
      const restoredTiles = this.board.restoreTiles(lastMove.removedTileIds);
      if (restoredTiles.length > 0) {
        this.state = GameState.REVEALING;
        for (const tile of restoredTiles) {
          tile.playHintPulse(UNDO_REWIND_DURATION);
        }
        this.board.revealTemporarily(restoredTiles, () => {
          this.state = GameState.IDLE;
          this.board.refreshAccessibility();
          this.scene.events.emit('undo:applied', lastMove);
        }, UNDO_REWIND_DURATION);
        return lastMove;
      }
    }

    this.state = GameState.IDLE;
    this.board.refreshAccessibility();
    this.scene.events.emit('undo:applied', lastMove);
    return lastMove;
  }

  popLastMoveRecord(): MoveRecord | undefined {
    const popped = this.moveHistory.pop();
    if (popped) {
      this.scene.events.emit('history:changed', this.moveHistory.length);
    }
    return popped;
  }

  private recordMove(
    kind: MoveKind,
    firstTile: Tile,
    secondTile: Tile,
    removedTileIds: number[],
    revealCandidateIds: number[],
  ): void {
    this.moveHistory.push({
      id: this.nextMoveRecordId++,
      kind,
      firstTileId: firstTile.id,
      secondTileId: secondTile.id,
      removedTileIds: removedTileIds.slice(),
      revealCandidateIds: revealCandidateIds.slice(),
      createdAt: Date.now(),
    });
    this.scene.events.emit('history:changed', this.moveHistory.length);
  }
}
