import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  StreamableFile,
  Headers,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { GetLearningTopicMediaUseCase } from '../../application/use-cases/get-learning-topic-media.use-case';

const topicIdSchema = z.string().min(1).max(256);
const mediaIdSchema = z.string().uuid();
const topicTicketSchema = z.string().min(1).max(8_192);

@ApiTags('Learning media')
@Controller('learning/topics/:topicId/media')
export class LearningTopicMediaController {
  constructor(
    @Inject(GetLearningTopicMediaUseCase)
    private readonly getLearningTopicMedia: Pick<GetLearningTopicMediaUseCase, 'execute'>,
  ) {}

  @Get(':assetId')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cross-Origin-Resource-Policy', 'same-origin')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiHeader({
    name: 'x-learning-topic-ticket',
    required: true,
    description:
      'Signed, topic-scoped bearer capability returned by opening the topic. Send it in this header, never in the URL.',
  })
  async read(
    @Param('topicId') topicId: string,
    @Param('assetId') assetId: string,
    @Headers('x-learning-topic-ticket') ticket: string | undefined,
  ): Promise<StreamableFile> {
    const parsedTopicId = topicIdSchema.safeParse(topicId);
    const parsedAssetId = mediaIdSchema.safeParse(assetId);
    const parsedTicket = topicTicketSchema.safeParse(ticket);
    if (!parsedTopicId.success || !parsedAssetId.success || !parsedTicket.success) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_MEDIA_NOT_FOUND);
    }

    const media = await this.getLearningTopicMedia.execute({
      topicId: parsedTopicId.data,
      assetId: parsedAssetId.data,
      ticket: parsedTicket.data,
    });
    return new StreamableFile(media.bytes, {
      type: media.mimeType,
      disposition: 'inline',
      length: media.bytes.length,
    });
  }
}
