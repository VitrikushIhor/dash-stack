import type { DeleteLearningTopicCommand } from '../commands/delete-learning-topic.command';
import type { DeletedLearningTopic } from '../dto/deleted-learning-topic';

export interface LearningTopicDeletionPort {
  deleteOwnedTopic(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic>;
}
