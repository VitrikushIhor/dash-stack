import type { LearningEnglishLevel } from '../enums/learning-english-level';
import type { LearningMaterialDocument } from '../documents/learning-material-document.types';

export type LearningTopicDraftContent = {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly materials: LearningMaterialDocument;
};

export type PublishedLearningTopicContent = LearningTopicDraftContent;
