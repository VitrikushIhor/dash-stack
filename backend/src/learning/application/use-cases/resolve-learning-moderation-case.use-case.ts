import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import type {
  LearningModerationCaseResolverPort,
  ResolveLearningModerationCaseCommand,
  ResolvedLearningModerationCase,
} from '../ports/learning-moderation-case-resolver.port';

const confirmationToken = 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION';
const inputSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  caseId: z.string().trim().min(1).max(128),
  reason: z.string().trim(),
  confirmation: z.literal(confirmationToken),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});

export interface ResolveLearningModerationCaseInput extends ResolveLearningModerationCaseCommand {
  readonly confirmation: string;
}

export class ResolveLearningModerationCaseUseCase {
  constructor(private readonly resolver: LearningModerationCaseResolverPort) {}

  async execute(
    input: ResolveLearningModerationCaseInput,
  ): Promise<ResolvedLearningModerationCase> {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success || !isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException('Invalid moderation case resolution request');
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.resolver.resolveCase(command);
  }
}
