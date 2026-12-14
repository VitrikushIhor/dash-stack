import { BadRequestException, NotFoundException, StreamableFile } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { JwtAuthGuard } from '../../../../auth/presentation/guards/jwt-auth.guard';
import type { GetLearningMediaUseCase } from '../../../application/use-cases/media/get-learning-media.use-case';
import type { GetLearningMediaForModerationUseCase } from '../../../application/use-cases/content-moderation/get-learning-media-for-moderation.use-case';
import type { UploadLearningMediaUseCase } from '../../../application/use-cases/media/upload-learning-media.use-case';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LearningMediaController } from '../../../presentation/http/learning-media.controller';

describe('LearningMediaController', () => {
  const user = { id: 'user-1', email: 'user@example.test' };
  const uploadLearningMedia: jest.Mocked<Pick<UploadLearningMediaUseCase, 'execute'>> = {
    execute: jest.fn(),
  };
  const getLearningMedia: jest.Mocked<Pick<GetLearningMediaUseCase, 'execute'>> = {
    execute: jest.fn(),
  };
  const getLearningMediaForModeration: jest.Mocked<
    Pick<GetLearningMediaForModerationUseCase, 'execute'>
  > = { execute: jest.fn() };
  const controller = new LearningMediaController(
    uploadLearningMedia,
    getLearningMedia,
    getLearningMediaForModeration,
  );

  beforeEach(() => jest.clearAllMocks());

  it('should_require_authentication_and_authenticated_user_throttling', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', LearningMediaController);

    expect(guards).toEqual([JwtAuthGuard]);
    expect(Reflect.getMetadata('__guards__', LearningMediaController.prototype.upload)).toEqual([
      ThrottlerGuard,
    ]);
  });

  it('should_reject_an_upload_without_a_multipart_file', async () => {
    await expect(controller.upload(undefined, user)).rejects.toThrow(BadRequestException);
    await expect(controller.upload(undefined, user)).rejects.toThrow(
      LEARNING_ERRORS.INVALID_LEARNING_MEDIA,
    );
    expect(uploadLearningMedia.execute).not.toHaveBeenCalled();
  });

  it('should_return_only_private_asset_metadata_after_upload', async () => {
    const result = {
      id: 'c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627',
      mimeType: 'image/png' as const,
      byteSize: 12,
      width: 2,
      height: 2,
    };
    uploadLearningMedia.execute.mockResolvedValue(result);
    const file = { buffer: Buffer.from('image') } as Express.Multer.File;

    await expect(controller.upload(file, user)).resolves.toEqual(result);
    expect(uploadLearningMedia.execute).toHaveBeenCalledWith({
      actorUserId: user.id,
      bytes: file.buffer,
    });
  });

  it('should_hide_invalid_asset_identifiers_before_lookup', async () => {
    await expect(controller.read('../private', user)).rejects.toThrow(NotFoundException);
    expect(getLearningMedia.execute).not.toHaveBeenCalled();
  });

  it('should_stream_authorized_images_as_inline_bytes', async () => {
    const media = { mimeType: 'image/webp', bytes: Buffer.from('image') };
    getLearningMedia.execute.mockResolvedValue(media);

    const result = await controller.read('c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627', user);

    expect(result).toBeInstanceOf(StreamableFile);
    expect(getLearningMedia.execute).toHaveBeenCalledWith({
      assetId: 'c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627',
      actorUserId: user.id,
    });
  });

  it('should_reject_invalid_moderation_media_requests_before_authorization', async () => {
    await expect(
      controller.readForModeration('../invalid', {}, 'topic-1', user, {
        headers: {},
      } as unknown as Request),
    ).rejects.toThrow(NotFoundException);
    expect(getLearningMediaForModeration.execute).not.toHaveBeenCalled();
  });

  it('should_forward_review_reason_and_request_id_for_audited_moderation_media_access', async () => {
    const media = { mimeType: 'image/png', bytes: Buffer.from('image') };
    getLearningMediaForModeration.execute.mockResolvedValue(media);
    const requestId = 'a99c0c07-fbd4-4c6e-b151-1ab3cfcb7627';
    const request = { headers: { 'x-request-id': requestId } } as unknown as Request;

    const result = await controller.readForModeration(
      'c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627',
      { reason: 'Investigating user report' },
      'topic-1',
      user,
      request,
    );

    expect(result).toBeInstanceOf(StreamableFile);
    expect(getLearningMediaForModeration.execute).toHaveBeenCalledWith({
      assetId: 'c99c0c07-fbd4-4c6e-b151-1ab3cfcb7627',
      topicId: 'topic-1',
      actorUserId: user.id,
      reason: 'Investigating user report',
      requestId,
    });
  });
});
