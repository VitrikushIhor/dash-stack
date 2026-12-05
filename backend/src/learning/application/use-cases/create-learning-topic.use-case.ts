import type { CreateLearningTopicCommand } from '../commands/create-learning-topic.command';
import type {
  CreatedLearningTopic,
  LearningTopicCreationRepositoryPort,
} from '../ports/learning-topic-creation.repository.port';

export class CreateLearningTopicUseCase {
  constructor(private readonly repository: LearningTopicCreationRepositoryPort) {}

  execute(command: CreateLearningTopicCommand): Promise<CreatedLearningTopic> {
    return this.repository.createOwnedTopic({ actorUserId: command.actorUserId });
  }
}
