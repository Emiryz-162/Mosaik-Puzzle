export type LevelDifficulty = 'easy' | 'medium' | 'hard';
export type RotationStepDegrees = 90 | 180;

export type LevelLayoutLayer = string[];

export interface LevelDefinition {
  id: string;
  name: string;
  difficulty: LevelDifficulty;
  layoutLayers: LevelLayoutLayer[];
  rotationStepDegrees: RotationStepDegrees;
  tileTypesById: string[];
  solutionPath: Array<[number, number]>;
}
