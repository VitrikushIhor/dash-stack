export interface ResolveLearningModerationCaseCommand {
  readonly actorUserId: string;
  readonly caseId: string;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
}

export interface ResolvedLearningModerationCase {
  readonly caseId: string;
  readonly state: 'CLOSED';
  readonly closedAt: Date;
  readonly evidenceExpiresAt: Date;
  readonly liftedTestRestrictionCount: number;
  readonly liftedTopicRestrictionCount: number;
}

export interface LearningModerationCaseResolverPort {
  resolveCase(
    command: ResolveLearningModerationCaseCommand,
  ): Promise<ResolvedLearningModerationCase>;
}
