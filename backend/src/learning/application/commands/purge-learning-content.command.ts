export const LEARNING_CONTENT_PURGE_TARGET = {
  TEST: 'TEST',
  TOPIC: 'TOPIC',
} as const;

export type LearningContentPurgeTarget =
  (typeof LEARNING_CONTENT_PURGE_TARGET)[keyof typeof LEARNING_CONTENT_PURGE_TARGET];

export type PurgeLearningContentCommand = {
  readonly actorUserId: string;
  readonly targetKind: LearningContentPurgeTarget;
  readonly targetId: string;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
};

export type PurgeLearningContentRequest = Omit<PurgeLearningContentCommand, 'targetKind'> & {
  readonly targetKind: string;
  readonly confirmation: string;
};
