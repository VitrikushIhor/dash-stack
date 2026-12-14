import type { LearningTestDraftView } from '../../dto/authoring/learning-test-draft-view';

export interface LearningTestDraftReaderPort {
  getOwnedDraft(input: {
    readonly testId: string;
    readonly actorUserId: string;
  }): Promise<LearningTestDraftView>;
}
