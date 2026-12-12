import type { LearningContentPurgeTarget } from '../commands/purge-learning-content.command';

export type PurgedLearningContent = {
  readonly targetKind: LearningContentPurgeTarget;
  readonly targetId: string;
  readonly purgedAt: Date;
  readonly purgedTestCount: number;
  readonly deletedAttemptCount: number;
};
