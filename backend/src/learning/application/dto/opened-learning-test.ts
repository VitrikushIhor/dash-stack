import type { LearningTestPlayerContent } from './learning-test-player-content';

export type OpenedLearningTest = {
  readonly openingId: string;
  readonly openingCapability: string | null;
  readonly expiresAt: Date;
  readonly content: LearningTestPlayerContent;
};
