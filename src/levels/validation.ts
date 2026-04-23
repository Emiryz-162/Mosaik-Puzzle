import { TILE_TYPES } from '../config';
import type { LevelDefinition } from './types';

type TileMeta = {
  id: number;
  layer: number;
  gridX: number;
  gridY: number;
};

type PositionedTile = TileMeta & {
  x: number;
  y: number;
  width: number;
  height: number;
};

const VALID_TILE_TYPES = new Set<string>(TILE_TYPES);
const MIN_LAYER_COUNT = 3;
const MAX_LAYER_COUNT = 5;
const MIN_LAYER_SIZE = 2;

export function validateLevelDefinition(level: LevelDefinition): void {
  validateLayerSizes(level);
  const totalTileCount = computeTileCount(level.layerSizes);

  if (level.tileTypesById.length !== totalTileCount) {
    throw new Error(
      `Level ${level.id} has ${level.tileTypesById.length} tiles, expected ${totalTileCount}.`,
    );
  }

  for (let tileId = 0; tileId < level.tileTypesById.length; tileId++) {
    const tileType = level.tileTypesById[tileId];
    if (!VALID_TILE_TYPES.has(tileType)) {
      throw new Error(`Level ${level.id} has invalid tile type "${tileType}" at tile id ${tileId}.`);
    }
  }

  const typeCounts = new Map<string, number>();
  for (const type of level.tileTypesById) {
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
  }
  for (const [type, count] of typeCounts.entries()) {
    if (count % 2 !== 0) {
      throw new Error(`Level ${level.id} has odd count (${count}) for type ${type}.`);
    }
  }

  if (level.solutionPath.length * 2 !== totalTileCount) {
    throw new Error(
      `Level ${level.id} solutionPath has ${level.solutionPath.length} pairs, expected ${totalTileCount / 2}.`,
    );
  }

  const positionedTiles = buildPositionedTiles(level.layerSizes);
  const blockers = buildBlockerMap(positionedTiles);
  const remaining = new Set<number>(Array.from({ length: totalTileCount }, (_, i) => i));

  for (const [a, b] of level.solutionPath) {
    if (a === b) {
      throw new Error(`Level ${level.id} has invalid pair [${a}, ${b}] with identical ids.`);
    }
    if (!remaining.has(a) || !remaining.has(b)) {
      throw new Error(`Level ${level.id} solutionPath reuses tile id in pair [${a}, ${b}].`);
    }
    if (level.tileTypesById[a] !== level.tileTypesById[b]) {
      throw new Error(`Level ${level.id} pair [${a}, ${b}] does not match by type.`);
    }
    if (
      !isAccessibleFromRemaining(a, remaining, blockers) ||
      !isAccessibleFromRemaining(b, remaining, blockers)
    ) {
      throw new Error(`Level ${level.id} pair [${a}, ${b}] is not accessible at its step.`);
    }

    remaining.delete(a);
    remaining.delete(b);
  }

  if (remaining.size !== 0) {
    throw new Error(`Level ${level.id} solutionPath did not clear all tiles.`);
  }
}

function validateLayerSizes(level: LevelDefinition): void {
  if (level.layerSizes.length < MIN_LAYER_COUNT || level.layerSizes.length > MAX_LAYER_COUNT) {
    throw new Error(
      `Level ${level.id} has ${level.layerSizes.length} layers, expected between ${MIN_LAYER_COUNT} and ${MAX_LAYER_COUNT}.`,
    );
  }

  let previousSize = 0;
  for (let i = 0; i < level.layerSizes.length; i++) {
    const size = level.layerSizes[i];
    if (!Number.isInteger(size) || size < MIN_LAYER_SIZE) {
      throw new Error(`Level ${level.id} has invalid layer size ${size} at index ${i}.`);
    }
    if (size <= previousSize) {
      throw new Error(
        `Level ${level.id} layer sizes must be strictly increasing (got ${previousSize}, ${size}).`,
      );
    }
    previousSize = size;
  }

  const totalTileCount = computeTileCount(level.layerSizes);
  if (totalTileCount % 2 !== 0) {
    throw new Error(`Level ${level.id} has odd tile count (${totalTileCount}), expected an even number.`);
  }
}

function computeTileCount(layerSizes: number[]): number {
  return layerSizes.reduce((sum, size) => sum + size * size, 0);
}

function buildPositionedTiles(layerSizes: number[]): PositionedTile[] {
  const positioned: PositionedTile[] = [];
  const step = 1;
  const boardCenterX = 0;
  const boardCenterY = 0;
  const width = 1;
  const height = 1;
  let tileId = 0;

  for (let layer = 0; layer < layerSizes.length; layer++) {
    const size = layerSizes[layer];
    const layerPixelWidth = size * step;
    const layerPixelHeight = size * step;
    const startX = boardCenterX - layerPixelWidth / 2 + step / 2;
    const startY = boardCenterY - layerPixelHeight / 2 + step / 2;

    for (let gridY = 0; gridY < size; gridY++) {
      for (let gridX = 0; gridX < size; gridX++) {
        positioned.push({
          id: tileId++,
          layer,
          gridX,
          gridY,
          x: startX + gridX * step,
          y: startY + gridY * step,
          width,
          height,
        });
      }
    }
  }

  return positioned;
}

function buildBlockerMap(positionedTiles: PositionedTile[]): Map<number, Set<number>> {
  const blockers = new Map<number, Set<number>>();
  for (const tile of positionedTiles) {
    blockers.set(tile.id, new Set<number>());
  }

  for (const lower of positionedTiles) {
    const lowerBlockers = blockers.get(lower.id)!;
    for (const upper of positionedTiles) {
      if (upper.id === lower.id) continue;
      if (upper.layer >= lower.layer) continue;
      if (overlaps(upper, lower)) {
        lowerBlockers.add(upper.id);
      }
    }
  }

  return blockers;
}

function isAccessibleFromRemaining(
  tileId: number,
  remaining: Set<number>,
  blockers: Map<number, Set<number>>,
): boolean {
  const tileBlockers = blockers.get(tileId) ?? new Set<number>();
  for (const blockerId of tileBlockers) {
    if (remaining.has(blockerId)) return false;
  }
  return true;
}

function overlaps(a: PositionedTile, b: PositionedTile): boolean {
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
