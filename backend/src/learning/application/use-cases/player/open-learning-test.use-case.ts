import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidLearningId } from '../../validation/learning-command-fields';
import { toLearningTestPlayer } from '../../projections/player/to-learning-test-player';
import type { OpenedLearningTest } from '../../dto/player/opened-learning-test';
import type { OpenLearningTestCommand } from '../../commands/player/open-learning-test.command';
import type { LearningOperationTicketPort } from '../../ports/learning-operation-ticket.port';
import type { LearningTestOpeningRepositoryPort } from '../../ports/player/learning-test-opening.repository.port';

export type OpenLearningTestInput = {
  readonly testId: string;
  readonly topicId?: string;
  readonly ticket: string;
  readonly actorUserId?: string;
  readonly excludeFromViewCount: boolean;
};

function validateTopicId(topicId: string): void {
  if (!topicId) throw new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED);
  if (!isValidLearningId(topicId)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_ID);
  }
}

export class OpenLearningTestUseCase {
  constructor(
    private readonly ticketPort: LearningOperationTicketPort,
    private readonly repository: LearningTestOpeningRepositoryPort,
  ) {}

  async execute(input: OpenLearningTestInput): Promise<OpenedLearningTest> {
    if (!input.testId) {
      throw new BadRequestException(LEARNING_ERRORS.TEST_ID_IS_REQUIRED);
    }
    if (!isValidLearningId(input.testId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
    }
    if (!input.ticket) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    if (input.topicId !== undefined) validateTopicId(input.topicId);
    const ticketOptions = { allowExpiredForReceiptReplay: true } as const;
    const claims =
      input.topicId === undefined
        ? this.ticketPort.verifyOpeningTicket(
            input.ticket,
            input.testId,
            input.actorUserId,
            Date.now(),
            ticketOptions,
          )
        : this.ticketPort.verifyTopicExerciseOpeningTicket(
            input.ticket,
            input.topicId,
            input.testId,
            input.actorUserId,
            Date.now(),
            ticketOptions,
          );

    const command: OpenLearningTestCommand = {
      claims,
      ...(input.topicId === undefined ? {} : { topicId: input.topicId }),
      excludeFromViewCount: input.excludeFromViewCount,
      ...(input.actorUserId === undefined ? {} : { actorUserId: input.actorUserId }),
    };
    const opening = await this.repository.openPublishedTest(command);
    return {
      openingId: opening.openingId,
      openingCapability: opening.openingCapability,
      expiresAt: opening.expiresAt,
      content: toLearningTestPlayer(opening.publishedContent, opening.presentationSeed),
      sourceAttribution: opening.sourceAttribution,
    };
  }
}
