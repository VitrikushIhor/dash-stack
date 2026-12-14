import type { LEARNING_MODERATION_CASE_STATE } from '../../../domain/moderation/learning-moderation';

export type ResolvedLearningModerationCase = {
  readonly caseId: string;
  readonly state: typeof LEARNING_MODERATION_CASE_STATE.CLOSED;
  readonly closedAt: Date;
  readonly evidenceExpiresAt: Date;
  readonly liftedTestRestrictionCount: number;
  readonly liftedTopicRestrictionCount: number;
};
