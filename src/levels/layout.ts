import type { LevelLayoutLayer } from './types';

export type LayoutTile = {
  id: number;
  layer: number;
  gridX: number;
  gridY: number;
};

export type LayerBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  tileCount: number;
};

type PositionedLayoutTile = LayoutTile & {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ParsedLayout = {
  tiles: LayoutTile[];
  tilesByLayer: LayoutTile[][];
  layerBounds: LayerBounds[];
  maxLayerWidth: number;
  maxLayerHeight: number;
};

// Mahjong-style stacking: each upper layer is slightly shifted diagonally.
// Unit is tile-grid step (1 = one full tile step).
export const LAYER_STAGGER_X = 0.22;
export const LAYER_STAGGER_Y = -0.22;

export function parseLayoutLayers(levelId: string, layoutLayers: LevelLayoutLayer[]): ParsedLayout {
  if (layoutLayers.length === 0) {
    throw new Error(`Level ${levelId} has no layout layers.`);
  }

  const tiles: LayoutTile[] = [];
  const tilesByLayer: LayoutTile[][] = [];
  const layerBounds: LayerBounds[] = [];
  let nextId = 0;
  let maxLayerWidth = 0;
  let maxLayerHeight = 0;

  for (let layer = 0; layer < layoutLayers.length; layer++) {
    const rows = layoutLayers[layer];
    if (rows.length === 0) {
      throw new Error(`Level ${levelId} layer ${layer} has no rows.`);
    }

    const rowWidth = rows[0]?.length ?? 0;
    if (rowWidth <= 0) {
      throw new Error(`Level ${levelId} layer ${layer} has empty row width.`);
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    const layerTiles: LayoutTile[] = [];

    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      if (row.length !== rowWidth) {
        throw new Error(
          `Level ${levelId} layer ${layer} has inconsistent row width at row ${y} (expected ${rowWidth}, got ${row.length}).`,
        );
      }

      for (let x = 0; x < row.length; x++) {
        const cell = row[x];
        if (cell === '#') {
          const tile: LayoutTile = {
            id: nextId++,
            layer,
            gridX: x,
            gridY: y,
          };
          layerTiles.push(tile);
          tiles.push(tile);
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        } else if (cell !== '.') {
          throw new Error(
            `Level ${levelId} layer ${layer} has invalid layout char "${cell}" at (${x}, ${y}); use "#" or ".".`,
          );
        }
      }
    }

    if (layerTiles.length === 0) {
      throw new Error(`Level ${levelId} layer ${layer} has zero active tiles.`);
    }

    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    maxLayerWidth = Math.max(maxLayerWidth, width);
    maxLayerHeight = Math.max(maxLayerHeight, height);
    layerBounds.push({
      minX,
      maxX,
      minY,
      maxY,
      width,
      height,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      tileCount: layerTiles.length,
    });
    tilesByLayer.push(layerTiles);
  }

  return {
    tiles,
    tilesByLayer,
    layerBounds,
    maxLayerWidth,
    maxLayerHeight,
  };
}

export function computeTileCountFromLayout(layoutLayers: LevelLayoutLayer[]): number {
  let total = 0;
  for (const rows of layoutLayers) {
    for (const row of rows) {
      for (const cell of row) {
        if (cell === '#') total += 1;
      }
    }
  }
  return total;
}

export function buildBlockerMapFromLayout(parsed: ParsedLayout): Map<number, Set<number>> {
  const positionedTiles = toPositionedTiles(parsed);
  const blockers = new Map<number, Set<number>>();
  for (const tile of positionedTiles) {
    blockers.set(tile.id, new Set<number>());
  }

  for (const lower of positionedTiles) {
    const lowerBlockers = blockers.get(lower.id)!;
    for (const upper of positionedTiles) {
      if (upper.id === lower.id) continue;
      if (upper.layer >= lower.layer) continue;
      if (tilesOverlap(upper, lower)) {
        lowerBlockers.add(upper.id);
      }
    }
  }

  return blockers;
}

export function getAccessibleTileIds(
  remaining: Set<number>,
  blockers: Map<number, Set<number>>,
): number[] {
  const accessible: number[] = [];
  const sortedRemaining = Array.from(remaining).sort((a, b) => a - b);

  for (const tileId of sortedRemaining) {
    const tileBlockers = blockers.get(tileId) ?? new Set<number>();
    let isAccessible = true;
    for (const blockerId of tileBlockers) {
      if (remaining.has(blockerId)) {
        isAccessible = false;
        break;
      }
    }
    if (isAccessible) {
      accessible.push(tileId);
    }
  }

  return accessible;
}

export function isAccessibleFromRemaining(
  tileId: number,
  remaining: Set<number>,
  blockers: Map<number, Set<number>>,
): boolean {
  const tileBlockers = blockers.get(tileId) ?? new Set<number>();
  for (const blockerId of tileBlockers) {
    if (remaining.has(blockerId)) {
      return false;
    }
  }
  return true;
}

function toPositionedTiles(parsed: ParsedLayout): PositionedLayoutTile[] {
  const positioned: PositionedLayoutTile[] = [];
  const totalLayers = parsed.layerBounds.length;

  for (const tile of parsed.tiles) {
    const bounds = parsed.layerBounds[tile.layer];
    const depthFromBottom = totalLayers - 1 - tile.layer;
    const layerOffsetX = depthFromBottom * LAYER_STAGGER_X;
    const layerOffsetY = depthFromBottom * LAYER_STAGGER_Y;
    positioned.push({
      ...tile,
      x: tile.gridX - bounds.centerX + layerOffsetX,
      y: tile.gridY - bounds.centerY + layerOffsetY,
      width: 1,
      height: 1,
    });
  }

  return positioned;
}

function tilesOverlap(a: PositionedLayoutTile, b: PositionedLayoutTile): boolean {
  const overlapPadding = 0.0001;
  const halfWidthA = a.width / 2;
  const halfHeightA = a.height / 2;
  const halfWidthB = b.width / 2;
  const halfHeightB = b.height / 2;

  const aLeft = a.x - halfWidthA - overlapPadding;
  const aRight = a.x + halfWidthA + overlapPadding;
  const aTop = a.y - halfHeightA - overlapPadding;
  const aBottom = a.y + halfHeightA + overlapPadding;

  const bLeft = b.x - halfWidthB - overlapPadding;
  const bRight = b.x + halfWidthB + overlapPadding;
  const bTop = b.y - halfHeightB - overlapPadding;
  const bBottom = b.y + halfHeightB + overlapPadding;

  return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
}
