import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../../domain/moderation/is-valid-review-reason';
import { type PurgeLearningContentRequest } from '../../commands/content-moderation/purge-learning-content.command';
import type { PurgedLearningContent } from '../../dto/content-moderation/purged-learning-content';
import type { LearningContentPurgePort } from '../../ports/content-moderation/learning-content-purge.port';
import { purgeRequestSchema } from '../../validation/content-moderation/purge-learning-content.schema';

export class PurgeLearningContentUseCase {
  constructor(private readonly purge: LearningContentPurgePort) {}

  async execute(request: PurgeLearningContentRequest): Promise<PurgedLearningContent> {
    const parsed = purgeRequestSchema.safeParse(request);
    if (!parsed.success || !isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_CONTENT_PURGE_REQUEST);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.purge.purge(command);
  }
}
