import type { DeleteLearningTopicCommand } from '../../commands/authoring/delete-learning-topic.command';
import type { DeletedLearningTopic } from '../../dto/authoring/deleted-learning-topic';

export interface LearningTopicDeletionPort {
  deleteOwnedTopic(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic>;
}
