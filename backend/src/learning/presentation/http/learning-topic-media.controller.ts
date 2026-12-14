import {
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  NotFoundException,
  Param,
  type StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_IDENTIFIER_LIMITS } from '../../domain/constant/learning-identifier-limits';
import { LEARNING_MEDIA_LIMITS } from '../../domain/topics/learning-media.types';
import { GetLearningTopicMediaUseCase } from '../../application/use-cases/media/get-learning-topic-media.use-case';
import { PRIVATE_MEDIA_HEADERS, inlineLearningMedia } from './learning-media-response';

export const LEARNING_TOPIC_TICKET_HEADER = 'x-learning-topic-ticket';

const topicMediaRequestSchema = z.object({
  topicId: z.string().min(1).max(LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH),
  assetId: z.string().uuid(),
  ticket: z.string().min(1),
});

@ApiTags('Learning media')
@Controller('learning/topics/:topicId/media')
export class LearningTopicMediaController {
  constructor(
    @Inject(GetLearningTopicMediaUseCase)
    private readonly getLearningTopicMedia: Pick<GetLearningTopicMediaUseCase, 'execute'>,
  ) {}

  @Get(':assetId')
  @Header('Cache-Control', PRIVATE_MEDIA_HEADERS.CACHE_CONTROL)
  @Header('X-Content-Type-Options', PRIVATE_MEDIA_HEADERS.CONTENT_TYPE_OPTIONS)
  @Header('Cross-Origin-Resource-Policy', PRIVATE_MEDIA_HEADERS.RESOURCE_POLICY)
  // The route has no session guard, so the throttle keys on the client address.
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: LEARNING_MEDIA_LIMITS.TOPIC_READS_PER_WINDOW,
      ttl: LEARNING_MEDIA_LIMITS.TOPIC_READ_RATE_WINDOW_MS,
    },
  })
  @ApiHeader({
    name: LEARNING_TOPIC_TICKET_HEADER,
    required: true,
    description:
      'Signed, topic-scoped bearer capability returned by opening the topic. Send it in this header, never in the URL.',
  })
  async read(
    @Param('topicId') topicId: string,
    @Param('assetId') assetId: string,
    @Headers(LEARNING_TOPIC_TICKET_HEADER) ticket: string | undefined,
  ): Promise<StreamableFile> {
    const request = topicMediaRequestSchema.safeParse({ topicId, assetId, ticket });
    if (!request.success) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    return inlineLearningMedia(await this.getLearningTopicMedia.execute(request.data));
  }
}
