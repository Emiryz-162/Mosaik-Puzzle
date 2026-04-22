import { TILE_TYPES } from '../config';
import type { LevelDefinition, LevelDifficulty } from './types';
import { validateLevelDefinition } from './validation';

const LEVELS_PER_DIFFICULTY = 10;
const TOTAL_LEVEL_COUNT = LEVELS_PER_DIFFICULTY * 3;

type DifficultyTemplate = {
  difficulty: LevelDifficulty;
  idPrefix: string;
  names: string[];
  solutionPath: Array<[number, number]>;
  baseTileTypesById: string[];
  tilePool: string[];
  pairStep: number;
  levelStep: number;
  phaseStep: number;
};

const EASY_SOLUTION_PATH: Array<[number, number]> = [
  [1, 2], [10, 3], [12, 0], [9, 4], [13, 6], [11, 20], [7, 5], [8, 16], [15, 21], [19, 17], [18, 22],
  [14, 25], [29, 28], [27, 23], [26, 31], [34, 33], [35, 36], [24, 39], [30, 32], [42, 38], [40, 45],
  [37, 41], [43, 44], [47, 48], [50, 49], [52, 46], [53, 51],
];

const MEDIUM_SOLUTION_PATH: Array<[number, number]> = [
  [1, 2], [0, 3], [4, 8], [7, 10], [6, 5], [12, 9], [17, 11], [13, 18], [19, 15], [22, 21], [14, 20],
  [26, 25], [28, 24], [16, 29], [23, 33], [27, 31], [37, 36], [32, 30], [39, 35], [40, 34], [41, 44],
  [45, 42], [38, 49], [46, 47], [50, 43], [53, 52], [48, 51],
];

const HARD_SOLUTION_PATH: Array<[number, number]> = [
  [1, 3], [2, 12], [6, 0], [10, 5], [9, 15], [7, 8], [19, 11], [16, 22], [4, 25], [21, 14], [24, 13],
  [20, 27], [26, 17], [29, 18], [33, 23], [31, 28], [32, 30], [36, 35], [34, 38], [39, 43], [40, 44],
  [37, 45], [41, 49], [47, 46], [51, 53], [48, 52], [42, 50],
];

const EASY_BASE_TILE_TYPES: string[] = [
  'nature_08', 'nature_04', 'nature_04', 'nature_07', 'nature_02', 'nature_03', 'nature_08', 'nature_03',
  'nature_02', 'nature_02', 'nature_07', 'nature_01', 'nature_08', 'nature_08', 'nature_06', 'nature_02',
  'nature_02', 'nature_01', 'nature_04', 'nature_01', 'nature_01', 'nature_02', 'nature_04', 'nature_06',
  'nature_03', 'nature_06', 'nature_01', 'nature_06', 'nature_01', 'nature_01', 'nature_02', 'nature_01',
  'nature_02', 'nature_08', 'nature_08', 'nature_05', 'nature_05', 'nature_07', 'nature_06', 'nature_03',
  'nature_03', 'nature_07', 'nature_06', 'nature_05', 'nature_05', 'nature_03', 'nature_04', 'nature_05',
  'nature_05', 'nature_07', 'nature_07', 'nature_03', 'nature_04', 'nature_03',
];

const MEDIUM_BASE_TILE_TYPES: string[] = [
  'nature_05', 'nature_03', 'nature_03', 'nature_05', 'nature_04', 'nature_01', 'nature_01', 'nature_08',
  'nature_04', 'nature_06', 'nature_08', 'nature_03', 'nature_06', 'nature_06', 'nature_01', 'nature_03',
  'nature_04', 'nature_03', 'nature_06', 'nature_03', 'nature_01', 'nature_01', 'nature_01', 'nature_03',
  'nature_07', 'nature_08', 'nature_08', 'nature_04', 'nature_07', 'nature_04', 'nature_08', 'nature_04',
  'nature_08', 'nature_03', 'nature_07', 'nature_02', 'nature_01', 'nature_01', 'nature_02', 'nature_02',
  'nature_07', 'nature_06', 'nature_07', 'nature_02', 'nature_06', 'nature_07', 'nature_05', 'nature_05',
  'nature_05', 'nature_02', 'nature_02', 'nature_05', 'nature_02', 'nature_02',
];

const HARD_BASE_TILE_TYPES: string[] = [
  'nature_01', 'nature_03', 'nature_04', 'nature_03', 'nature_03', 'nature_02', 'nature_01', 'nature_03',
  'nature_03', 'nature_08', 'nature_02', 'nature_06', 'nature_04', 'nature_04', 'nature_02', 'nature_08',
  'nature_08', 'nature_01', 'nature_05', 'nature_06', 'nature_07', 'nature_02', 'nature_08', 'nature_08',
  'nature_04', 'nature_03', 'nature_01', 'nature_07', 'nature_04', 'nature_05', 'nature_07', 'nature_04',
  'nature_07', 'nature_08', 'nature_01', 'nature_02', 'nature_02', 'nature_01', 'nature_01', 'nature_03',
  'nature_02', 'nature_06', 'nature_07', 'nature_03', 'nature_02', 'nature_01', 'nature_05', 'nature_05',
  'nature_05', 'nature_06', 'nature_07', 'nature_06', 'nature_05', 'nature_06',
];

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
    solutionPath: EASY_SOLUTION_PATH,
    baseTileTypesById: EASY_BASE_TILE_TYPES,
    tilePool: ['nature_01', 'nature_02', 'nature_03', 'nature_04', 'nature_05', 'nature_06'],
    pairStep: 3,
    levelStep: 2,
    phaseStep: 3,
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
    solutionPath: MEDIUM_SOLUTION_PATH,
    baseTileTypesById: MEDIUM_BASE_TILE_TYPES,
    tilePool: ['nature_01', 'nature_02', 'nature_03', 'nature_04', 'nature_05', 'nature_06', 'nature_07'],
    pairStep: 5,
    levelStep: 3,
    phaseStep: 4,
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
    solutionPath: HARD_SOLUTION_PATH,
    baseTileTypesById: HARD_BASE_TILE_TYPES,
    tilePool: TILE_TYPES.slice(),
    pairStep: 7,
    levelStep: 5,
    phaseStep: 5,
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
      levels.push({
        id: `${template.idPrefix}_${levelNumber}`,
        name: template.names[index],
        difficulty: template.difficulty,
        tileTypesById: createTileTypesByVariant(template, index),
        solutionPath: cloneSolutionPath(template.solutionPath),
      });
    }
  }

  if (levels.length !== TOTAL_LEVEL_COUNT) {
    throw new Error(`Level catalog built ${levels.length} levels, expected ${TOTAL_LEVEL_COUNT}.`);
  }

  return levels;
}

function createTileTypesByVariant(template: DifficultyTemplate, variantIndex: number): string[] {
  if (variantIndex === 0) {
    return template.baseTileTypesById.slice();
  }

  const pool = template.tilePool;
  if (pool.length === 0) {
    throw new Error(`Difficulty template "${template.difficulty}" has empty tile pool.`);
  }

  const tileTypesById = new Array<string>(template.baseTileTypesById.length).fill(pool[0]);
  const poolSize = pool.length;

  for (let pairIndex = 0; pairIndex < template.solutionPath.length; pairIndex++) {
    const [firstTileId, secondTileId] = template.solutionPath[pairIndex];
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

function cloneSolutionPath(solutionPath: Array<[number, number]>): Array<[number, number]> {
  return solutionPath.map(([a, b]) => [a, b]);
}

function normalizeModulo(value: number, mod: number): number {
  return ((value % mod) + mod) % mod;
}
