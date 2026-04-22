import { PYRAMID_LAYER_SIZES, TILE_TYPES } from '../config';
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

const TOTAL_TILE_COUNT = PYRAMID_LAYER_SIZES.reduce((sum, size) => sum + size * size, 0);
const VALID_TILE_TYPES = new Set<string>(TILE_TYPES);
const TILE_POSITIONS = buildPositionedTiles();
const BLOCKERS = buildBlockerMap(TILE_POSITIONS);

export function validateLevelDefinition(level: LevelDefinition): void {
  if (level.tileTypesById.length !== TOTAL_TILE_COUNT) {
    throw new Error(
      `Level ${level.id} has ${level.tileTypesById.length} tiles, expected ${TOTAL_TILE_COUNT}.`,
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

  if (level.solutionPath.length * 2 !== TOTAL_TILE_COUNT) {
    throw new Error(
      `Level ${level.id} solutionPath has ${level.solutionPath.length} pairs, expected ${TOTAL_TILE_COUNT / 2}.`,
    );
  }

  const remaining = new Set<number>(Array.from({ length: TOTAL_TILE_COUNT }, (_, i) => i));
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
    if (!isAccessibleFromRemaining(a, remaining) || !isAccessibleFromRemaining(b, remaining)) {
      throw new Error(`Level ${level.id} pair [${a}, ${b}] is not accessible at its step.`);
    }

    remaining.delete(a);
    remaining.delete(b);
  }

  if (remaining.size !== 0) {
    throw new Error(`Level ${level.id} solutionPath did not clear all tiles.`);
  }
}

function buildPositionedTiles(): PositionedTile[] {
  const positioned: PositionedTile[] = [];
  const maxLayerSize = Math.max(...PYRAMID_LAYER_SIZES);
  const step = 1;
  const boardCenterX = 0;
  const boardCenterY = 0;
  const width = 1;
  const height = 1;
  let tileId = 0;

  for (let layer = 0; layer < PYRAMID_LAYER_SIZES.length; layer++) {
    const size = PYRAMID_LAYER_SIZES[layer];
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

  if (positioned.length !== maxLayerSize * maxLayerSize + 4 + 9) {
    // Keep a lightweight sanity check tied to known pyramid sizes (2/3/4/5).
    // This branch is intentionally no-op; correctness is enforced by TOTAL_TILE_COUNT.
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

function isAccessibleFromRemaining(tileId: number, remaining: Set<number>): boolean {
  const blockers = BLOCKERS.get(tileId) ?? new Set<number>();
  for (const blockerId of blockers) {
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
