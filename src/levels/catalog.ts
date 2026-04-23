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
  plus3: shape(
    '.#.',
    '###',
    '.#.',
  ),
  ring3: shape(
    '###',
    '#.#',
    '###',
  ),
  diamond5: shape(
    '..#..',
    '.###.',
    '#####',
    '.###.',
    '..#..',
  ),
  ring5: shape(
    '#####',
    '#...#',
    '#...#',
    '#...#',
    '#####',
  ),
  bow5: shape(
    '##.##',
    '.###.',
    '..#..',
    '.###.',
    '##.##',
  ),
  star5: shape(
    '#.#.#',
    '.###.',
    '#####',
    '.###.',
    '#.#.#',
  ),
  octagon5: shape(
    '.###.',
    '#####',
    '#####',
    '#####',
    '.###.',
  ),
  full7: shape(
    '#######',
    '#######',
    '#######',
    '#######',
    '#######',
    '#######',
    '#######',
  ),
  ring7: shape(
    '#######',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '#######',
  ),
  diamond7: shape(
    '...#...',
    '..###..',
    '.#####.',
    '#######',
    '.#####.',
    '..###..',
    '...#...',
  ),
  pinwheel7: shape(
    '..###..',
    '.#####.',
    '###.###',
    '##...##',
    '###.###',
    '.#####.',
    '..###..',
  ),
  gate7: shape(
    '#######',
    '###.###',
    '##...##',
    '#.....#',
    '##...##',
    '###.###',
    '#######',
  ),
  braid7: shape(
    '###.###',
    '#######',
    '.#####.',
    '..###..',
    '.#####.',
    '#######',
    '###.###',
  ),
  split7: shape(
    '..###..',
    '..###..',
    '#######',
    '###.###',
    '#######',
    '..###..',
    '..###..',
  ),
  window7: shape(
    '#######',
    '#..#..#',
    '#.###.#',
    '###.###',
    '#.###.#',
    '#..#..#',
    '#######',
  ),
  orbit7: shape(
    '..###..',
    '.##.##.',
    '##...##',
    '###.###',
    '##...##',
    '.##.##.',
    '..###..',
  ),
  crown7: shape(
    '###.###',
    '#######',
    '##...##',
    '#.....#',
    '##...##',
    '#######',
    '###.###',
  ),
  ring9: shape(
    '#########',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#########',
  ),
  gate9: shape(
    '#########',
    '####.####',
    '###...###',
    '##.....##',
    '#.......#',
    '##.....##',
    '###...###',
    '####.####',
    '#########',
  ),
  pillars9: shape(
    '..#####..',
    '.#######.',
    '#########',
    '###...###',
    '###...###',
    '###...###',
    '#########',
    '.#######.',
    '..#####..',
  ),
  lattice9: shape(
    '..#####..',
    '.###.###.',
    '###...###',
    '####.####',
    '####.####',
    '####.####',
    '###...###',
    '.###.###.',
    '..#####..',
  ),
} as const;

const EASY_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Garden Steps',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.diamond5, SHAPES.ring5, SHAPES.full7],
  },
  {
    name: 'Bamboo Court',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.ring7],
  },
  {
    name: 'Koi Terrace',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.plus3, SHAPES.star5, SHAPES.pinwheel7],
  },
  {
    name: 'Petal Path',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.diamond5, SHAPES.bow5, SHAPES.gate7],
  },
  {
    name: 'Morning Tiles',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring3, SHAPES.octagon5, SHAPES.diamond7],
  },
  {
    name: 'Quiet Pond',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.plus3, SHAPES.ring5, SHAPES.braid7],
  },
  {
    name: 'Sunset Veranda',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond5, SHAPES.star5, SHAPES.split7],
  },
  {
    name: 'Drift Garden',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.window7],
  },
  {
    name: 'Maple Walk',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.plus3, SHAPES.octagon5, SHAPES.crown7],
  },
  {
    name: 'Lotus Echo',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.diamond5, SHAPES.bow5, SHAPES.pinwheel7],
  },
];

const MEDIUM_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Lantern Grid',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.ring7, SHAPES.ring9],
  },
  {
    name: 'Autumn Arcade',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.plus3, SHAPES.star5, SHAPES.orbit7, SHAPES.ring9],
  },
  {
    name: 'Ripple Cross',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.diamond5, SHAPES.bow5, SHAPES.pinwheel7, SHAPES.ring9],
  },
  {
    name: 'Hidden Brook',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.gate7, SHAPES.gate9],
  },
  {
    name: 'Cinder Weave',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.plus3, SHAPES.octagon5, SHAPES.crown7, SHAPES.lattice9],
  },
  {
    name: 'Moon Corridor',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.diamond5, SHAPES.star5, SHAPES.orbit7, SHAPES.pillars9],
  },
  {
    name: 'Jade Mosaic',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.pinwheel7, SHAPES.lattice9],
  },
  {
    name: 'Cedar Turn',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond5, SHAPES.octagon5, SHAPES.ring7, SHAPES.gate9],
  },
  {
    name: 'Horizon Knot',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.plus3, SHAPES.star5, SHAPES.gate7, SHAPES.pillars9],
  },
  {
    name: 'River Lattice',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond5, SHAPES.bow5, SHAPES.window7, SHAPES.lattice9],
  },
];

const HARD_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Temple Spiral',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.ring7, SHAPES.ring9, SHAPES.gate9],
  },
  {
    name: 'Crimson Vault',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.plus3, SHAPES.star5, SHAPES.orbit7, SHAPES.lattice9, SHAPES.gate9],
  },
  {
    name: 'Obsidian Path',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond5, SHAPES.bow5, SHAPES.pinwheel7, SHAPES.pillars9, SHAPES.gate9],
  },
  {
    name: 'Echo Chamber',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.gate7, SHAPES.lattice9, SHAPES.pillars9],
  },
  {
    name: 'Shifting Shrine',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.diamond5, SHAPES.star5, SHAPES.orbit7, SHAPES.gate9, SHAPES.pillars9],
  },
  {
    name: 'Night Atrium',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.plus3, SHAPES.octagon5, SHAPES.pinwheel7, SHAPES.lattice9, SHAPES.gate9],
  },
  {
    name: 'Frost Signal',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond5, SHAPES.bow5, SHAPES.gate7, SHAPES.pillars9, SHAPES.lattice9],
  },
  {
    name: 'Ember Relay',
    rotationStepDegrees: 180,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.pinwheel7, SHAPES.gate9, SHAPES.lattice9],
  },
  {
    name: 'Silent Axis',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.diamond5, SHAPES.star5, SHAPES.window7, SHAPES.lattice9, SHAPES.pillars9],
  },
  {
    name: 'Final Prism',
    rotationStepDegrees: 90,
    layoutLayers: [SHAPES.ring3, SHAPES.ring5, SHAPES.pinwheel7, SHAPES.pillars9, SHAPES.gate9],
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
  const maxAttempts = 96;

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
