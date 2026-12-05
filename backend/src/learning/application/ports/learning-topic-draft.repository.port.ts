import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';

export type SaveLearningTopicDraftInput = {
  readonly topicId: string;
  readonly actorUserId: string;
  readonly expectedRevision: number;
  readonly content: LearningTopicDraftContent;
};

export type SavedLearningTopicDraft = {
  readonly topicId: string;
  readonly revision: number;
};

export interface LearningTopicDraftRepositoryPort {
  saveOwnedDraft(input: SaveLearningTopicDraftInput): Promise<SavedLearningTopicDraft>;
}
