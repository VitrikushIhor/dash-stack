import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { Request } from 'express';
import { createHttpRequestId } from '../../../common/configs/http-log-serializers';
import { UserEntity, type AuthUser } from '../../../common/decorators/user.decorator';
import { JwtAuthGuard } from '../../../auth/presentation/guards/jwt-auth.guard';
import { getAuthenticatedUserTracker } from '../../../common/throttling/authenticated-user-tracker';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { GetLearningMediaUseCase } from '../../application/use-cases/get-learning-media.use-case';
import { GetLearningMediaForModerationUseCase } from '../../application/use-cases/get-learning-media-for-moderation.use-case';
import { UploadLearningMediaUseCase } from '../../application/use-cases/upload-learning-media.use-case';
import { LearningMediaUploadInterceptor } from './learning-media-upload.interceptor';

const mediaIdSchema = z.string().uuid();
const moderationMediaBodySchema = z.object({
  reason: z.string().max(2_000).optional(),
});

type LearningMediaUploadResponse = {
  readonly id: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
};

@ApiTags('Learning media')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('learning/media')
export class LearningMediaController {
  constructor(
    @Inject(UploadLearningMediaUseCase)
    private readonly uploadLearningMedia: Pick<UploadLearningMediaUseCase, 'execute'>,
    @Inject(GetLearningMediaUseCase)
    private readonly getLearningMedia: Pick<GetLearningMediaUseCase, 'execute'>,
    @Inject(GetLearningMediaForModerationUseCase)
    private readonly getLearningMediaForModeration: Pick<
      GetLearningMediaForModerationUseCase,
      'execute'
    >,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: getAuthenticatedUserTracker } })
  @UseInterceptors(LearningMediaUploadInterceptor)
  @ApiConsumes('multipart/form-data')
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @UserEntity() user: AuthUser,
  ): Promise<LearningMediaUploadResponse> {
    if (file === undefined) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
    }

    return this.uploadLearningMedia.execute({ actorUserId: user.id, bytes: file.buffer });
  }

  @Get(':assetId')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cross-Origin-Resource-Policy', 'same-origin')
  async read(
    @Param('assetId') assetId: string,
    @UserEntity() user: AuthUser,
  ): Promise<StreamableFile> {
    const parsedId = mediaIdSchema.safeParse(assetId);
    if (!parsedId.success) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    const media = await this.getLearningMedia.execute({
      assetId: parsedId.data,
      actorUserId: user.id,
    });
    return new StreamableFile(media.bytes, {
      type: media.mimeType,
      disposition: 'inline',
      length: media.bytes.length,
    });
  }

  @Post(':assetId/review/topics/:topicId')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cross-Origin-Resource-Policy', 'same-origin')
  @Throttle({ default: { limit: 20, ttl: 60_000, getTracker: getAuthenticatedUserTracker } })
  @HttpCode(HttpStatus.OK)
  async readForModeration(
    @Param('assetId') assetId: string,
    @Body() body: unknown,
    @Param('topicId') topicId: string,
    @UserEntity() user: AuthUser,
    @Req() request: Request,
  ): Promise<StreamableFile> {
    const parsedId = mediaIdSchema.safeParse(assetId);
    const parsedBody = moderationMediaBodySchema.safeParse(body);
    if (!parsedId.success || !parsedBody.success || topicId.trim().length === 0) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }
    const media = await this.getLearningMediaForModeration.execute({
      assetId: parsedId.data,
      topicId: topicId.trim(),
      actorUserId: user.id,
      reason: parsedBody.data.reason ?? null,
      requestId: createHttpRequestId(request),
    });
    return new StreamableFile(media.bytes, {
      type: media.mimeType,
      disposition: 'inline',
      length: media.bytes.length,
    });
  }
}
