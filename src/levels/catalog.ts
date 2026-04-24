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
  ring20: shape(
    '######',
    '#....#',
    '#....#',
    '#....#',
    '#....#',
    '######',
  ),
  cross20: shape(
    '..##..',
    '..##..',
    '######',
    '######',
    '..##..',
    '..##..',
  ),
  corners20: shape(
    '##..##',
    '#.##.#',
    '..##..',
    '..##..',
    '#.##.#',
    '##..##',
  ),
  diamond24: shape(
    '..##..',
    '.####.',
    '######',
    '######',
    '.####.',
    '..##..',
  ),
  window24: shape(
    '######',
    '#....#',
    '#.##.#',
    '#.##.#',
    '#....#',
    '######',
  ),
  hourglass24: shape(
    '######',
    '.####.',
    '..##..',
    '..##..',
    '.####.',
    '######',
  ),
  star28: shape(
    '#.##.#',
    '.####.',
    '######',
    '######',
    '.####.',
    '#.##.#',
  ),
  bow28: shape(
    '##..##',
    '######',
    '.####.',
    '.####.',
    '######',
    '##..##',
  ),
  ladder28: shape(
    '##..##',
    '######',
    '##..##',
    '##..##',
    '######',
    '##..##',
  ),
  gate30: shape(
    '######',
    '###.##',
    '##..##',
    '##..##',
    '##.###',
    '######',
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
    layoutLayers: [SHAPES.mini8, SHAPES.cross12, SHAPES.bulb14],
  },
  {
    name: 'Koi Terrace',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.cross12, SHAPES.core16],
  },
  {
    name: 'Petal Path',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.mini8, SHAPES.bulb14, SHAPES.ring20],
  },
  {
    name: 'Morning Tiles',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.seed10, SHAPES.core16, SHAPES.ring20],
  },
  {
    name: 'Quiet Pond',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.core16, SHAPES.ring20],
  },
  {
    name: 'Sunset Veranda',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.seed10, SHAPES.ring20, SHAPES.diamond24],
  },
  {
    name: 'Drift Garden',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.ring20, SHAPES.diamond24],
  },
  {
    name: 'Maple Walk',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.bulb14, SHAPES.ring20, SHAPES.star28],
  },
  {
    name: 'Lotus Echo',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.core16, SHAPES.ring20, SHAPES.gate30],
  },
];

const MEDIUM_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Lantern Grid',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.cross12, SHAPES.bulb14, SHAPES.core16, SHAPES.star28],
  },
  {
    name: 'Autumn Arcade',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.core16, SHAPES.ring20, SHAPES.diamond24],
  },
  {
    name: 'Ripple Cross',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.seed10, SHAPES.ring20, SHAPES.diamond24, SHAPES.window24],
  },
  {
    name: 'Hidden Brook',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.bulb14, SHAPES.ring20, SHAPES.diamond24, SHAPES.window24],
  },
  {
    name: 'Cinder Weave',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.bulb14, SHAPES.ring20, SHAPES.hourglass24, SHAPES.star28],
  },
  {
    name: 'Moon Corridor',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.core16, SHAPES.ring20, SHAPES.diamond24, SHAPES.gate30],
  },
  {
    name: 'Jade Mosaic',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring20, SHAPES.corners20, SHAPES.diamond24, SHAPES.gate30],
  },
  {
    name: 'Cedar Turn',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring20, SHAPES.diamond24, SHAPES.window24, SHAPES.gate30],
  },
  {
    name: 'Horizon Knot',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring20, SHAPES.window24, SHAPES.star28, SHAPES.gate30],
  },
  {
    name: 'River Lattice',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond24, SHAPES.window24, SHAPES.star28, SHAPES.gate30],
  },
];

const HARD_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Temple Spiral',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.ring20, SHAPES.corners20, SHAPES.star28, SHAPES.bow28],
  },
  {
    name: 'Crimson Vault',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.bulb14, SHAPES.ring20, SHAPES.diamond24, SHAPES.star28, SHAPES.bow28],
  },
  {
    name: 'Obsidian Path',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.core16, SHAPES.ring20, SHAPES.diamond24, SHAPES.star28, SHAPES.gate30],
  },
  {
    name: 'Echo Chamber',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.core16, SHAPES.ring20, SHAPES.star28, SHAPES.bow28, SHAPES.gate30],
  },
  {
    name: 'Shifting Shrine',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.bulb14, SHAPES.diamond24, SHAPES.star28, SHAPES.bow28, SHAPES.gate30],
  },
  {
    name: 'Night Atrium',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.core16, SHAPES.diamond24, SHAPES.star28, SHAPES.bow28, SHAPES.gate30],
  },
  {
    name: 'Frost Signal',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.core16, SHAPES.diamond24, SHAPES.star28, SHAPES.gate30, SHAPES.gate30],
  },
  {
    name: 'Ember Relay',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring20, SHAPES.diamond24, SHAPES.star28, SHAPES.bow28, SHAPES.gate30],
  },
  {
    name: 'Silent Axis',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring20, SHAPES.window24, SHAPES.star28, SHAPES.gate30, SHAPES.gate30],
  },
  {
    name: 'Final Prism',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond24, SHAPES.window24, SHAPES.star28, SHAPES.gate30, SHAPES.gate30],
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
      const tileTypesById = createTileTypesByVariant(solutionPath, seed);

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
