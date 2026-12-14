import type { CopyLearningTestToTopicCommand } from '../../commands/authoring/copy-learning-test-to-topic.command';
import type { CopyPublishedTopicExerciseToTopicCommand } from '../../commands/authoring/copy-published-topic-exercise-to-topic.command';

export type CopiedLearningTestToTopic = {
  readonly topicId: string;
  readonly testId: string;
  readonly revision: number;
};

export interface LearningTopicExerciseCopyRepositoryPort {
  copyIntoOwnedTopic(input: CopyLearningTestToTopicCommand): Promise<CopiedLearningTestToTopic>;
  copyPublishedTopicExerciseIntoOwnedTopic(
    input: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<CopiedLearningTestToTopic>;
}
