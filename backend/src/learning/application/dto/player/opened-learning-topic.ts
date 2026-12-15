import type { LearningTopicPlayerContent } from './learning-topic-player-content';

export type OpenedLearningTopic = {
  readonly topicId: string;
  readonly versionNumber: number;
  readonly content: LearningTopicPlayerContent;
  readonly viewerCanEdit: boolean;
};
