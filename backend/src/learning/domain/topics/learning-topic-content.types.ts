import type { LearningEnglishLevel } from '../enums/learning-english-level';
import type { LearningDocument } from '../documents/learning-document.types';
import type { LEARNING_TOPIC_DRAFT_SCHEMA_VERSION } from './learning-topic-schema-version';

export type LearningTopicDraftContent = {
  readonly schemaVersion: typeof LEARNING_TOPIC_DRAFT_SCHEMA_VERSION;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly materials: LearningDocument;
};
