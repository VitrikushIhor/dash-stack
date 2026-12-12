export type BlockedLearningTestLineage = {
  readonly caseId: string;
  readonly rootLineageId: string;
  readonly scopeRevision: number;
  readonly affectedTestCount: number;
};
