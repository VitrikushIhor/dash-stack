import { LEARNING_OPERATION_NAME } from '../../ports/learning-operation-ticket.port';
import type { LearningAuthoringTicketPort } from '../../ports/authoring/learning-authoring-ticket.port';
import { validateLearningAuthoringOperation } from '../../validation/learning-authoring-operation';
import { PublishLearningTestCommand } from '../../commands/authoring/publish-learning-test.command';
import {
  LearningTestPublicationRepositoryPort,
  PublishedLearningTest,
} from '../../ports/authoring/learning-test-publication.repository.port';

export class PublishLearningTestUseCase {
  constructor(
    private readonly repository: LearningTestPublicationRepositoryPort,
    private readonly tickets: LearningAuthoringTicketPort,
  ) {}

  async execute(command: PublishLearningTestCommand): Promise<PublishedLearningTest> {
    const operation = {
      operationName: LEARNING_OPERATION_NAME.PUBLISH_TEST,
      testId: command.testId,
      revision: command.expectedRevision,
    } as const;
    validateLearningAuthoringOperation(operation, command.actorUserId);
    const claims = this.tickets.verifyAuthoringTicket(
      command.ticket,
      operation,
      command.actorUserId,
    );
    return this.repository.publishOwnedTest({
      claims,
      testId: command.testId,
      actorUserId: command.actorUserId,
      expectedRevision: command.expectedRevision,
    });
  }
}
