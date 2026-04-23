export type LevelDifficulty = 'easy' | 'medium' | 'hard';

export interface LevelDefinition {
  id: string;
  name: string;
  difficulty: LevelDifficulty;
  layerSizes: number[];
  tileTypesById: string[];
  solutionPath: Array<[number, number]>;
}
