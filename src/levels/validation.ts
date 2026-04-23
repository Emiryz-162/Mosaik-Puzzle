import { TILE_TYPES } from '../config';
import {
  buildBlockerMapFromLayout,
  isAccessibleFromRemaining,
  parseLayoutLayers,
} from './layout';
import type { LevelDefinition, LevelDifficulty } from './types';

const VALID_TILE_TYPES = new Set<string>(TILE_TYPES);
const REQUIRED_LAYER_COUNT: Record<LevelDifficulty, number> = {
  easy: 3,
  medium: 4,
  hard: 5,
};
const REQUIRED_GRID_SIZE = 6;
const MIN_UNIQUE_TILE_TYPES = 8;
const MAX_UNIQUE_TILE_TYPES = 18;

export function validateLevelDefinition(level: LevelDefinition): void {
  validateLayoutAndDifficulty(level);

  const parsedLayout = parseLayoutLayers(level.id, level.layoutLayers);
  const totalTileCount = parsedLayout.tiles.length;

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

  if (typeCounts.size < MIN_UNIQUE_TILE_TYPES || typeCounts.size > MAX_UNIQUE_TILE_TYPES) {
    throw new Error(
      `Level ${level.id} has ${typeCounts.size} unique tile types, expected ${MIN_UNIQUE_TILE_TYPES}-${MAX_UNIQUE_TILE_TYPES}.`,
    );
  }

  if (level.solutionPath.length * 2 !== totalTileCount) {
    throw new Error(
      `Level ${level.id} solutionPath has ${level.solutionPath.length} pairs, expected ${totalTileCount / 2}.`,
    );
  }

  const blockers = buildBlockerMapFromLayout(parsedLayout);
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

function validateLayoutAndDifficulty(level: LevelDefinition): void {
  const expectedLayerCount = REQUIRED_LAYER_COUNT[level.difficulty];
  if (level.layoutLayers.length !== expectedLayerCount) {
    throw new Error(
      `Level ${level.id} (${level.difficulty}) has ${level.layoutLayers.length} layers, expected ${expectedLayerCount}.`,
    );
  }

  if (level.rotationStepDegrees !== 90 && level.rotationStepDegrees !== 180) {
    throw new Error(
      `Level ${level.id} has invalid rotation step ${level.rotationStepDegrees}; expected 90 or 180.`,
    );
  }

  for (let layerIndex = 0; layerIndex < level.layoutLayers.length; layerIndex++) {
    const rows = level.layoutLayers[layerIndex];
    if (rows.length !== REQUIRED_GRID_SIZE) {
      throw new Error(
        `Level ${level.id} layer ${layerIndex} has ${rows.length} rows, expected ${REQUIRED_GRID_SIZE}.`,
      );
    }
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const row = rows[rowIndex];
      if (row.length !== REQUIRED_GRID_SIZE) {
        throw new Error(
          `Level ${level.id} layer ${layerIndex} row ${rowIndex} has width ${row.length}, expected ${REQUIRED_GRID_SIZE}.`,
        );
      }
    }
  }

  const tileCount = parseLayoutLayers(level.id, level.layoutLayers).tiles.length;
  if (tileCount % 2 !== 0) {
    throw new Error(`Level ${level.id} has odd tile count (${tileCount}), expected an even number.`);
  }
}
