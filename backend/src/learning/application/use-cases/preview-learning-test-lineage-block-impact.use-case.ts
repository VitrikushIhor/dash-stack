import { z } from 'zod';
import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_ROLE_CHANGE } from '../../domain/platform/learning-platform-role';
import type { PreviewLearningTestLineageBlockImpactCommand } from '../commands/preview-learning-test-lineage-block-impact.command';
import type { LearningTestLineageImpactPreview } from '../dto/learning-test-lineage-impact-preview';
import type { LearningTestLineageImpactPreviewReaderPort } from '../ports/learning-test-lineage-impact-preview.reader.port';

const testIdSchema = z.string().trim().min(1).max(LEARNING_MODERATION_REVIEW.MAX_TEST_ID_LENGTH);

const previewSchema = z.object({
  actorUserId: z.string().trim().min(1).max(LEARNING_PLATFORM_ROLE_CHANGE.MAX_USER_ID_LENGTH),
  testId: testIdSchema,
  afterTestId: testIdSchema.nullable().default(null),
  first: z.number().int().min(1).max(LEARNING_MODERATION_REVIEW.MAX_LINEAGE_PREVIEW_PAGE_SIZE),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});

export class PreviewLearningTestLineageBlockImpactUseCase {
  constructor(private readonly reader: LearningTestLineageImpactPreviewReaderPort) {}

  async execute(
    command: PreviewLearningTestLineageBlockImpactCommand,
  ): Promise<LearningTestLineageImpactPreview> {
    const parsed = previewSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    const reason = parsed.data.reason ?? null;
    if (reason !== null && !isValidModerationReviewReason(reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.reader.previewLineageBlockImpact({
      ...parsed.data,
      afterTestId: parsed.data.afterTestId ?? null,
      reason,
    });
  }
}
