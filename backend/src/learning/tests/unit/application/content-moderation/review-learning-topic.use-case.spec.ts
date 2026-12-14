import { ReviewLearningTopicUseCase } from '../../../../application/use-cases/content-moderation/review-learning-topic.use-case';
import type { LearningTopicModerationReaderPort } from '../../../../application/ports/content-moderation/learning-topic-moderation-reader.port';

describe('ReviewLearningTopicUseCase', () => {
  const input = {
    actorUserId: 'moderator-1',
    topicId: 'topic-1',
    reason: null,
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  const reader: jest.Mocked<LearningTopicModerationReaderPort> = {
    reviewPublishedTopic: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('should_reject_an_invalid_review_request_before_reading_content', async () => {
    const useCase = new ReviewLearningTopicUseCase(reader);

    await expect(useCase.execute({ ...input, requestId: 'invalid' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(reader.reviewPublishedTopic).not.toHaveBeenCalled();
  });

  it('should_forward_a_valid_topic_review_command', async () => {
    const result = {
      topicId: 'topic-1',
      versionNumber: 4,
      visibility: 'PUBLIC' as const,
      isRestricted: false,
      content: {
        schemaVersion: 1 as const,
        title: 'Topic',
        description: '',
        englishLevel: null,
        materials: { schemaVersion: 1 as const, type: 'doc' as const, content: [] },
      },
      exercises: [],
    };
    reader.reviewPublishedTopic.mockResolvedValue(result);
    const useCase = new ReviewLearningTopicUseCase(reader);

    await expect(useCase.execute(input)).resolves.toEqual(result);
    expect(reader.reviewPublishedTopic).toHaveBeenCalledWith(input);
  });
});
