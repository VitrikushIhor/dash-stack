import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';

export type LearningTopicDraftView = {
  readonly topicId: string;
  readonly revision: number;
  readonly accessRevision: number;
  readonly content: LearningTopicDraftContent;
};
