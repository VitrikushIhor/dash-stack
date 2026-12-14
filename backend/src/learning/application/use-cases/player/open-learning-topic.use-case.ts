import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidLearningId } from '../../validation/learning-command-fields';
import type { OpenedLearningTopic } from '../../dto/player/opened-learning-topic';
import type { OpenLearningTopicCommand } from '../../commands/player/open-learning-topic.command';
import type { LearningTopicOpeningTicketPort } from '../../ports/player/learning-topic-opening-ticket.port';
import type { LearningTopicOpeningRepositoryPort } from '../../ports/player/learning-topic-opening.repository.port';

export class OpenLearningTopicUseCase {
  constructor(
    private readonly tickets: LearningTopicOpeningTicketPort,
    private readonly repository: LearningTopicOpeningRepositoryPort,
  ) {}

  async execute(command: OpenLearningTopicCommand): Promise<OpenedLearningTopic> {
    if (!command.topicId) throw new BadRequestException(LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED);
    if (!isValidLearningId(command.topicId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_ID);
    }
    if (!command.ticket) throw new BadRequestException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);

    const claims = this.tickets.verifyTopicOpeningTicket(
      command.ticket,
      command.topicId,
      command.actorUserId,
      Date.now(),
      { allowExpiredForReceiptReplay: true },
    );
    return this.repository.openPublishedTopic({
      topicId: command.topicId,
      actorUserId: command.actorUserId,
      excludeFromViewCount: command.excludeFromViewCount,
      claims,
    });
  }
}
