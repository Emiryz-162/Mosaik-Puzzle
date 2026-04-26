import * as Phaser from 'phaser';
import { Tile } from './Tile';
import {
  CANVAS_WIDTH, CANVAS_HEIGHT,
  TILE_SIZE, TILE_GAP,
  TILE_TYPES, REVEAL_DURATION,
} from '../config';
import { getDefaultLevel } from '../levels/catalog';
import type { LevelDefinition } from '../levels/types';
import {
  LAYER_STAGGER_X,
  LAYER_STAGGER_Y,
  parseLayoutLayers,
  type LayerBounds,
} from '../levels/layout';

const VERTICAL_GAP_EXTRA = 30;
const BOARD_EDGE_PADDING_MIN = 1;
const TILE_SIZE_BOOST_COARSE = 14;
const TILE_SIZE_BOOST_FINE = 8;

export type BoardPlayfieldBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type LayoutFootprint = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
};

type AxisBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export class Board {
  private scene: Phaser.Scene;
  // tiles[layer][index] - layer 0 = top (smallest), layer N-1 = bottom (widest)
  tiles: Tile[][] = [];
  private tileById: Map<number, Tile> = new Map<number, Tile>();
  private onTileClick: (tile: Tile) => void;
  private viewWidth: number = CANVAS_WIDTH;
  private viewHeight: number = CANVAS_HEIGHT;
  private tileSize: number = TILE_SIZE;
  private tileStepX: number = Tile.getTemplateMetrics(TILE_SIZE).faceWidth + TILE_GAP;
  private tileStepY: number = Tile.getTemplateMetrics(TILE_SIZE).faceHeight + TILE_GAP + VERTICAL_GAP_EXTRA;
  private layerBounds: LayerBounds[] = [];
  private maxLayerWidth: number = 1;
  private maxLayerHeight: number = 1;
  private layoutRotationAngle: number = 0;
  private layoutQuarterTurn: 0 | 1 | 2 | 3 = 0;
  private isRotatingLayout: boolean = false;
  private layoutRotationTween?: Phaser.Tweens.Tween;
  private playfieldBounds?: BoardPlayfieldBounds;
  private forcedAccessibleTileIds: Set<number> = new Set<number>();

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
    const parsedLayout = parseLayoutLayers(levelDefinition.id, levelDefinition.layoutLayers);
    this.layerBounds = parsedLayout.layerBounds.slice();
    this.maxLayerWidth = Math.max(1, parsedLayout.maxLayerWidth);
    this.maxLayerHeight = Math.max(1, parsedLayout.maxLayerHeight);
    this.layoutRotationTween?.remove();
    this.layoutRotationTween = undefined;
    this.layoutRotationAngle = 0;
    this.layoutQuarterTurn = 0;
    this.isRotatingLayout = false;
    this.forcedAccessibleTileIds.clear();

    this.tiles = parsedLayout.tilesByLayer.map((layerTiles, layerIndex) =>
      layerTiles.map((layoutTile) => {
        const tile = this.createBaseTileModel(
          layoutTile.id,
          layerIndex,
          layoutTile.gridX,
          layoutTile.gridY,
          parsedLayout.tilesByLayer.length,
        );
        tile.on('pointerdown', () => this.onTileClick(tile));
        return tile;
      }),
    );
    this.tileById.clear();
    for (const layer of this.tiles) {
      for (const tile of layer) {
        this.tileById.set(tile.id, tile);
      }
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
    if (this.forcedAccessibleTileIds.has(tile.id)) return true;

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
    for (const tileId of Array.from(this.forcedAccessibleTileIds)) {
      const tile = this.getTileById(tileId);
      if (!tile || tile.isRemoved) {
        this.forcedAccessibleTileIds.delete(tileId);
      }
    }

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

        if (tile.accessible) continue;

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
    return this.tileById.get(tileId);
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

    for (const layer of this.tiles) {
      for (const tile of layer) {
        if (tile.isRemoved || !tile.accessible) continue;

        const first = firstByType.get(tile.type);
        if (first) {
          return [first, tile];
        }

        firstByType.set(tile.type, tile);
      }
    }

    return undefined;
  }

  rescueStalemate(): [Tile, Tile] | undefined {
    const existingPair = this.getAccessibleMatchingPair();
    if (existingPair) {
      return existingPair;
    }

    const activeTiles = this.getActiveTiles().filter(tile => !tile.isRemoving);
    if (activeTiles.length < 2) {
      return undefined;
    }

    const accessibleTiles = activeTiles.filter(tile => tile.accessible);
    if (accessibleTiles.length === 0) {
      return undefined;
    }

    let firstTile: Tile;
    let secondTile: Tile | undefined;
    if (accessibleTiles.length === 1) {
      firstTile = accessibleTiles[0];
      secondTile = this.pickStalematePartner(firstTile, activeTiles);
      if (!secondTile) {
        return undefined;
      }
      this.forcedAccessibleTileIds.add(secondTile.id);
    } else {
      const seed = activeTiles.length + this.layoutQuarterTurn * 17;
      const firstIndex = normalizePositiveModulo(seed, accessibleTiles.length);
      firstTile = accessibleTiles[firstIndex];
      accessibleTiles.splice(firstIndex, 1);
      const secondIndex = normalizePositiveModulo(seed * 3 + firstTile.id, accessibleTiles.length);
      secondTile = accessibleTiles[secondIndex];
    }

    const rescueType = firstTile.type;
    secondTile.setType(rescueType);
    this.forcedAccessibleTileIds.add(firstTile.id);
    this.forcedAccessibleTileIds.add(secondTile.id);
    this.refreshAccessibility();

    if (!this.isTileAccessible(firstTile) || !this.isTileAccessible(secondTile)) {
      return undefined;
    }

    return [firstTile, secondTile];
  }

  rotateLayoutByQuarterTurns(
    quarterTurns: number,
    duration: number,
    onComplete?: () => void,
  ): boolean {
    if (this.isRotatingLayout) return false;
    const normalizedTurns = normalizeQuarterTurns(quarterTurns);
    if (normalizedTurns === 0) return false;

    this.isRotatingLayout = true;
    const startAngle = this.layoutRotationAngle;
    const endAngle = startAngle + normalizedTurns * (Math.PI / 2);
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
        this.layoutQuarterTurn = normalizeQuarterTurnIndex(this.layoutQuarterTurn + normalizedTurns);
        this.layoutRotationAngle = this.layoutQuarterTurn * (Math.PI / 2);
        this.layoutTiles();
        this.refreshAccessibility();
        this.isRotatingLayout = false;
        onComplete?.();
      },
    });

    return true;
  }

  private applyLevelDefinition(levelDefinition: LevelDefinition): void {
    const expectedTileCount = this.tiles.reduce((sum, layer) => sum + layer.length, 0);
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
    const areaX = this.playfieldBounds?.x ?? 0;
    const areaY = this.playfieldBounds?.y ?? 0;
    const areaWidth = this.playfieldBounds?.width ?? this.viewWidth;
    const areaHeight = this.playfieldBounds?.height ?? this.viewHeight;
    const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    const edgePadding = Math.max(BOARD_EDGE_PADDING_MIN, Math.round(Math.min(areaWidth, areaHeight) * 0.006));
    const horizontalPadding = Math.max(2, areaWidth * 0.015) + edgePadding;
    const verticalPadding = Math.max(4, areaHeight * 0.025) + edgePadding;
    const availableWidth = Math.max(120, areaWidth - horizontalPadding * 2);
    const availableHeight = Math.max(120, areaHeight - verticalPadding * 2);
    const minTileSize = 22;
    const maxTileSizeFromWidth = Math.floor(availableWidth / Math.max(1, this.maxLayerWidth));
    const maxTileSizeFromHeight = Math.floor(availableHeight / Math.max(1, this.maxLayerHeight));
    const sizeBoost = isCoarsePointer ? TILE_SIZE_BOOST_COARSE : TILE_SIZE_BOOST_FINE;
    let normalizedSize = Math.max(
      minTileSize,
      Math.min(maxTileSizeFromWidth, maxTileSizeFromHeight) + sizeBoost,
    );
    const widthGapCount = Math.max(0, this.maxLayerWidth - 1);
    const heightGapCount = Math.max(0, this.maxLayerHeight - 1);
    const totalLayers = this.layerBounds.length;
    let gapX = Math.max(1, Math.round(TILE_GAP * 0.35));
    let gapY = Math.max(1, Math.round((TILE_GAP + VERTICAL_GAP_EXTRA) * 0.3));
    let perLayerOffsetX = 0;
    let perLayerOffsetY = 0;
    const borderWidth = 1;
    let template = Tile.getTemplateMetrics(normalizedSize, borderWidth);
    const refreshStackOffsets = (): void => {
      perLayerOffsetX = Math.round((template.faceWidth + gapX) * LAYER_STAGGER_X);
      perLayerOffsetY = Math.round((template.faceHeight + gapY) * LAYER_STAGGER_Y);
    };
    refreshStackOffsets();
    const fitsLayout = (): boolean => {
      const footprint = this.computeLayoutFootprint(
        template.faceWidth,
        template.faceHeight,
        template.faceWidth + gapX,
        template.faceHeight + gapY,
        perLayerOffsetX,
        perLayerOffsetY,
        this.layoutRotationAngle,
      );
      return footprint.width <= availableWidth && footprint.height <= availableHeight;
    };

    while (normalizedSize > minTileSize && !fitsLayout()) {
      normalizedSize--;
      template = Tile.getTemplateMetrics(normalizedSize, borderWidth);
      refreshStackOffsets();
    }

    if (!fitsLayout()) {
      while (!fitsLayout() && (gapX > 0 || gapY > 0)) {
        if ((gapX >= gapY && gapX > 0) || gapY === 0) {
          gapX--;
        } else {
          gapY--;
        }
        refreshStackOffsets();
      }
    }

    while (normalizedSize > minTileSize && !fitsLayout()) {
      normalizedSize--;
      template = Tile.getTemplateMetrics(normalizedSize, borderWidth);
      refreshStackOffsets();
    }

    if (!fitsLayout()) {
      // Last-resort fallback for very constrained viewports.
      if (widthGapCount > 0) {
        gapX = 0;
      }
      if (heightGapCount > 0) {
        gapY = 0;
      }
      refreshStackOffsets();
    }

    this.tileSize = normalizedSize;
    this.tileStepX = template.faceWidth + gapX;
    this.tileStepY = template.faceHeight + gapY;

    const neutralFootprint = this.computeLayoutFootprint(
      template.faceWidth,
      template.faceHeight,
      this.tileStepX,
      this.tileStepY,
      perLayerOffsetX,
      perLayerOffsetY,
      0,
    );
    const localCenterOffsetX = neutralFootprint.centerX;
    const localCenterOffsetY = neutralFootprint.centerY;
    const boardCenterX = areaX + areaWidth / 2;
    const boardCenterY = areaY + areaHeight / 2;

    for (let L = 0; L < this.layerBounds.length; L++) {
      const bounds = this.layerBounds[L];
      const layerTiles = this.tiles[L] ?? [];
      const depthFromBottom = totalLayers - 1 - L;
      const layerOffsetX = depthFromBottom * perLayerOffsetX;
      const layerOffsetY = depthFromBottom * perLayerOffsetY;

      for (const tile of layerTiles) {
        const localX = (tile.gridX - bounds.centerX) * this.tileStepX + layerOffsetX - localCenterOffsetX;
        const localY = (tile.gridY - bounds.centerY) * this.tileStepY + layerOffsetY - localCenterOffsetY;
        const baseX = boardCenterX + localX;
        const baseY = boardCenterY + localY;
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

    const clampDelta = this.computePlayfieldClampDelta(
      areaX + edgePadding,
      areaY + edgePadding,
      Math.max(1, areaWidth - edgePadding * 2),
      Math.max(1, areaHeight - edgePadding * 2),
    );
    if (clampDelta.x !== 0 || clampDelta.y !== 0) {
      for (const layer of this.tiles) {
        for (const tile of layer) {
          tile.setLayout(tile.worldX + clampDelta.x, tile.worldY + clampDelta.y, this.tileSize, borderWidth);
        }
      }
    }
  }

  private computeLayoutFootprint(
    faceWidth: number,
    faceHeight: number,
    stepX: number,
    stepY: number,
    perLayerOffsetX: number,
    perLayerOffsetY: number,
    angle: number,
  ): LayoutFootprint {
    const halfWidth = faceWidth / 2;
    const halfHeight = faceHeight / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const totalLayers = this.layerBounds.length;

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (let layerIndex = 0; layerIndex < this.layerBounds.length; layerIndex++) {
      const bounds = this.layerBounds[layerIndex];
      const depthFromBottom = totalLayers - 1 - layerIndex;
      const layerOffsetX = depthFromBottom * perLayerOffsetX;
      const layerOffsetY = depthFromBottom * perLayerOffsetY;
      const layerTiles = this.tiles[layerIndex] ?? [];

      for (const tile of layerTiles) {
        const localX = (tile.gridX - bounds.centerX) * stepX + layerOffsetX;
        const localY = (tile.gridY - bounds.centerY) * stepY + layerOffsetY;
        const rotatedX = localX * cos - localY * sin;
        const rotatedY = localX * sin + localY * cos;
        minX = Math.min(minX, rotatedX - halfWidth);
        maxX = Math.max(maxX, rotatedX + halfWidth);
        minY = Math.min(minY, rotatedY - halfHeight);
        maxY = Math.max(maxY, rotatedY + halfHeight);
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
      return {
        minX: 0,
        maxX: 0,
        minY: 0,
        maxY: 0,
        width: 0,
        height: 0,
        centerX: 0,
        centerY: 0,
      };
    }

    return {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
    };
  }

  private computePlayfieldClampDelta(
    areaX: number,
    areaY: number,
    areaWidth: number,
    areaHeight: number,
  ): { x: number; y: number } {
    const worldBounds = this.getCurrentTileBounds();
    if (!worldBounds) {
      return { x: 0, y: 0 };
    }

    const minAllowedX = areaX;
    const maxAllowedX = areaX + areaWidth;
    const minAllowedY = areaY;
    const maxAllowedY = areaY + areaHeight;

    const contentWidth = worldBounds.maxX - worldBounds.minX;
    const contentHeight = worldBounds.maxY - worldBounds.minY;
    const allowedWidth = maxAllowedX - minAllowedX;
    const allowedHeight = maxAllowedY - minAllowedY;

    let shiftX = 0;
    if (contentWidth <= allowedWidth) {
      if (worldBounds.minX < minAllowedX) {
        shiftX = minAllowedX - worldBounds.minX;
      } else if (worldBounds.maxX > maxAllowedX) {
        shiftX = maxAllowedX - worldBounds.maxX;
      }
    } else {
      const contentCenterX = (worldBounds.minX + worldBounds.maxX) / 2;
      const allowedCenterX = (minAllowedX + maxAllowedX) / 2;
      shiftX = allowedCenterX - contentCenterX;
    }

    let shiftY = 0;
    if (contentHeight <= allowedHeight) {
      if (worldBounds.minY < minAllowedY) {
        shiftY = minAllowedY - worldBounds.minY;
      } else if (worldBounds.maxY > maxAllowedY) {
        shiftY = maxAllowedY - worldBounds.maxY;
      }
    } else {
      const contentCenterY = (worldBounds.minY + worldBounds.maxY) / 2;
      const allowedCenterY = (minAllowedY + maxAllowedY) / 2;
      shiftY = allowedCenterY - contentCenterY;
    }

    return {
      x: Math.round(shiftX),
      y: Math.round(shiftY),
    };
  }

  private getCurrentTileBounds(): AxisBounds | undefined {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const layer of this.tiles) {
      for (const tile of layer) {
        if (tile.width <= 0 || tile.height <= 0) continue;
        const halfWidth = tile.width / 2;
        const halfHeight = tile.height / 2;
        minX = Math.min(minX, tile.worldX - halfWidth);
        maxX = Math.max(maxX, tile.worldX + halfWidth);
        minY = Math.min(minY, tile.worldY - halfHeight);
        maxY = Math.max(maxY, tile.worldY + halfHeight);
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
      return undefined;
    }

    return { minX, maxX, minY, maxY };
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
    // Tile extrusion drawing is disabled in Tile.drawTemplateSideFaces().
    // Keep scans off unless explicitly enabled for visual debugging.
    const debugExtrusionVisibility =
      typeof window !== 'undefined' &&
      ((window as unknown as { __MOSAIC_EXTRUSION_DEBUG__?: boolean }).__MOSAIC_EXTRUSION_DEBUG__ === true);
    if (!debugExtrusionVisibility) return;

    const { rightOffsetX, rightOffsetY, bottomOffsetX, bottomOffsetY } = this.getScreenDirectionOffsets();

    for (let layerIndex = 0; layerIndex < this.tiles.length; layerIndex++) {
      const layer = this.tiles[layerIndex];
      for (const tile of layer) {
        if (tile.isRemoved) continue;

        const hasBottomNeighbor = this.hasTileAt(
          layerIndex,
          tile.gridX + bottomOffsetX,
          tile.gridY + bottomOffsetY,
        );
        const hasRightNeighbor = this.hasTileAt(
          layerIndex,
          tile.gridX + rightOffsetX,
          tile.gridY + rightOffsetY,
        );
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

  private getScreenDirectionOffsets(): {
    rightOffsetX: number;
    rightOffsetY: number;
    bottomOffsetX: number;
    bottomOffsetY: number;
  } {
    switch (this.layoutQuarterTurn) {
      case 0:
        return { rightOffsetX: 1, rightOffsetY: 0, bottomOffsetX: 0, bottomOffsetY: 1 };
      case 1:
        return { rightOffsetX: 0, rightOffsetY: -1, bottomOffsetX: 1, bottomOffsetY: 0 };
      case 2:
        return { rightOffsetX: -1, rightOffsetY: 0, bottomOffsetX: 0, bottomOffsetY: -1 };
      case 3:
        return { rightOffsetX: 0, rightOffsetY: 1, bottomOffsetX: -1, bottomOffsetY: 0 };
      default:
        return { rightOffsetX: 1, rightOffsetY: 0, bottomOffsetX: 0, bottomOffsetY: 1 };
    }
  }

  private getActiveTiles(): Tile[] {
    return this.tiles.flat().filter(tile => !tile.isRemoved);
  }

  private pickStalematePartner(firstTile: Tile, activeTiles: Tile[]): Tile | undefined {
    const candidates = activeTiles
      .filter(tile => tile.id !== firstTile.id)
      .sort((a, b) => {
        if (a.layer !== b.layer) return a.layer - b.layer;
        return a.id - b.id;
      });
    return candidates[0];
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

function normalizeQuarterTurns(value: number): 0 | 1 | 2 | 3 {
  const normalized = ((Math.round(value) % 4) + 4) % 4;
  return normalized as 0 | 1 | 2 | 3;
}

function normalizeQuarterTurnIndex(value: number): 0 | 1 | 2 | 3 {
  return normalizeQuarterTurns(value);
}

function normalizePositiveModulo(value: number, mod: number): number {
  return ((value % mod) + mod) % mod;
}
