import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { PreviewLearningTestLineageBlockImpactCommand } from '../../../../application/commands/content-moderation/preview-learning-test-lineage-block-impact.command';
import type { LearningTestLineageImpactPreview } from '../../../../application/dto/content-moderation/learning-test-lineage-impact-preview';
import type { LearningTestLineageImpactPreviewReaderPort } from '../../../../application/ports/content-moderation/learning-test-lineage-impact-preview.reader.port';
import { PreviewLearningTestLineageBlockImpactUseCase } from '../../../../application/use-cases/content-moderation/preview-learning-test-lineage-block-impact.use-case';

describe('PreviewLearningTestLineageBlockImpactUseCase', () => {
  const validInput: PreviewLearningTestLineageBlockImpactCommand = {
    actorUserId: 'moderator-1',
    testId: 'test-1',
    afterTestId: null,
    first: 20,
    reason: null,
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  let reader: jest.Mocked<LearningTestLineageImpactPreviewReaderPort>;
  let useCase: PreviewLearningTestLineageBlockImpactUseCase;

  beforeEach(() => {
    reader = {
      previewLineageBlockImpact: jest.fn<
        Promise<LearningTestLineageImpactPreview>,
        [PreviewLearningTestLineageBlockImpactCommand]
      >(),
    };
    useCase = new PreviewLearningTestLineageBlockImpactUseCase(reader);
  });

  it('should_reject_an_unbounded_page_before_reading_the_repository', async () => {
    await expect(useCase.execute({ ...validInput, first: 51 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(reader.previewLineageBlockImpact).not.toHaveBeenCalled();
  });

  it('should_reject_an_invalid_private_review_reason_before_reading_the_repository', async () => {
    await expect(useCase.execute({ ...validInput, reason: 'short' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(reader.previewLineageBlockImpact).not.toHaveBeenCalled();
  });

  it('should_forward_a_valid_bounded_preview_request', async () => {
    const expected: LearningTestLineageImpactPreview = {
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      totalTestCount: 1,
      blockedTestCount: 0,
      entries: [],
      hasNextPage: false,
      endCursor: null,
    };
    reader.previewLineageBlockImpact.mockResolvedValue(expected);

    await expect(useCase.execute(validInput)).resolves.toBe(expected);
    expect(reader.previewLineageBlockImpact).toHaveBeenCalledWith(validInput);
  });
});
