import { TILE_TYPES } from '../config';
import type { LevelDefinition, LevelDifficulty } from './types';
import { validateLevelDefinition } from './validation';

const LEVELS_PER_DIFFICULTY = 10;
const TOTAL_LEVEL_COUNT = LEVELS_PER_DIFFICULTY * 3;

type DifficultyTemplate = {
  difficulty: LevelDifficulty;
  idPrefix: string;
  names: string[];
  layerSizes: number[];
  tilePool: string[];
  pairStep: number;
  levelStep: number;
  phaseStep: number;
  seedStep: number;
};

type PositionedTile = {
  id: number;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

const DIFFICULTY_TEMPLATES: DifficultyTemplate[] = [
  {
    difficulty: 'easy',
    idPrefix: 'oasis_easy',
    names: [
      'Garden Steps',
      'Bamboo Court',
      'Koi Terrace',
      'Petal Path',
      'Morning Tiles',
      'Quiet Pond',
      'Sunset Veranda',
      'Drift Garden',
      'Maple Walk',
      'Lotus Echo',
    ],
    layerSizes: [3, 4, 5],
    tilePool: TILE_TYPES.slice(),
    pairStep: 3,
    levelStep: 2,
    phaseStep: 3,
    seedStep: 5,
  },
  {
    difficulty: 'medium',
    idPrefix: 'oasis_medium',
    names: [
      'Lantern Grid',
      'Autumn Arcade',
      'Ripple Cross',
      'Hidden Brook',
      'Cinder Weave',
      'Moon Corridor',
      'Jade Mosaic',
      'Cedar Turn',
      'Horizon Knot',
      'River Lattice',
    ],
    layerSizes: [2, 3, 4, 5],
    tilePool: TILE_TYPES.slice(),
    pairStep: 5,
    levelStep: 3,
    phaseStep: 4,
    seedStep: 7,
  },
  {
    difficulty: 'hard',
    idPrefix: 'oasis_hard',
    names: [
      'Temple Spiral',
      'Crimson Vault',
      'Obsidian Path',
      'Echo Chamber',
      'Shifting Shrine',
      'Night Atrium',
      'Frost Signal',
      'Ember Relay',
      'Silent Axis',
      'Final Prism',
    ],
    layerSizes: [2, 3, 4, 5, 6],
    tilePool: TILE_TYPES.slice(),
    pairStep: 7,
    levelStep: 5,
    phaseStep: 5,
    seedStep: 11,
  },
];

const LEVELS: LevelDefinition[] = buildLevelCatalog();

for (const level of LEVELS) {
  validateLevelDefinition(level);
}

export const DEFAULT_LEVEL_ID = LEVELS[0].id;

export function listLevels(): LevelDefinition[] {
  return LEVELS.slice();
}

export function getLevelById(levelId: string): LevelDefinition | undefined {
  return LEVELS.find(level => level.id === levelId);
}

export function getDefaultLevel(): LevelDefinition {
  return LEVELS[0];
}

function buildLevelCatalog(): LevelDefinition[] {
  const levels: LevelDefinition[] = [];

  for (const template of DIFFICULTY_TEMPLATES) {
    if (template.names.length !== LEVELS_PER_DIFFICULTY) {
      throw new Error(
        `Difficulty template "${template.difficulty}" has ${template.names.length} names, expected ${LEVELS_PER_DIFFICULTY}.`,
      );
    }

    for (let index = 0; index < LEVELS_PER_DIFFICULTY; index++) {
      const levelNumber = String(index + 1).padStart(3, '0');
      const solutionPath = createAccessibleSolutionPath(template.layerSizes, index, template.seedStep);
      const tileTypesById = createTileTypesByVariant(template, solutionPath, index);

      levels.push({
        id: `${template.idPrefix}_${levelNumber}`,
        name: template.names[index],
        difficulty: template.difficulty,
        layerSizes: template.layerSizes.slice(),
        tileTypesById,
        solutionPath,
      });
    }
  }

  if (levels.length !== TOTAL_LEVEL_COUNT) {
    throw new Error(`Level catalog built ${levels.length} levels, expected ${TOTAL_LEVEL_COUNT}.`);
  }

  return levels;
}

function createTileTypesByVariant(
  template: DifficultyTemplate,
  solutionPath: Array<[number, number]>,
  variantIndex: number,
): string[] {
  const pool = template.tilePool;
  if (pool.length === 0) {
    throw new Error(`Difficulty template "${template.difficulty}" has empty tile pool.`);
  }

  const tileTypesById = new Array<string>(solutionPath.length * 2).fill(pool[0]);
  const poolSize = pool.length;

  for (let pairIndex = 0; pairIndex < solutionPath.length; pairIndex++) {
    const [firstTileId, secondTileId] = solutionPath[pairIndex];
    const phaseBias = Math.floor(pairIndex / template.phaseStep);
    const idBias = (firstTileId + secondTileId + variantIndex) % poolSize;
    const rawPoolIndex =
      pairIndex * template.pairStep +
      variantIndex * template.levelStep +
      phaseBias +
      idBias;

    const normalizedPoolIndex = normalizeModulo(rawPoolIndex, poolSize);
    const mirroredPoolIndex =
      variantIndex % 2 === 0
        ? normalizedPoolIndex
        : normalizeModulo(poolSize - 1 - normalizedPoolIndex, poolSize);
    const tileType = pool[mirroredPoolIndex];

    tileTypesById[firstTileId] = tileType;
    tileTypesById[secondTileId] = tileType;
  }

  return tileTypesById;
}

function createAccessibleSolutionPath(
  layerSizes: number[],
  variantIndex: number,
  seedStep: number,
): Array<[number, number]> {
  const positionedTiles = buildPositionedTiles(layerSizes);
  const blockers = buildBlockerMap(positionedTiles);
  const totalTileCount = positionedTiles.length;
  const maxAttempts = 12;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remaining = new Set<number>(Array.from({ length: totalTileCount }, (_, i) => i));
    const solutionPath: Array<[number, number]> = [];

    while (remaining.size > 0) {
      const accessible = getAccessibleTileIds(remaining, blockers);
      if (accessible.length < 2) break;

      const firstIndex = normalizeModulo(
        variantIndex * seedStep + solutionPath.length * 3 + attempt * 5,
        accessible.length,
      );
      const firstTileId = accessible[firstIndex];
      accessible.splice(firstIndex, 1);

      const secondIndex = normalizeModulo(
        variantIndex * (seedStep + 2) + solutionPath.length * 5 + firstTileId + attempt * 7,
        accessible.length,
      );
      const secondTileId = accessible[secondIndex];

      solutionPath.push([firstTileId, secondTileId]);
      remaining.delete(firstTileId);
      remaining.delete(secondTileId);
    }

    if (solutionPath.length * 2 === totalTileCount) {
      return solutionPath;
    }
  }

  throw new Error(
    `Could not generate a valid solution path for layer sizes [${layerSizes.join(', ')}] (variant ${variantIndex}).`,
  );
}

function getAccessibleTileIds(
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
    if (isAccessible) accessible.push(tileId);
  }

  return accessible;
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

function normalizeModulo(value: number, mod: number): number {
  return ((value % mod) + mod) % mod;
}
