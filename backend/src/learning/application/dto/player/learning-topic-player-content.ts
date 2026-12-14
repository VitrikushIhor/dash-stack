import type { LearningEnglishLevel } from '../../../domain/enums/learning-english-level';
import type { LearningMaterialDocument } from '../../../domain/documents/learning-material-document.types';

export const LEARNING_TOPIC_PLAYER_EXERCISE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESTRICTED: 'RESTRICTED',
} as const;

export type LearningTopicPlayerExerciseStatus =
  (typeof LEARNING_TOPIC_PLAYER_EXERCISE_STATUS)[keyof typeof LEARNING_TOPIC_PLAYER_EXERCISE_STATUS];

export type LearningTopicPlayerExercise = {
  readonly testId: string;
  readonly position: number;
  readonly title: string | null;
  readonly description: string | null;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly versionNumber: number | null;
  readonly status: LearningTopicPlayerExerciseStatus;
};

export type LearningTopicPlayerContent = {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly materials: LearningMaterialDocument;
  readonly exercises: readonly LearningTopicPlayerExercise[];
};
