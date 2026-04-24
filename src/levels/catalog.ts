import { TILE_TYPES } from '../config';
import {
  buildBlockerMapFromLayout,
  getAccessibleTileIds,
  parseLayoutLayers,
} from './layout';
import type { LevelDefinition, LevelDifficulty, RotationStepDegrees } from './types';
import { validateLevelDefinition } from './validation';

const LEVELS_PER_DIFFICULTY = 10;
const TOTAL_LEVEL_COUNT = LEVELS_PER_DIFFICULTY * 3;

type LevelBlueprint = {
  name: string;
  rotationStepDegrees: RotationStepDegrees;
  layoutLayers: string[][];
};

type PairTypeIndicesByLevelId = Record<string, readonly number[]>;

const shape = (...rows: string[]): string[] => rows;

const SHAPES = {
  mini8: shape(
    '......',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '......',
  ),
  seed10: shape(
    '......',
    '..##..',
    '.####.',
    '..##..',
    '..##..',
    '......',
  ),
  cross12: shape(
    '......',
    '..##..',
    '.####.',
    '.####.',
    '..##..',
    '......',
  ),
  bulb14: shape(
    '......',
    '..##..',
    '.####.',
    '.####.',
    '.####.',
    '......',
  ),
  core16: shape(
    '......',
    '.####.',
    '.####.',
    '.####.',
    '.####.',
    '......',
  ),
  band18: shape(
    '.####.',
    '.####.',
    '.####.',
    '.####.',
    '..##..',
    '......',
  ),
} as const;

const EASY_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Garden Steps',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.seed10, SHAPES.cross12],
  },
  {
    name: 'Bamboo Court',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.seed10, SHAPES.bulb14],
  },
  {
    name: 'Koi Terrace',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.seed10, SHAPES.core16],
  },
  {
    name: 'Petal Path',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.cross12, SHAPES.core16],
  },
  {
    name: 'Morning Tiles',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.bulb14, SHAPES.core16],
  },
  {
    name: 'Quiet Pond',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.bulb14, SHAPES.core16],
  },
  {
    name: 'Sunset Veranda',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.bulb14, SHAPES.core16],
  },
  {
    name: 'Drift Garden',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.core16, SHAPES.band18],
  },
  {
    name: 'Maple Walk',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.core16, SHAPES.band18],
  },
  {
    name: 'Lotus Echo',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.core16, SHAPES.band18],
  },
];

const MEDIUM_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Lantern Grid',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.seed10, SHAPES.bulb14, SHAPES.band18],
  },
  {
    name: 'Autumn Arcade',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.seed10, SHAPES.core16, SHAPES.band18],
  },
  {
    name: 'Ripple Cross',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.cross12, SHAPES.core16, SHAPES.band18],
  },
  {
    name: 'Hidden Brook',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.cross12, SHAPES.core16, SHAPES.band18],
  },
  {
    name: 'Cinder Weave',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.cross12, SHAPES.core16, SHAPES.band18],
  },
  {
    name: 'Moon Corridor',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.bulb14, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Jade Mosaic',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.bulb14, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Cedar Turn',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.bulb14, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Horizon Knot',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'River Lattice',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.core16, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
];

const HARD_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Temple Spiral',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.seed10, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Crimson Vault',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.cross12, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Obsidian Path',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.cross12, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Echo Chamber',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.cross12, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Shifting Shrine',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.bulb14, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Night Atrium',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.bulb14, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Frost Signal',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.core16, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Ember Relay',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.core16, SHAPES.core16, SHAPES.core16, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Silent Axis',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.core16, SHAPES.core16, SHAPES.band18, SHAPES.band18, SHAPES.band18],
  },
  {
    name: 'Final Prism',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.core16, SHAPES.band18, SHAPES.band18, SHAPES.band18, SHAPES.band18],
  },
];

const LEVEL_BLUEPRINTS_BY_DIFFICULTY: Array<{
  difficulty: LevelDifficulty;
  idPrefix: string;
  levels: LevelBlueprint[];
  seedBase: number;
}> = [
  {
    difficulty: 'easy',
    idPrefix: 'oasis_easy',
    levels: EASY_BLUEPRINTS,
    seedBase: 11,
  },
  {
    difficulty: 'medium',
    idPrefix: 'oasis_medium',
    levels: MEDIUM_BLUEPRINTS,
    seedBase: 37,
  },
  {
    difficulty: 'hard',
    idPrefix: 'oasis_hard',
    levels: HARD_BLUEPRINTS,
    seedBase: 71,
  },
];

// Easy-pack anti-lock tuning:
// Pair type index sequences were optimized against heavy random + worst-case simulations
// so the first 10 levels remain beginner-friendly and deadlocks are very rare.
const EASY_PAIR_TYPE_TUNING: PairTypeIndicesByLevelId = {
  oasis_easy_001: [1, 6, 2, 5, 4, 6, 5, 3, 5, 2, 2, 7, 0, 1, 4],
  oasis_easy_002: [0, 3, 5, 1, 2, 1, 7, 6, 4, 3, 2, 5, 4, 7, 6, 7],
  oasis_easy_003: [6, 1, 3, 4, 4, 5, 7, 1, 5, 0, 5, 0, 2, 6, 0, 6, 3],
  oasis_easy_004: [1, 0, 7, 7, 4, 2, 5, 5, 1, 4, 1, 3, 1, 1, 6, 0, 5, 1],
  oasis_easy_005: [0, 5, 4, 2, 6, 6, 7, 3, 0, 6, 5, 7, 2, 3, 1, 0, 5, 7, 7],
  oasis_easy_006: [3, 6, 2, 3, 7, 3, 0, 1, 4, 0, 5, 0, 0, 1, 5, 2, 5, 1, 4, 6],
  oasis_easy_007: [5, 4, 0, 3, 7, 5, 5, 1, 2, 6, 0, 3, 4, 2, 5, 6, 7, 6, 5, 1, 0],
  oasis_easy_008: [3, 3, 4, 2, 0, 3, 3, 4, 6, 0, 7, 5, 1, 5, 3, 4, 5, 6, 0, 0, 5, 4],
  oasis_easy_009: [3, 7, 5, 5, 0, 4, 7, 2, 6, 3, 1, 1, 7, 7, 6, 0, 1, 0, 5, 7, 7, 7, 2],
  oasis_easy_010: [6, 1, 4, 1, 3, 7, 3, 5, 2, 5, 1, 5, 7, 2, 0, 0, 0, 0, 2, 6, 7, 0, 0, 0],
} as const;

// Medium/Hard anti-lock tuning:
// These are optimized pair assignments for the remaining 20 levels.
// Hard levels may still create narrow branches, but deadlock frequency is significantly reduced.
const ADVANCED_PAIR_TYPE_TUNING: PairTypeIndicesByLevelId = {
  oasis_medium_001: [0, 0, 1, 2, 0, 4, 7, 3, 5, 7, 2, 6, 2, 3, 1, 2, 1, 4, 2, 0, 0, 6, 6, 5, 3],
  oasis_medium_002: [5, 3, 1, 5, 0, 6, 6, 5, 1, 0, 3, 6, 6, 6, 6, 3, 7, 7, 7, 4, 2, 6, 6, 1, 2, 3],
  oasis_medium_003: [2, 6, 2, 3, 6, 6, 1, 5, 1, 0, 7, 0, 3, 5, 7, 6, 1, 2, 3, 2, 6, 0, 0, 7, 6, 4, 5],
  oasis_medium_004: [3, 7, 1, 6, 4, 5, 6, 2, 7, 0, 0, 0, 5, 7, 3, 5, 4, 3, 7, 2, 2, 0, 5, 1, 2, 5, 2, 0],
  oasis_medium_005: [5, 7, 3, 6, 6, 1, 7, 4, 4, 3, 3, 0, 6, 2, 3, 7, 6, 2, 6, 1, 4, 3, 6, 6, 4, 7, 1, 7, 6],
  oasis_medium_006: [5, 6, 3, 6, 0, 1, 6, 0, 3, 6, 4, 4, 2, 6, 6, 3, 3, 3, 6, 3, 1, 4, 0, 3, 7, 6, 4, 0, 2, 2],
  oasis_medium_007: [2, 6, 2, 2, 2, 4, 1, 6, 1, 7, 6, 6, 6, 7, 5, 0, 6, 2, 0, 5, 0, 6, 6, 4, 6, 0, 4, 2, 3, 0, 1],
  oasis_medium_008: [4, 2, 1, 2, 5, 7, 3, 2, 3, 7, 3, 0, 5, 0, 2, 7, 7, 7, 6, 2, 1, 0, 1, 7, 5, 2, 6, 1, 1, 5, 0, 5],
  oasis_medium_009: [5, 5, 3, 5, 0, 1, 0, 2, 2, 3, 1, 1, 2, 0, 0, 7, 3, 6, 6, 2, 4, 1, 3, 2, 2, 0, 0, 0, 1, 6, 6, 3, 3],
  oasis_medium_010: [1, 5, 0, 5, 1, 3, 3, 1, 0, 4, 6, 6, 1, 7, 2, 7, 0, 1, 4, 5, 6, 4, 1, 5, 5, 6, 4, 1, 1, 6, 4, 1, 4, 6],
  oasis_hard_001: [4, 0, 7, 7, 2, 2, 7, 7, 6, 5, 1, 1, 6, 3, 1, 3, 7, 7, 0, 1, 1, 1, 2, 7, 6, 2, 6, 1, 2, 7, 4, 6, 7, 5, 5],
  oasis_hard_002: [2, 7, 4, 3, 4, 0, 6, 6, 0, 2, 3, 2, 4, 5, 2, 5, 4, 4, 3, 0, 4, 0, 3, 2, 0, 5, 7, 0, 5, 2, 2, 0, 1, 0, 5, 2],
  oasis_hard_003: [7, 1, 2, 2, 0, 2, 5, 2, 0, 6, 3, 2, 6, 2, 0, 1, 0, 4, 1, 1, 7, 1, 0, 0, 4, 2, 7, 6, 4, 1, 0, 6, 6, 6, 0, 6, 0],
  oasis_hard_004: [6, 7, 0, 4, 3, 6, 5, 6, 7, 0, 6, 5, 3, 2, 3, 6, 1, 4, 3, 3, 0, 6, 6, 0, 2, 0, 7, 2, 0, 0, 0, 2, 2, 2, 2, 6, 6, 5],
  oasis_hard_005: [0, 3, 7, 1, 7, 6, 5, 5, 4, 0, 5, 3, 6, 3, 5, 7, 5, 1, 5, 1, 0, 6, 7, 4, 0, 0, 1, 0, 4, 5, 0, 4, 6, 5, 5, 5, 6, 2, 7],
  oasis_hard_006: [7, 2, 0, 6, 6, 4, 3, 2, 3, 1, 1, 2, 3, 3, 2, 2, 5, 0, 5, 5, 7, 3, 1, 7, 5, 0, 6, 1, 7, 5, 3, 3, 0, 2, 0, 4, 7, 2, 2, 2],
  oasis_hard_007: [2, 2, 5, 6, 1, 4, 3, 5, 3, 3, 5, 7, 2, 7, 0, 5, 4, 2, 5, 1, 7, 3, 0, 3, 1, 3, 7, 0, 2, 5, 7, 6, 2, 7, 3, 7, 7, 4, 2, 1, 2],
  oasis_hard_008: [5, 6, 7, 0, 5, 6, 3, 2, 1, 1, 7, 0, 1, 0, 1, 4, 6, 1, 0, 6, 6, 3, 2, 5, 2, 1, 1, 2, 4, 5, 1, 4, 0, 5, 1, 6, 1, 1, 6, 1, 1, 6],
  oasis_hard_009: [2, 2, 1, 7, 2, 5, 5, 0, 7, 0, 4, 3, 4, 4, 6, 6, 4, 6, 7, 2, 3, 2, 2, 0, 1, 4, 6, 5, 3, 6, 1, 3, 6, 5, 2, 6, 1, 5, 2, 1, 2, 7, 4],
  oasis_hard_010: [6, 1, 4, 5, 3, 1, 0, 1, 2, 4, 6, 1, 7, 0, 6, 6, 3, 1, 4, 1, 2, 1, 6, 6, 2, 5, 0, 1, 5, 2, 0, 3, 2, 0, 5, 0, 6, 7, 2, 2, 5, 2, 0, 5],
} as const;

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

  for (const difficultyBlueprints of LEVEL_BLUEPRINTS_BY_DIFFICULTY) {
    if (difficultyBlueprints.levels.length !== LEVELS_PER_DIFFICULTY) {
      throw new Error(
        `Difficulty ${difficultyBlueprints.difficulty} has ${difficultyBlueprints.levels.length} levels, expected ${LEVELS_PER_DIFFICULTY}.`,
      );
    }

    for (let index = 0; index < difficultyBlueprints.levels.length; index++) {
      const blueprint = difficultyBlueprints.levels[index];
      const levelNumber = String(index + 1).padStart(3, '0');
      const levelId = `${difficultyBlueprints.idPrefix}_${levelNumber}`;
      const seed = difficultyBlueprints.seedBase + index * 17;
      const solutionPath = createAccessibleSolutionPath(levelId, blueprint.layoutLayers, seed);
      const tunedPairTypeIndices = EASY_PAIR_TYPE_TUNING[levelId] ?? ADVANCED_PAIR_TYPE_TUNING[levelId];
      const tileTypesById = tunedPairTypeIndices
        ? createTileTypesFromPairTypeIndices(solutionPath, tunedPairTypeIndices)
        : createTileTypesByVariant(solutionPath, seed);

      levels.push({
        id: levelId,
        name: blueprint.name,
        difficulty: difficultyBlueprints.difficulty,
        rotationStepDegrees: blueprint.rotationStepDegrees,
        layoutLayers: blueprint.layoutLayers.map(layer => layer.slice()),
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
  solutionPath: Array<[number, number]>,
  variantSeed: number,
): string[] {
  const pool = TILE_TYPES.slice();
  const poolSize = pool.length;
  if (poolSize === 0) {
    throw new Error('Tile type pool is empty.');
  }

  const pairCount = solutionPath.length;
  if (pairCount < poolSize) {
    throw new Error(`Level generated with ${pairCount} pairs; minimum ${poolSize} is required.`);
  }

  const stride = [3, 5, 7][variantSeed % 3];
  const tileTypesById = new Array<string>(pairCount * 2).fill(pool[0]);

  for (let pairIndex = 0; pairIndex < pairCount; pairIndex++) {
    let poolIndex: number;
    if (pairIndex < poolSize) {
      poolIndex = normalizeModulo(variantSeed + pairIndex * stride, poolSize);
    } else {
      poolIndex = normalizeModulo(
        variantSeed * 2 + pairIndex * stride + Math.floor(pairIndex / 3),
        poolSize,
      );
    }

    const tileType = pool[poolIndex];
    const [firstTileId, secondTileId] = solutionPath[pairIndex];
    tileTypesById[firstTileId] = tileType;
    tileTypesById[secondTileId] = tileType;
  }

  return tileTypesById;
}

function createTileTypesFromPairTypeIndices(
  solutionPath: Array<[number, number]>,
  pairTypeIndices: readonly number[],
): string[] {
  if (pairTypeIndices.length !== solutionPath.length) {
    throw new Error(
      `Pair type tuning has ${pairTypeIndices.length} entries, expected ${solutionPath.length}.`,
    );
  }

  const pool = TILE_TYPES.slice();
  const poolSize = pool.length;
  if (poolSize === 0) {
    throw new Error('Tile type pool is empty.');
  }

  const tileTypesById = new Array<string>(solutionPath.length * 2).fill(pool[0]);
  for (let pairIndex = 0; pairIndex < solutionPath.length; pairIndex++) {
    const normalizedTypeIndex = normalizeModulo(pairTypeIndices[pairIndex], poolSize);
    const tileType = pool[normalizedTypeIndex];
    const [firstTileId, secondTileId] = solutionPath[pairIndex];
    tileTypesById[firstTileId] = tileType;
    tileTypesById[secondTileId] = tileType;
  }

  return tileTypesById;
}

function createAccessibleSolutionPath(
  levelId: string,
  layoutLayers: string[][],
  variantSeed: number,
): Array<[number, number]> {
  const parsedLayout = parseLayoutLayers(levelId, layoutLayers);
  const blockers = buildBlockerMapFromLayout(parsedLayout);
  const totalTileCount = parsedLayout.tiles.length;
  const maxAttempts = 320;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remaining = new Set<number>(Array.from({ length: totalTileCount }, (_, i) => i));
    const solutionPath: Array<[number, number]> = [];

    while (remaining.size > 0) {
      const accessible = getAccessibleTileIds(remaining, blockers);
      if (accessible.length < 2) {
        break;
      }

      const firstIndex = normalizeModulo(
        variantSeed + solutionPath.length * 3 + attempt * 11,
        accessible.length,
      );
      const firstTileId = accessible[firstIndex];
      accessible.splice(firstIndex, 1);

      const secondIndex = normalizeModulo(
        variantSeed * 3 + solutionPath.length * 5 + firstTileId + attempt * 13,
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

  throw new Error(`Could not generate a full accessible solution path for level ${levelId}.`);
}

function normalizeModulo(value: number, mod: number): number {
  return ((value % mod) + mod) % mod;
}
