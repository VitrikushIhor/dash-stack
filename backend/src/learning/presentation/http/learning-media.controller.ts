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
  type StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { createHttpRequestId } from '../../../common/configs/http-log-serializers';
import { UserEntity, type AuthUser } from '../../../common/decorators/user.decorator';
import { JwtAuthGuard } from '../../../auth/presentation/guards/jwt-auth.guard';
import { getAuthenticatedUserTracker } from '../../../common/throttling/authenticated-user-tracker';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_MEDIA_LIMITS } from '../../domain/topics/learning-media.types';
import { GetLearningMediaUseCase } from '../../application/use-cases/media/get-learning-media.use-case';
import { GetLearningMediaForModerationUseCase } from '../../application/use-cases/content-moderation/get-learning-media-for-moderation.use-case';
import { UploadLearningMediaUseCase } from '../../application/use-cases/media/upload-learning-media.use-case';
import { LearningMediaUploadInterceptor } from './learning-media-upload.interceptor';
import { PRIVATE_MEDIA_HEADERS, inlineLearningMedia } from './learning-media-response';

const mediaIdSchema = z.string().uuid();
const moderationMediaBodySchema = z.object({ reason: z.string().optional() });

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
  // Runs after the class-level JwtAuthGuard, so the tracker can key on req.user.
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: LEARNING_MEDIA_LIMITS.UPLOADS_PER_WINDOW,
      ttl: LEARNING_MEDIA_LIMITS.UPLOAD_RATE_WINDOW_MS,
      getTracker: getAuthenticatedUserTracker,
    },
  })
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
  @Header('Cache-Control', PRIVATE_MEDIA_HEADERS.CACHE_CONTROL)
  @Header('X-Content-Type-Options', PRIVATE_MEDIA_HEADERS.CONTENT_TYPE_OPTIONS)
  @Header('Cross-Origin-Resource-Policy', PRIVATE_MEDIA_HEADERS.RESOURCE_POLICY)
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
    return inlineLearningMedia(media);
  }

  // POST keeps the private review reason in the body instead of the URL.
  @Post(':assetId/review/topics/:topicId')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', PRIVATE_MEDIA_HEADERS.CACHE_CONTROL)
  @Header('X-Content-Type-Options', PRIVATE_MEDIA_HEADERS.CONTENT_TYPE_OPTIONS)
  @Header('Cross-Origin-Resource-Policy', PRIVATE_MEDIA_HEADERS.RESOURCE_POLICY)
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: LEARNING_MEDIA_LIMITS.MODERATION_READS_PER_WINDOW,
      ttl: LEARNING_MEDIA_LIMITS.MODERATION_READ_RATE_WINDOW_MS,
      getTracker: getAuthenticatedUserTracker,
    },
  })
  async readForModeration(
    @Param('assetId') assetId: string,
    @Body() body: unknown,
    @Param('topicId') topicId: string,
    @UserEntity() user: AuthUser,
    @Req() request: Request,
  ): Promise<StreamableFile> {
    const parsedId = mediaIdSchema.safeParse(assetId);
    const parsedBody = moderationMediaBodySchema.safeParse(body);
    if (!parsedId.success || !parsedBody.success) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    const media = await this.getLearningMediaForModeration.execute({
      assetId: parsedId.data,
      topicId,
      actorUserId: user.id,
      reason: parsedBody.data.reason ?? null,
      requestId: createHttpRequestId(request),
    });
    return inlineLearningMedia(media);
  }
}
