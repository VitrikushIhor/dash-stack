import type { LearningTestPlayerContent } from './learning-test-player-content';
import type { LearningSourceAttribution } from '../../../domain/tests/learning-source-attribution';

export type OpenedLearningTest = {
  readonly openingId: string;
  readonly openingCapability: string | null;
  readonly expiresAt: Date;
  readonly content: LearningTestPlayerContent;
  readonly sourceAttribution: LearningSourceAttribution;
};
