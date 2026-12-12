import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';
import type { ResolveLearningModerationCaseRequest } from '../commands/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../dto/resolved-learning-moderation-case';
import type { LearningModerationCaseResolverPort } from '../ports/learning-moderation-case-resolver.port';

const resolutionRequestSchema = z.object({
  actorUserId: z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
  caseId: z.string().trim().min(1).max(LEARNING_MODERATION_REVIEW.MAX_TEST_ID_LENGTH),
  reason: z.string().trim(),
  confirmation: z.literal(LEARNING_MODERATION_REVIEW.CASE_RESOLUTION_CONFIRMATION),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});

export class ResolveLearningModerationCaseUseCase {
  constructor(private readonly resolver: LearningModerationCaseResolverPort) {}

  async execute(
    request: ResolveLearningModerationCaseRequest,
  ): Promise<ResolvedLearningModerationCase> {
    const parsed = resolutionRequestSchema.safeParse(request);
    if (!parsed.success || !isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_CASE_RESOLUTION);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.resolver.resolveCase(command);
  }
}
