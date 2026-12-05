import { type CreateLearningTestCommand } from '../commands/create-learning-test.command';
import {
  type CreatedLearningTest,
  type LearningTestCreationRepositoryPort,
} from '../ports/learning-test-creation.repository.port';

export class CreateLearningTestUseCase {
  constructor(private readonly repository: LearningTestCreationRepositoryPort) {}

  async execute(command: CreateLearningTestCommand): Promise<CreatedLearningTest> {
    return this.repository.createOwnedTest({
      actorUserId: command.actorUserId,
    });
  }
}
