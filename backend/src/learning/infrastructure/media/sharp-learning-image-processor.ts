import { Injectable } from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_MEDIA_FORMATS,
  LEARNING_MEDIA_LIMITS,
  type ProcessedLearningImage,
  isLearningMediaFormat,
} from '../../domain/topics/learning-media.types';
import type { LearningImageProcessorPort } from '../../application/ports/media/learning-image-processor.port';

function invalidMedia(): BadRequestException {
  return new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
}

function isWithinImageBounds(width: number, height: number): boolean {
  const withinDimensions =
    width <= LEARNING_MEDIA_LIMITS.MAX_DIMENSION && height <= LEARNING_MEDIA_LIMITS.MAX_DIMENSION;
  return withinDimensions && width * height <= LEARNING_MEDIA_LIMITS.MAX_PIXELS;
}

function isSingleFrame(metadata: Metadata): boolean {
  return metadata.pages === undefined || metadata.pages <= 1;
}

function isWithinUploadSize(byteLength: number): boolean {
  return byteLength > 0 && byteLength <= LEARNING_MEDIA_LIMITS.MAX_UPLOAD_BYTES;
}

@Injectable()
export class SharpLearningImageProcessor implements LearningImageProcessorPort {
  async process(input: Buffer): Promise<ProcessedLearningImage> {
    if (!isWithinUploadSize(input.length)) throw invalidMedia();

    try {
      const source = sharp(input, {
        failOn: 'error',
        limitInputPixels: LEARNING_MEDIA_LIMITS.MAX_PIXELS,
        animated: false,
      });
      const metadata = await source.metadata();
      const { format, width, height } = metadata;
      if (!isLearningMediaFormat(format) || !isSingleFrame(metadata)) throw invalidMedia();
      if (width === undefined || height === undefined) throw invalidMedia();
      if (!isWithinImageBounds(width, height)) throw invalidMedia();

      const output = await source.rotate()[format]().toBuffer({ resolveWithObject: true });
      if (!isWithinUploadSize(output.data.length)) throw invalidMedia();
      if (!isWithinImageBounds(output.info.width, output.info.height)) throw invalidMedia();

      return {
        bytes: output.data,
        mimeType: LEARNING_MEDIA_FORMATS[format].mimeType,
        width: output.info.width,
        height: output.info.height,
      };
    } catch (error: unknown) {
      if (error instanceof BadRequestException) throw error;
      throw invalidMedia();
    }
  }
}
