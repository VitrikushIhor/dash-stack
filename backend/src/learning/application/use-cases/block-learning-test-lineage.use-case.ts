import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import type {
  BlockLearningTestLineageCommand,
  BlockedLearningTestLineage,
  LearningTestLineageBlockerPort,
} from '../ports/learning-test-lineage-blocker.port';

export interface BlockLearningTestLineageInput extends BlockLearningTestLineageCommand {
  readonly confirmation: string;
}

const confirmation = 'CONFIRM_LEARNING_LINEAGE_BLOCK';
const inputSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  testId: z.string().trim().min(1).max(128),
  expectedScopeRevision: z.number().int().nonnegative(),
  reason: z.string().trim(),
  confirmation: z.literal(confirmation),
  idempotencyKey: z.string().uuid(),
  requestId: z.string().uuid(),
});

export class BlockLearningTestLineageUseCase {
  constructor(private readonly blocker: LearningTestLineageBlockerPort) {}

  async execute(input: BlockLearningTestLineageInput): Promise<BlockedLearningTestLineage> {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    if (!isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    const { confirmation: _confirmation, ...command } = parsed.data;
    return this.blocker.blockTestLineage(command);
  }
}
