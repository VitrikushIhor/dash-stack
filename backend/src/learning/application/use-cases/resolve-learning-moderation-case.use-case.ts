import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import type { ResolveLearningModerationCaseRequest } from '../commands/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../dto/resolved-learning-moderation-case';
import type { LearningModerationCaseResolverPort } from '../ports/learning-moderation-case-resolver.port';
import { resolutionRequestSchema } from '../validation/resolve-learning-moderation-case.schema';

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
