import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../../domain/moderation/is-valid-review-reason';
import type { PreviewLearningTestLineageBlockImpactCommand } from '../../commands/content-moderation/preview-learning-test-lineage-block-impact.command';
import type { LearningTestLineageImpactPreview } from '../../dto/content-moderation/learning-test-lineage-impact-preview';
import type { LearningTestLineageImpactPreviewReaderPort } from '../../ports/content-moderation/learning-test-lineage-impact-preview.reader.port';
import { previewSchema } from '../../validation/content-moderation/preview-learning-test-lineage-block-impact.schema';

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
