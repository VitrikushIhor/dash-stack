import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type ChangeLearningTestVisibilityCommand = {
  readonly testId: string;
  readonly ticket: string;
  readonly actorUserId: string;
  readonly expectedAccessRevision: number;
  readonly visibility: LearningTestVisibility;
};
