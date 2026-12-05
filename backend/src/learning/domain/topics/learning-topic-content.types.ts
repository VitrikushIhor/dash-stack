import type { LearningEnglishLevel } from '../enums/learning-english-level';
import type { LearningDocument } from '../documents/learning-document.types';

export type LearningTopicDraftContent = {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly materials: LearningDocument;
};

export type PublishedLearningTopicContent = LearningTopicDraftContent;
