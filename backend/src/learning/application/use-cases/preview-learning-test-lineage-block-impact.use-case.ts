import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import type {
  LearningTestLineageImpactPreviewReaderPort,
  PreviewLearningTestLineageImpactInput,
} from '../ports/learning-test-lineage-impact-preview.reader.port';

export class PreviewLearningTestLineageBlockImpactUseCase {
  constructor(private readonly reader: LearningTestLineageImpactPreviewReaderPort) {}

  async execute(input: PreviewLearningTestLineageImpactInput) {
    const parsed = previewLearningTestLineageBlockImpactInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    }
    if (parsed.data.reason !== null && !isValidModerationReviewReason(parsed.data.reason)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
    }
    return this.reader.previewLineageBlockImpact(parsed.data);
  }
}

const previewLearningTestLineageBlockImpactInputSchema = z.object({
  actorUserId: z.string().trim().min(1).max(128),
  testId: z.string().trim().min(1).max(128),
  afterTestId: z.string().trim().min(1).max(128).nullable().default(null),
  first: z.number().int().min(1).max(50),
  reason: z.string().nullable().default(null),
  requestId: z.string().uuid(),
});
