import type { DeleteLearningTopicCommand } from '../commands/delete-learning-topic.command';

export type DeletedLearningTopic = {
  readonly topicId: string;
  readonly deletedAt: Date;
  readonly detachedExerciseCount: number;
  readonly deletedExerciseCount: number;
};

export interface LearningTopicDeletionPort {
  deleteOwnedTopic(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic>;
}
