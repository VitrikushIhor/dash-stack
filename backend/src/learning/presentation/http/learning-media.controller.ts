import {
  BadRequestException,
  Controller,
  Inject,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { UserEntity, type AuthUser } from '../../../common/decorators/user.decorator';
import { JwtAuthGuard } from '../../../auth/presentation/guards/jwt-auth.guard';
import { getAuthenticatedUserTracker } from '../../../common/throttling/authenticated-user-tracker';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_MEDIA_LIMITS } from '../../domain/topics/learning-media.types';
import { GetLearningMediaUseCase } from '../../application/use-cases/get-learning-media.use-case';
import { UploadLearningMediaUseCase } from '../../application/use-cases/upload-learning-media.use-case';
import { LearningMediaUploadInterceptor } from './learning-media-upload.interceptor';

const mediaIdSchema = z.string().uuid();

const PRIVATE_MEDIA_HEADERS = {
  CACHE_CONTROL: 'private, no-store, max-age=0',
  CONTENT_TYPE_OPTIONS: 'nosniff',
  RESOURCE_POLICY: 'same-origin',
} as const;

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
    return new StreamableFile(media.bytes, {
      type: media.mimeType,
      disposition: 'inline',
      length: media.bytes.length,
    });
  }
}
