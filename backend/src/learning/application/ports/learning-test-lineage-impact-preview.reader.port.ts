import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';

export type PreviewLearningTestLineageImpactInput = {
  readonly actorUserId: string;
  readonly testId: string;
  readonly afterTestId: string | null;
  readonly first: number;
  readonly reason: string | null;
  readonly requestId: string;
};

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
  readonly entries: readonly LearningTestLineageImpactEntry[];
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
};

export interface LearningTestLineageImpactPreviewReaderPort {
  previewLineageBlockImpact(
    input: PreviewLearningTestLineageImpactInput,
  ): Promise<LearningTestLineageImpactPreview>;
}
