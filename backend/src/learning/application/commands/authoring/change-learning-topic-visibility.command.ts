import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type ChangeLearningTopicVisibilityCommand = {
  readonly topicId: string;
  readonly ticket: string;
  readonly actorUserId: string;
  readonly expectedAccessRevision: number;
  readonly visibility: LearningTestVisibility;
};
