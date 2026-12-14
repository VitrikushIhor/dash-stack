import type { LearningTestCopySnapshot } from '../../../domain/enums/learning-test-copy-snapshot';

export type CopyLearningTestToTopicCommand = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly sourceTestId: string;
  readonly sourceSnapshot: LearningTestCopySnapshot;
  readonly expectedSourceRevision: number;
  readonly expectedTopicRevision: number;
  readonly operationId: string;
};
