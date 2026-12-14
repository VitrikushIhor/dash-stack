import type { LearningTestDraftContent } from '../../../domain/tests/learning-test-content.types';

export type SaveLearningTestDraftInput = {
  readonly testId: string;
  readonly actorUserId: string;
  readonly expectedRevision: number;
  readonly content: LearningTestDraftContent;
};

export type SavedLearningTestDraft = {
  readonly testId: string;
  readonly revision: number;
};

export interface LearningTestDraftRepositoryPort {
  saveOwnedDraft(input: SaveLearningTestDraftInput): Promise<SavedLearningTestDraft>;
}
