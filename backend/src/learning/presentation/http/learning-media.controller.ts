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
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { UserEntity, type AuthUser } from '../../../common/decorators/user.decorator';
import { JwtAuthGuard } from '../../../auth/presentation/guards/jwt-auth.guard';
import { getAuthenticatedUserTracker } from '../../../common/throttling/authenticated-user-tracker';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { GetLearningMediaUseCase } from '../../application/use-cases/get-learning-media.use-case';
import { UploadLearningMediaUseCase } from '../../application/use-cases/upload-learning-media.use-case';
import { LearningMediaUploadInterceptor } from './learning-media-upload.interceptor';

const mediaIdSchema = z.string().uuid();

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
}
