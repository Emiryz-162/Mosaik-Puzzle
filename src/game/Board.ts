import * as Phaser from 'phaser';
import { Tile } from './Tile';
import {
  CANVAS_WIDTH, CANVAS_HEIGHT,
  TILE_SIZE, TILE_GAP,
  TILE_TYPES, REVEAL_DURATION,
} from '../config';
import { getDefaultLevel } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';

const VERTICAL_GAP_EXTRA = 6;

export type BoardPlayfieldBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export class Board {
  private scene: Phaser.Scene;
  // tiles[layer][index] - layer 0 = top (smallest), layer N-1 = bottom (widest)
  tiles: Tile[][] = [];
  private onTileClick: (tile: Tile) => void;
  private viewWidth: number = CANVAS_WIDTH;
  private viewHeight: number = CANVAS_HEIGHT;
  private tileSize: number = TILE_SIZE;
  private tileGapX: number = TILE_GAP;
  private tileGapY: number = TILE_GAP + VERTICAL_GAP_EXTRA;
  private tileStepX: number = Tile.getTemplateMetrics(TILE_SIZE).faceWidth + TILE_GAP;
  private tileStepY: number = Tile.getTemplateMetrics(TILE_SIZE).faceHeight + TILE_GAP + VERTICAL_GAP_EXTRA;
  private layerSizes: number[] = [];
  private layoutRotationAngle: number = 0;
  private layoutHalfTurnParity: 0 | 1 = 0;
  private isRotatingLayout: boolean = false;
  private layoutRotationTween?: Phaser.Tweens.Tween;
  private playfieldBounds?: BoardPlayfieldBounds;

  constructor(scene: Phaser.Scene, onTileClick: (tile: Tile) => void) {
    this.scene = scene;
    this.onTileClick = onTileClick;
  }

  build(
    viewWidth: number = CANVAS_WIDTH,
    viewHeight: number = CANVAS_HEIGHT,
    levelDefinition: LevelDefinition = getDefaultLevel(),
  ): void {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.layerSizes = levelDefinition.layerSizes.slice();
    if (this.layerSizes.length === 0) {
      throw new Error(`Level ${levelDefinition.id} has no layers.`);
    }
    this.layoutRotationTween?.remove();
    this.layoutRotationTween = undefined;
    this.layoutRotationAngle = 0;
    this.layoutHalfTurnParity = 0;
    this.isRotatingLayout = false;

    this.tiles = [];
    let idCounter = 0;

    for (let L = 0; L < this.layerSizes.length; L++) {
      const layerTiles: Tile[] = [];
      const size = this.layerSizes[L];

      for (let gy = 0; gy < size; gy++) {
        for (let gx = 0; gx < size; gx++) {
          const tile = this.createBaseTileModel(idCounter++, L, gx, gy, this.layerSizes.length);

          tile.on('pointerdown', () => this.onTileClick(tile));
          layerTiles.push(tile);
        }
      }

      this.tiles.push(layerTiles);
    }

    this.applyLevelDefinition(levelDefinition);
    this.refreshAccessibility();
  }

  resize(viewWidth: number, viewHeight: number): void {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.layoutTiles();
    this.refreshAccessibility();
  }

  setPlayfieldBounds(bounds?: BoardPlayfieldBounds): void {
    if (!bounds) {
      this.playfieldBounds = undefined;
    } else {
      const normalizedWidth = Math.max(1, bounds.width);
      const normalizedHeight = Math.max(1, bounds.height);
      this.playfieldBounds = {
        x: bounds.x,
        y: bounds.y,
        width: normalizedWidth,
        height: normalizedHeight,
      };
    }

    if (this.tiles.length === 0) return;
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

  private applyLevelDefinition(levelDefinition: LevelDefinition): void {
    const expectedTileCount = this.layerSizes.reduce((sum, size) => sum + size * size, 0);
    if (levelDefinition.tileTypesById.length !== expectedTileCount) {
      throw new Error(
        `Level ${levelDefinition.id} has ${levelDefinition.tileTypesById.length} tiles, expected ${expectedTileCount}.`,
      );
    }

    this.layoutTiles((tile) => {
      const tileType = levelDefinition.tileTypesById[tile.id];
      if (!tileType) {
        throw new Error(`Level ${levelDefinition.id} is missing tile type for tile id ${tile.id}.`);
      }
      tile.setType(tileType);
    });
  }

  private layoutTiles(onTileLaidOut?: (tile: Tile) => void): void {
    const maxLayerSize = Math.max(...this.layerSizes);
    const areaX = this.playfieldBounds?.x ?? 0;
    const areaY = this.playfieldBounds?.y ?? 0;
    const areaWidth = this.playfieldBounds?.width ?? this.viewWidth;
    const areaHeight = this.playfieldBounds?.height ?? this.viewHeight;
    const horizontalPadding = Math.max(10, areaWidth * 0.05);
    const verticalPadding = Math.max(14, areaHeight * 0.07);
    const availableWidth = Math.max(120, areaWidth - horizontalPadding * 2);
    const availableHeight = Math.max(120, areaHeight - verticalPadding * 2);
    const minTileSize = 22;
    const maxTileSizeFromWidth = Math.floor(availableWidth / Math.max(1, maxLayerSize));
    const maxTileSizeFromHeight = Math.floor(availableHeight / Math.max(1, maxLayerSize));
    let normalizedSize = Math.max(minTileSize, Math.min(maxTileSizeFromWidth, maxTileSizeFromHeight));
    const gapCount = Math.max(0, maxLayerSize - 1);
    let gapX = TILE_GAP;
    let gapY = TILE_GAP + VERTICAL_GAP_EXTRA;
    const borderWidth = 1;
    let template = Tile.getTemplateMetrics(normalizedSize, borderWidth);
    const fitsLayout = (): boolean => {
      const totalWidth = template.faceWidth * maxLayerSize + gapX * gapCount;
      const totalHeight = template.faceHeight * maxLayerSize + gapY * gapCount;
      return totalWidth <= availableWidth && totalHeight <= availableHeight;
    };

    while (normalizedSize > minTileSize && !fitsLayout()) {
      normalizedSize--;
      template = Tile.getTemplateMetrics(normalizedSize, borderWidth);
    }

    if (!fitsLayout() && gapCount > 0) {
      const maxGapX = Math.floor((availableWidth - template.faceWidth * maxLayerSize) / gapCount);
      const maxGapY = Math.floor((availableHeight - template.faceHeight * maxLayerSize) / gapCount);
      gapX = Math.max(0, Math.min(gapX, maxGapX));
      gapY = Math.max(0, Math.min(gapY, maxGapY));
    }

    this.tileGapX = gapX;
    this.tileGapY = gapY;
    this.tileSize = normalizedSize;
    this.tileStepX = template.faceWidth + gapX;
    this.tileStepY = template.faceHeight + gapY;

    const boardCenterX = areaX + areaWidth / 2;
    const boardCenterY = areaY + areaHeight / 2;

    for (let L = 0; L < this.layerSizes.length; L++) {
      const sizeInTiles = this.layerSizes[L];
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

  private createBaseTileModel(
    id: number,
    layer: number,
    gridX: number,
    gridY: number,
    totalLayers: number,
  ): Tile {
    // Empty template first; type/icon is assigned after board placement.
    const placeholderType = TILE_TYPES[0];
    const tile = new Tile(this.scene, {
      id,
      type: placeholderType,
      layer,
      gridX,
      gridY,
    }, 0, 0);
    tile.setTotalLayers(totalLayers);
    return tile;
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
}
