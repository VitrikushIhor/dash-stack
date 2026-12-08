export interface BlockLearningTestLineageCommand {
  readonly actorUserId: string;
  readonly testId: string;
  readonly expectedScopeRevision: number;
  readonly reason: string;
  readonly idempotencyKey: string;
  readonly requestId: string;
}

export interface BlockedLearningTestLineage {
  readonly caseId: string;
  readonly rootLineageId: string;
  readonly scopeRevision: number;
  readonly affectedTestCount: number;
}

export interface LearningTestLineageBlockerPort {
  blockTestLineage(command: BlockLearningTestLineageCommand): Promise<BlockedLearningTestLineage>;
}
