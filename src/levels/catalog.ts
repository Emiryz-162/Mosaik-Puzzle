import type { LevelDefinition } from './types';
import { validateLevelDefinition } from './validation';

const LEVELS: LevelDefinition[] = [
  {
    id: 'oasis_easy_001',
    name: 'Garden Steps',
    difficulty: 'easy',
    tileTypesById: [
      'nature_08', 'nature_04', 'nature_04', 'nature_07', 'nature_02', 'nature_03', 'nature_08', 'nature_03',
      'nature_02', 'nature_02', 'nature_07', 'nature_01', 'nature_08', 'nature_08', 'nature_06', 'nature_02',
      'nature_02', 'nature_01', 'nature_04', 'nature_01', 'nature_01', 'nature_02', 'nature_04', 'nature_06',
      'nature_03', 'nature_06', 'nature_01', 'nature_06', 'nature_01', 'nature_01', 'nature_02', 'nature_01',
      'nature_02', 'nature_08', 'nature_08', 'nature_05', 'nature_05', 'nature_07', 'nature_06', 'nature_03',
      'nature_03', 'nature_07', 'nature_06', 'nature_05', 'nature_05', 'nature_03', 'nature_04', 'nature_05',
      'nature_05', 'nature_07', 'nature_07', 'nature_03', 'nature_04', 'nature_03',
    ],
    solutionPath: [
      [1, 2], [10, 3], [12, 0], [9, 4], [13, 6], [11, 20], [7, 5], [8, 16], [15, 21], [19, 17], [18, 22],
      [14, 25], [29, 28], [27, 23], [26, 31], [34, 33], [35, 36], [24, 39], [30, 32], [42, 38], [40, 45],
      [37, 41], [43, 44], [47, 48], [50, 49], [52, 46], [53, 51],
    ],
  },
  {
    id: 'oasis_medium_001',
    name: 'Lantern Grid',
    difficulty: 'medium',
    tileTypesById: [
      'nature_05', 'nature_03', 'nature_03', 'nature_05', 'nature_04', 'nature_01', 'nature_01', 'nature_08',
      'nature_04', 'nature_06', 'nature_08', 'nature_03', 'nature_06', 'nature_06', 'nature_01', 'nature_03',
      'nature_04', 'nature_03', 'nature_06', 'nature_03', 'nature_01', 'nature_01', 'nature_01', 'nature_03',
      'nature_07', 'nature_08', 'nature_08', 'nature_04', 'nature_07', 'nature_04', 'nature_08', 'nature_04',
      'nature_08', 'nature_03', 'nature_07', 'nature_02', 'nature_01', 'nature_01', 'nature_02', 'nature_02',
      'nature_07', 'nature_06', 'nature_07', 'nature_02', 'nature_06', 'nature_07', 'nature_05', 'nature_05',
      'nature_05', 'nature_02', 'nature_02', 'nature_05', 'nature_02', 'nature_02',
    ],
    solutionPath: [
      [1, 2], [0, 3], [4, 8], [7, 10], [6, 5], [12, 9], [17, 11], [13, 18], [19, 15], [22, 21], [14, 20],
      [26, 25], [28, 24], [16, 29], [23, 33], [27, 31], [37, 36], [32, 30], [39, 35], [40, 34], [41, 44],
      [45, 42], [38, 49], [46, 47], [50, 43], [53, 52], [48, 51],
    ],
  },
  {
    id: 'oasis_hard_001',
    name: 'Temple Spiral',
    difficulty: 'hard',
    tileTypesById: [
      'nature_01', 'nature_03', 'nature_04', 'nature_03', 'nature_03', 'nature_02', 'nature_01', 'nature_03',
      'nature_03', 'nature_08', 'nature_02', 'nature_06', 'nature_04', 'nature_04', 'nature_02', 'nature_08',
      'nature_08', 'nature_01', 'nature_05', 'nature_06', 'nature_07', 'nature_02', 'nature_08', 'nature_08',
      'nature_04', 'nature_03', 'nature_01', 'nature_07', 'nature_04', 'nature_05', 'nature_07', 'nature_04',
      'nature_07', 'nature_08', 'nature_01', 'nature_02', 'nature_02', 'nature_01', 'nature_01', 'nature_03',
      'nature_02', 'nature_06', 'nature_07', 'nature_03', 'nature_02', 'nature_01', 'nature_05', 'nature_05',
      'nature_05', 'nature_06', 'nature_07', 'nature_06', 'nature_05', 'nature_06',
    ],
    solutionPath: [
      [1, 3], [2, 12], [6, 0], [10, 5], [9, 15], [7, 8], [19, 11], [16, 22], [4, 25], [21, 14], [24, 13],
      [20, 27], [26, 17], [29, 18], [33, 23], [31, 28], [32, 30], [36, 35], [34, 38], [39, 43], [40, 44],
      [37, 45], [41, 49], [47, 46], [51, 53], [48, 52], [42, 50],
    ],
  },
];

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
