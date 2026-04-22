import * as Phaser from 'phaser';
import { Tile } from './Tile';
import {
  CANVAS_WIDTH, CANVAS_HEIGHT,
  TILE_SIZE, TILE_GAP, PYRAMID_LAYERS, PYRAMID_LAYER_SIZES,
  TILE_TYPES, REVEAL_DURATION,
} from '../config';

export class Board {
  private scene: Phaser.Scene;
  // tiles[layer][index] - layer 0 = top (smallest), layer N-1 = bottom (widest)
  tiles: Tile[][] = [];
  private onTileClick: (tile: Tile) => void;
  private viewWidth: number = CANVAS_WIDTH;
  private viewHeight: number = CANVAS_HEIGHT;
  private tileSize: number = TILE_SIZE;
  private tileGapX: number = TILE_GAP;
  private tileGapY: number = TILE_GAP;
  private tileStepX: number = Tile.getTemplateMetrics(TILE_SIZE).faceWidth + TILE_GAP;
  private tileStepY: number = Tile.getTemplateMetrics(TILE_SIZE).faceHeight + TILE_GAP;
  private nextTypeAssignIndex: number = 0;
  private layoutRotationAngle: number = 0;
  private layoutHalfTurnParity: 0 | 1 = 0;
  private isRotatingLayout: boolean = false;
  private layoutRotationTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, onTileClick: (tile: Tile) => void) {
    this.scene = scene;
    this.onTileClick = onTileClick;
  }

  build(viewWidth: number = CANVAS_WIDTH, viewHeight: number = CANVAS_HEIGHT): void {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.layoutRotationTween?.remove();
    this.layoutRotationTween = undefined;
    this.layoutRotationAngle = 0;
    this.layoutHalfTurnParity = 0;
    this.isRotatingLayout = false;

    this.tiles = [];
    let idCounter = 0;

    for (let L = 0; L < PYRAMID_LAYERS; L++) {
      const layerTiles: Tile[] = [];
      const size = PYRAMID_LAYER_SIZES[L];

      for (let gy = 0; gy < size; gy++) {
        for (let gx = 0; gx < size; gx++) {
          const tile = this.createBaseTileModel(idCounter++, L, gx, gy);

          tile.on('pointerdown', () => this.onTileClick(tile));
          layerTiles.push(tile);
        }
      }

      this.tiles.push(layerTiles);
    }

    this.assignInitialPlayableTypes();
    this.refreshAccessibility();
  }

  resize(viewWidth: number, viewHeight: number): void {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.layoutTiles();
    this.refreshAccessibility();
  }

  isLayoutRotationInProgress(): boolean {
    return this.isRotatingLayout;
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
        if (!tile.isRemoved && !tile.isRemoving) {
          tile.setAccessible(this.isTileAccessible(tile));
        }
      }
    }
    this.refreshExtrusionVisibility();
  }

  refreshExposedFaces(): void {
    this.refreshExtrusionVisibility();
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

  getTileById(tileId: number): Tile | undefined {
    for (const layer of this.tiles) {
      const found = layer.find(tile => tile.id === tileId);
      if (found) return found;
    }
    return undefined;
  }

  restoreTiles(tileIds: number[]): Tile[] {
    const restoredTiles: Tile[] = [];

    for (const tileId of tileIds) {
      const tile = this.getTileById(tileId);
      if (!tile || !tile.isRemoved) continue;
      tile.restoreFromRemovedState();
      restoredTiles.push(tile);
    }

    if (restoredTiles.length > 0) {
      this.refreshAccessibility();
    }

    return restoredTiles;
  }

  getAccessibleMatchingPair(): [Tile, Tile] | undefined {
    const firstByType = new Map<string, Tile>();

    for (const tile of this.getActiveTiles()) {
      if (!this.isTileAccessible(tile)) continue;

      const first = firstByType.get(tile.type);
      if (first) {
        return [first, tile];
      }

      firstByType.set(tile.type, tile);
    }

    return undefined;
  }

  rotateLayoutByHalfTurn(duration: number, onComplete?: () => void): boolean {
    if (this.isRotatingLayout) return false;

    this.isRotatingLayout = true;
    const nextParity: 0 | 1 = this.layoutHalfTurnParity === 0 ? 1 : 0;
    const startAngle = this.layoutRotationAngle;
    const endAngle = startAngle + Math.PI;
    const rotationState = { angle: startAngle };

    this.layoutRotationTween?.remove();
    this.layoutRotationTween = this.scene.tweens.add({
      targets: rotationState,
      angle: endAngle,
      duration,
      ease: 'Cubic.easeInOut',
      onUpdate: () => {
        this.layoutRotationAngle = rotationState.angle;
        this.layoutTiles();
      },
      onComplete: () => {
        this.layoutRotationTween = undefined;
        this.layoutHalfTurnParity = nextParity;
        this.layoutRotationAngle = this.layoutHalfTurnParity === 0 ? 0 : Math.PI;
        this.layoutTiles();
        this.refreshAccessibility();
        this.isRotatingLayout = false;
        onComplete?.();
      },
    });

    return true;
  }

  private layoutTilesAndAssignTypes(typePool: string[]): void {
    this.nextTypeAssignIndex = 0;
    this.layoutTiles((tile) => {
      const type = typePool[this.nextTypeAssignIndex % typePool.length];
      tile.setType(type);
      this.nextTypeAssignIndex++;
    });
  }

  private assignInitialPlayableTypes(maxAttempts: number = 96): void {
    if (this.tiles.length === 0) return;

    let fallbackPool = this.buildTypePool();
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const typePool = this.buildTypePool();
      fallbackPool = typePool;
      this.layoutTilesAndAssignTypes(typePool);
      this.refreshAccessibility();
      if (this.getAccessibleMatchingPair()) return;
    }

    // If attempts fail, keep last generated distribution and continue gracefully.
    this.layoutTilesAndAssignTypes(fallbackPool);
  }

  private layoutTiles(onTileLaidOut?: (tile: Tile) => void): void {
    const maxLayerSize = Math.max(...PYRAMID_LAYER_SIZES);
    const horizontalPadding = Math.max(16, this.viewWidth * 0.06);
    const verticalPadding = Math.max(24, this.viewHeight * 0.17);
    const availableWidth = Math.max(160, this.viewWidth - horizontalPadding * 2);
    const availableHeight = Math.max(160, this.viewHeight - verticalPadding * 2);
    const minTileSize = 28;
    const maxTileSizeFromWidth = Math.floor(availableWidth / Math.max(1, maxLayerSize));
    const maxTileSizeFromHeight = Math.floor(availableHeight / Math.max(1, maxLayerSize));
    let normalizedSize = Math.max(minTileSize, Math.min(maxTileSizeFromWidth, maxTileSizeFromHeight));
    const gapX = 0;
    const gapY = 0;
    const borderWidth = 1;
    let template = Tile.getTemplateMetrics(normalizedSize, borderWidth);

    while (
      normalizedSize > minTileSize &&
      (
        template.faceWidth * maxLayerSize > availableWidth ||
        template.faceHeight * maxLayerSize > availableHeight
      )
    ) {
      normalizedSize--;
      template = Tile.getTemplateMetrics(normalizedSize, borderWidth);
    }

    this.tileGapX = gapX;
    this.tileGapY = gapY;
    this.tileSize = normalizedSize;
    this.tileStepX = template.faceWidth + gapX;
    this.tileStepY = template.faceHeight + gapY;

    const boardCenterX = this.viewWidth / 2;
    const boardCenterY = this.viewHeight / 2;

    for (let L = 0; L < PYRAMID_LAYERS; L++) {
      const sizeInTiles = PYRAMID_LAYER_SIZES[L];
      const layerTiles = this.tiles[L] ?? [];
      const layerPixelWidth = sizeInTiles * this.tileStepX;
      const layerPixelHeight = sizeInTiles * this.tileStepY;
      const startX = boardCenterX - layerPixelWidth / 2 + this.tileStepX / 2;
      const startY = boardCenterY - layerPixelHeight / 2 + this.tileStepY / 2;

      for (const tile of layerTiles) {
        const baseX = startX + tile.gridX * this.tileStepX;
        const baseY = startY + tile.gridY * this.tileStepY;
        const [worldX, worldY] = this.rotatePointAround(
          baseX,
          baseY,
          boardCenterX,
          boardCenterY,
          this.layoutRotationAngle,
        );
        tile.setLayout(worldX, worldY, this.tileSize, borderWidth);
        onTileLaidOut?.(tile);
      }
    }
  }

  private rotatePointAround(
    x: number,
    y: number,
    centerX: number,
    centerY: number,
    angle: number,
  ): [number, number] {
    if (Math.abs(angle) < 0.0001) return [x, y];

    const dx = x - centerX;
    const dy = y - centerY;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    return [
      centerX + dx * cos - dy * sin,
      centerY + dx * sin + dy * cos,
    ];
  }

  private createBaseTileModel(id: number, layer: number, gridX: number, gridY: number): Tile {
    // Empty template first; type/icon is assigned after board placement.
    const placeholderType = TILE_TYPES[0];
    return new Tile(this.scene, {
      id,
      type: placeholderType,
      layer,
      gridX,
      gridY,
    }, 0, 0);
  }

  private refreshExtrusionVisibility(): void {
    // When layout is half-turned, screen-right/screen-bottom neighbors map to inverse grid directions.
    const rightNeighborOffsetX = this.layoutHalfTurnParity === 0 ? 1 : -1;
    const bottomNeighborOffsetY = this.layoutHalfTurnParity === 0 ? 1 : -1;

    for (let layerIndex = 0; layerIndex < this.tiles.length; layerIndex++) {
      const layer = this.tiles[layerIndex];
      for (const tile of layer) {
        if (tile.isRemoved) continue;

        const hasBottomNeighbor = this.hasTileAt(layerIndex, tile.gridX, tile.gridY + bottomNeighborOffsetY);
        const hasRightNeighbor = this.hasTileAt(layerIndex, tile.gridX + rightNeighborOffsetX, tile.gridY);
        const rightTopCoveredByUpper = this.hasUpperCoverAtRightTop(tile);
        // Keep top-face borders wrapping onto right faces; only suppress if physically covered.
        const showRightTopEdge = !rightTopCoveredByUpper;
        tile.setExtrusionVisibility(
          !hasBottomNeighbor,
          !hasRightNeighbor,
          showRightTopEdge,
          true,
        );
      }
    }
  }

  private hasUpperCoverAtRightTop(tile: Tile): boolean {
    const faceRight = tile.worldX + tile.width / 2;
    const faceTop = tile.worldY - tile.height / 2;
    const probeSize = 4;
    const probeHalf = probeSize / 2;
    const probeX = faceRight + probeHalf;
    const probeY = faceTop + probeHalf;

    const probeLeft = probeX - probeHalf;
    const probeRight = probeX + probeHalf;
    const probeTop = probeY - probeHalf;
    const probeBottom = probeY + probeHalf;

    for (let upperLayerIndex = 0; upperLayerIndex < tile.layer; upperLayerIndex++) {
      const upperLayer = this.tiles[upperLayerIndex] ?? [];
      for (const upperTile of upperLayer) {
        if (upperTile.isRemoved || upperTile.isRemoving) continue;

        const upperHalfWidth = upperTile.width / 2;
        const upperHalfHeight = upperTile.height / 2;
        const upperLeft = upperTile.worldX - upperHalfWidth;
        const upperRight = upperTile.worldX + upperHalfWidth;
        const upperTop = upperTile.worldY - upperHalfHeight;
        const upperBottom = upperTile.worldY + upperHalfHeight;

        const intersects =
          probeLeft < upperRight &&
          probeRight > upperLeft &&
          probeTop < upperBottom &&
          probeBottom > upperTop;

        if (intersects) return true;
      }
    }

    return false;
  }

  private hasTileAt(layerIndex: number, gridX: number, gridY: number): boolean {
    const layer = this.tiles[layerIndex] ?? [];
    return layer.some(tile =>
      !tile.isRemoved &&
      !tile.isRemoving &&
      tile.gridX === gridX &&
      tile.gridY === gridY
    );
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
    // Treat near-touching corners/edges as overlap to avoid visual "front-pass" artifacts.
    const overlapPadding = 1;
    const halfWidthA = a.width / 2;
    const halfHeightA = a.height / 2;
    const halfWidthB = b.width / 2;
    const halfHeightB = b.height / 2;

    const aLeft = a.worldX - halfWidthA - overlapPadding;
    const aRight = a.worldX + halfWidthA + overlapPadding;
    const aTop = a.worldY - halfHeightA - overlapPadding;
    const aBottom = a.worldY + halfHeightA + overlapPadding;

    const bLeft = b.worldX - halfWidthB - overlapPadding;
    const bRight = b.worldX + halfWidthB + overlapPadding;
    const bTop = b.worldY - halfHeightB - overlapPadding;
    const bBottom = b.worldY + halfHeightB + overlapPadding;

    return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
  }

  private getTotalTileCount(): number {
    return PYRAMID_LAYER_SIZES.reduce((sum, size) => sum + size * size, 0);
  }
}
