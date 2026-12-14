import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type LearningTestLineageImpactEntry = {
  readonly testId: string;
  readonly title: string;
  readonly authorUserId: string | null;
  readonly visibility: LearningTestVisibility;
  readonly isRestricted: boolean;
};

export type LearningTestLineageImpactPreview = {
  readonly rootLineageId: string;
  readonly scopeRevision: number;
  readonly totalTestCount: number;
  readonly blockedTestCount: number;
  readonly entries: readonly LearningTestLineageImpactEntry[];
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
};
