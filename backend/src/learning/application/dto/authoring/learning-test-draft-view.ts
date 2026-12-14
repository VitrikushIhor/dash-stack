import { type LearningTestDraftContent } from '../../../domain/tests/learning-test-content.types';

export type LearningTestDraftView = {
  readonly testId: string;
  readonly revision: number;
  readonly accessRevision: number;
  readonly topicId: string | null;
  readonly content: LearningTestDraftContent;
};
