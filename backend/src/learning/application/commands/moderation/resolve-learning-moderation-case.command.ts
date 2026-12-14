export type ResolveLearningModerationCaseCommand = {
  readonly actorUserId: string;
  readonly caseId: string;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
};

export type ResolveLearningModerationCaseRequest = ResolveLearningModerationCaseCommand & {
  readonly confirmation: string;
};
