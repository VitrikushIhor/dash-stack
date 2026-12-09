import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { toLearningTestPlayer } from '../projections/to-learning-test-player';
import type { OpenedLearningTest } from '../dto/opened-learning-test';
import type { OpenLearningTestCommand } from '../commands/open-learning-test.command';
import type { LearningOperationTicketPort } from '../ports/learning-operation-ticket.port';
import type { LearningTestOpeningRepositoryPort } from '../ports/learning-test-opening.repository.port';

export type OpenLearningTestInput = {
  readonly testId: string;
  readonly ticket: string;
  readonly actorUserId?: string;
  readonly excludeFromViewCount: boolean;
};

export class OpenLearningTestUseCase {
  constructor(
    private readonly ticketPort: LearningOperationTicketPort,
    private readonly repository: LearningTestOpeningRepositoryPort,
  ) {}

  async execute(input: OpenLearningTestInput): Promise<OpenedLearningTest> {
    if (!input.testId) {
      throw new BadRequestException(LEARNING_ERRORS.TEST_ID_IS_REQUIRED);
    }
    if (input.testId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TEST_ID);
    }
    if (!input.ticket) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    const claims = this.ticketPort.verifyOpeningTicket(
      input.ticket,
      input.testId,
      input.actorUserId,
      Date.now(),
      { allowExpiredForReceiptReplay: true },
    );

    const command: OpenLearningTestCommand = {
      claims,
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
