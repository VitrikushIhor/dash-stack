import type { CopyLearningTestToTopicCommand } from '../commands/copy-learning-test-to-topic.command';

export type CopiedLearningTestToTopic = {
  readonly topicId: string;
  readonly testId: string;
  readonly revision: number;
};

export interface LearningTopicExerciseCopyRepositoryPort {
  copyIntoOwnedTopic(input: CopyLearningTestToTopicCommand): Promise<CopiedLearningTestToTopic>;
}
