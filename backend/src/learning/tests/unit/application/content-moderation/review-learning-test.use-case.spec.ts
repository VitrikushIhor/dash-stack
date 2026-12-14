import type { ReviewLearningTestCommand } from '../../../../application/commands/content-moderation/review-learning-test.command';
import { ReviewLearningTestUseCase } from '../../../../application/use-cases/content-moderation/review-learning-test.use-case';
import type { LearningTestModerationReaderPort } from '../../../../application/ports/content-moderation/learning-test-moderation-reader.port';

describe('ReviewLearningTestUseCase', () => {
  const input: ReviewLearningTestCommand = {
    actorUserId: 'moderator-1',
    testId: 'test-1',
    reason: null,
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  const reader: jest.Mocked<LearningTestModerationReaderPort> = {
    reviewPublishedTest: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('should_reject_an_invalid_private_review_reason_before_reading_content', async () => {
    const useCase = new ReviewLearningTestUseCase(reader);

    await expect(useCase.execute({ ...input, reason: '  ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(reader.reviewPublishedTest).not.toHaveBeenCalled();
  });

  it('should_forward_a_valid_public_review_command', async () => {
    const result = {
      testId: 'test-1',
      versionNumber: 3,
      visibility: 'PUBLIC' as const,
      isRestricted: false,
      content: { schemaVersion: 1 as const, title: 'Test', description: '', groups: [] },
    };
    reader.reviewPublishedTest.mockResolvedValue(result);
    const useCase = new ReviewLearningTestUseCase(reader);

    await expect(useCase.execute(input)).resolves.toEqual(result);
    expect(reader.reviewPublishedTest).toHaveBeenCalledWith(input);
  });
});
