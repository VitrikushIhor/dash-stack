import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_MEDIA_LIMITS,
  type LearningMediaMimeType,
  type ProcessedLearningImage,
} from '../../domain/topics/learning-media.types';
import type { LearningImageProcessorPort } from '../../application/ports/learning-image-processor.port';

const MIME_TYPE_BY_FORMAT = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const satisfies Readonly<Record<string, LearningMediaMimeType>>;

function invalidMedia(): BadRequestException {
  return new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
}

function isAllowedFormat(format: string | undefined): format is keyof typeof MIME_TYPE_BY_FORMAT {
  return format !== undefined && Object.prototype.hasOwnProperty.call(MIME_TYPE_BY_FORMAT, format);
}

@Injectable()
export class SharpLearningImageProcessor implements LearningImageProcessorPort {
  async process(input: Buffer): Promise<ProcessedLearningImage> {
    if (input.length === 0 || input.length > LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES) {
      throw invalidMedia();
    }

    try {
      const source = sharp(input, {
        failOn: 'error',
        limitInputPixels: LEARNING_MEDIA_LIMITS.MAX_PIXELS,
        animated: false,
      });
      const metadata = await source.metadata();
      if (
        !isAllowedFormat(metadata.format) ||
        (metadata.pages !== undefined && metadata.pages > 1) ||
        metadata.width === undefined ||
        metadata.height === undefined ||
        metadata.width > LEARNING_MEDIA_LIMITS.MAX_DIMENSION ||
        metadata.height > LEARNING_MEDIA_LIMITS.MAX_DIMENSION ||
        metadata.width * metadata.height > LEARNING_MEDIA_LIMITS.MAX_PIXELS
      ) {
        throw invalidMedia();
      }

      const output = await source.rotate()[metadata.format]().toBuffer({ resolveWithObject: true });
      if (
        output.data.length > LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES ||
        output.info.width > LEARNING_MEDIA_LIMITS.MAX_DIMENSION ||
        output.info.height > LEARNING_MEDIA_LIMITS.MAX_DIMENSION ||
        output.info.width * output.info.height > LEARNING_MEDIA_LIMITS.MAX_PIXELS
      ) {
        throw invalidMedia();
      }

      return {
        bytes: output.data,
        mimeType: MIME_TYPE_BY_FORMAT[metadata.format],
        width: output.info.width,
        height: output.info.height,
      };
    } catch (error: unknown) {
      if (error instanceof BadRequestException) throw error;
      throw invalidMedia();
    }
  }
}
