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
    this.ensurePlayableState();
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

  ensurePlayableState(): boolean {
    if (this.isCleared()) return false;

    this.refreshAccessibility();
    if (this.hasAccessiblePair()) return false;

    const plannedPairs = this.generatePlayablePairs();
    if (plannedPairs.length > 0) {
      const pairTypes = this.buildPairTypePlan(plannedPairs.length);
      for (let i = 0; i < plannedPairs.length; i++) {
        const [a, b] = plannedPairs[i];
        const type = pairTypes[i];
        a.setType(type);
        b.setType(type);
      }
      this.refreshAccessibility();
      return true;
    }

    const forced = this.forceImmediatePair();
    if (forced) {
      this.refreshAccessibility();
    }
    return forced;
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

  private hasAccessiblePair(): boolean {
    const seenTypes = new Set<string>();
    for (const tile of this.getActiveTiles()) {
      if (!this.isTileAccessible(tile)) continue;
      if (seenTypes.has(tile.type)) return true;
      seenTypes.add(tile.type);
    }
    return false;
  }

  private forceImmediatePair(): boolean {
    const accessibleTiles = this.getActiveTiles().filter(tile => this.isTileAccessible(tile));
    if (accessibleTiles.length < 2) return false;

    const shuffled = this.shuffle(accessibleTiles.slice());
    const [first, second] = shuffled;
    const forcedType = TILE_TYPES[Math.floor(Math.random() * TILE_TYPES.length)];
    first.setType(forcedType);
    second.setType(forcedType);
    return true;
  }

  private generatePlayablePairs(maxAttempts: number = 128): Array<[Tile, Tile]> {
    const activeTiles = this.getActiveTiles();
    if (activeTiles.length === 0) return [];
    if (activeTiles.length % 2 !== 0) return [];

    const tileById = new Map<number, Tile>(activeTiles.map(tile => [tile.id, tile]));
    const activeIds = activeTiles.map(tile => tile.id);
    const blockers = this.buildBlockerMap(activeTiles);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const remaining = new Set<number>(activeIds);
      const pairIds: Array<[number, number]> = [];

      while (remaining.size > 0) {
        const accessibleIds = this.getAccessibleIdsFromRemaining(remaining, blockers);
        if (accessibleIds.length < 2) break;

        const [firstId, secondId] = this.pickPairForPlan(accessibleIds, tileById);
        remaining.delete(firstId);
        remaining.delete(secondId);
        pairIds.push([firstId, secondId]);
      }

      if (pairIds.length * 2 !== activeIds.length) continue;

      return pairIds.map(([a, b]) => [tileById.get(a)!, tileById.get(b)!]);
    }

    return [];
  }

  private pickPairForPlan(accessibleIds: number[], tileById: Map<number, Tile>): [number, number] {
    const ordered = accessibleIds.slice().sort((a, b) => {
      const tileA = tileById.get(a)!;
      const tileB = tileById.get(b)!;
      if (tileA.layer !== tileB.layer) return tileA.layer - tileB.layer;
      return a - b;
    });

    const poolSize = Math.min(6, ordered.length);
    const candidatePool = ordered.slice(0, poolSize);
    const firstId = candidatePool[Math.floor(Math.random() * candidatePool.length)];

    const secondCandidates = candidatePool.filter(id => id !== firstId);
    const fallback = ordered.filter(id => id !== firstId);
    const secondPool = secondCandidates.length > 0 ? secondCandidates : fallback;
    const secondId = secondPool[Math.floor(Math.random() * secondPool.length)];

    return [firstId, secondId];
  }

  private getAccessibleIdsFromRemaining(remaining: Set<number>, blockers: Map<number, Set<number>>): number[] {
    const accessibleIds: number[] = [];

    for (const tileId of remaining) {
      const tileBlockers = blockers.get(tileId);
      if (!tileBlockers || tileBlockers.size === 0) {
        accessibleIds.push(tileId);
        continue;
      }

      let blocked = false;
      for (const blockerId of tileBlockers) {
        if (remaining.has(blockerId)) {
          blocked = true;
          break;
        }
      }

      if (!blocked) accessibleIds.push(tileId);
    }

    return accessibleIds;
  }

  private buildBlockerMap(activeTiles: Tile[]): Map<number, Set<number>> {
    const blockers = new Map<number, Set<number>>();
    for (const tile of activeTiles) {
      blockers.set(tile.id, new Set<number>());
    }

    for (const lower of activeTiles) {
      const lowerBlockers = blockers.get(lower.id)!;
      for (const upper of activeTiles) {
        if (upper.id === lower.id) continue;
        if (upper.layer >= lower.layer) continue;
        if (this.overlaps(upper, lower)) {
          lowerBlockers.add(upper.id);
        }
      }
    }

    return blockers;
  }

  private buildPairTypePlan(pairCount: number): string[] {
    const pairTypes: string[] = [];
    for (let i = 0; i < pairCount; i++) {
      pairTypes.push(TILE_TYPES[i % TILE_TYPES.length]);
    }
    return this.shuffle(pairTypes);
  }

  private getActiveTiles(): Tile[] {
    return this.tiles.flat().filter(tile => !tile.isRemoved);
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
