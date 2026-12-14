import type { LearningTopicDraftView } from '../../dto/authoring/learning-topic-draft-view';

export interface LearningTopicDraftReaderPort {
  getOwnedDraft(input: {
    readonly topicId: string;
    readonly actorUserId: string;
  }): Promise<LearningTopicDraftView>;
}
