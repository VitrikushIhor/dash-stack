import { NotFoundException, StreamableFile } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { GetLearningTopicMediaUseCase } from '../../../application/use-cases/media/get-learning-topic-media.use-case';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LearningTopicMediaController } from '../../../presentation/http/learning-topic-media.controller';

describe('LearningTopicMediaController', () => {
  const getMedia: jest.Mocked<Pick<GetLearningTopicMediaUseCase, 'execute'>> = {
    execute: jest.fn(),
  };
  const controller = new LearningTopicMediaController(getMedia);
  const assetId = 'c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627';

  beforeEach(() => jest.clearAllMocks());

  it('should_require_a_scoped_topic_ticket_and_valid_identifiers', async () => {
    await expect(controller.read('topic-1', assetId, undefined)).rejects.toThrow(NotFoundException);
    await expect(controller.read('topic-1', '../asset', 'signed-ticket')).rejects.toThrow(
      LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND,
    );
    expect(getMedia.execute).not.toHaveBeenCalled();
  });

  it('should_return_inline_image_bytes_only_after_ticket_authorization', async () => {
    const ticket = 'signed-topic-ticket';
    const media = { mimeType: 'image/webp', bytes: Buffer.from('image') };
    getMedia.execute.mockResolvedValue(media);

    const response = await controller.read('topic-1', assetId, ticket);

    expect(response).toBeInstanceOf(StreamableFile);
    expect(getMedia.execute).toHaveBeenCalledWith({ topicId: 'topic-1', assetId, ticket });
  });

  it('should_not_require_a_browser_user_session_for_a_valid_scoped_capability', () => {
    expect(Reflect.getMetadata('__guards__', LearningTopicMediaController)).toBeUndefined();
  });

  it('should_rate_limit_ticket_reads_because_the_route_has_no_session', () => {
    const guards: unknown = Reflect.getMetadata(
      '__guards__',
      LearningTopicMediaController.prototype.read,
    );

    expect(guards).toEqual([ThrottlerGuard]);
  });
});
