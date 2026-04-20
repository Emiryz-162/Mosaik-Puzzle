import * as Phaser from 'phaser';
import { Tile } from './Tile';
import {
  CANVAS_WIDTH, CANVAS_HEIGHT,
  TILE_STEP, TILE_SIZE, PYRAMID_LAYERS, PYRAMID_LAYER_SIZES,
  TILE_TYPES, REVEAL_DURATION,
} from '../config';

export class Board {
  private scene: Phaser.Scene;
  // tiles[layer][index] - layer 0 = top (smallest), layer N-1 = bottom (widest)
  tiles: Tile[][] = [];
  private onTileClick: (tile: Tile) => void;

  constructor(scene: Phaser.Scene, onTileClick: (tile: Tile) => void) {
    this.scene = scene;
    this.onTileClick = onTileClick;
  }

  build(): void {
    const typePool = this.buildTypePool();
    let idCounter = 0;

    for (let L = 0; L < PYRAMID_LAYERS; L++) {
      const layerTiles: Tile[] = [];
      const size = PYRAMID_LAYER_SIZES[L];

      // Every layer is centered exactly on the same board midpoint.
      const layerPixelSpan = size * TILE_STEP;
      const startX = CANVAS_WIDTH / 2 - layerPixelSpan / 2 + TILE_STEP / 2;
      const startY = CANVAS_HEIGHT / 2 - layerPixelSpan / 2 + TILE_STEP / 2;

      for (let gy = 0; gy < size; gy++) {
        for (let gx = 0; gx < size; gx++) {
          const worldX = startX + gx * TILE_STEP;
          const worldY = startY + gy * TILE_STEP;
          const type = typePool[idCounter % typePool.length];

          const tile = new Tile(this.scene, {
            id: idCounter++,
            type,
            layer: L,
            gridX: gx,
            gridY: gy,
          }, worldX, worldY);

          tile.on('pointerdown', () => this.onTileClick(tile));
          layerTiles.push(tile);
        }
      }

      this.tiles.push(layerTiles);
    }

    this.refreshAccessibility();
  }

  // A tile is accessible only if no upper tile overlaps it at all.
  isTileAccessible(tile: Tile, ignoredTileIds?: Set<number>): boolean {
    if (tile.isRemoved) return false;
    if (ignoredTileIds?.has(tile.id)) return false;

    for (let upperLayerIndex = 0; upperLayerIndex < tile.layer; upperLayerIndex++) {
      const upperLayer = this.tiles[upperLayerIndex] ?? [];
      for (const upperTile of upperLayer) {
        if (upperTile.isRemoved) continue;
        if (ignoredTileIds?.has(upperTile.id)) continue;
        if (this.overlaps(upperTile, tile)) return false;
      }
    }

    return true;
  }

  refreshAccessibility(): void {
    for (const layer of this.tiles) {
      for (const tile of layer) {
        if (!tile.isRemoved) {
          tile.setAccessible(this.isTileAccessible(tile));
        }
      }
    }
  }

  // Find blocked tiles that become accessible after matchedA/matchedB removal.
  getRevealCandidates(matchedA: Tile, matchedB: Tile): Tile[] {
    const candidates: Tile[] = [];
    const ignoredTileIds = new Set<number>([matchedA.id, matchedB.id]);

    for (const layer of this.tiles) {
      for (const tile of layer) {
        if (tile.isRemoved) continue;
        if (ignoredTileIds.has(tile.id)) continue;

        const accessibleNow = this.isTileAccessible(tile);
        if (accessibleNow) continue;

        const accessibleAfterMatch = this.isTileAccessible(tile, ignoredTileIds);
        if (accessibleAfterMatch) {
          candidates.push(tile);
        }
      }
    }

    return candidates;
  }

  // Flash reveal for memory effect, then call onComplete when all done
  revealTemporarily(tiles: Tile[], onComplete: () => void, duration: number = REVEAL_DURATION): void {
    if (tiles.length === 0) {
      onComplete();
      return;
    }

    let completed = 0;
    for (const tile of tiles) {
      tile.flashReveal(duration, () => {
        completed++;
        if (completed === tiles.length) onComplete();
      });
    }
  }

  isCleared(): boolean {
    return this.tiles.every(layer => layer.every(tile => tile.isRemoved));
  }

  private buildTypePool(): string[] {
    const totalTiles = this.getTotalTileCount();
    const pairCount = totalTiles / 2;
    const pool: string[] = [];

    for (let i = 0; i < pairCount; i++) {
      const type = TILE_TYPES[i % TILE_TYPES.length];
      pool.push(type, type);
    }

    return this.shuffle(pool);
  }

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  private overlaps(a: Tile, b: Tile): boolean {
    const half = TILE_SIZE / 2;
    const aLeft = a.worldX - half;
    const aRight = a.worldX + half;
    const aTop = a.worldY - half;
    const aBottom = a.worldY + half;

    const bLeft = b.worldX - half;
    const bRight = b.worldX + half;
    const bTop = b.worldY - half;
    const bBottom = b.worldY + half;

    return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
  }

  private getTotalTileCount(): number {
    return PYRAMID_LAYER_SIZES.reduce((sum, size) => sum + size * size, 0);
  }
}
