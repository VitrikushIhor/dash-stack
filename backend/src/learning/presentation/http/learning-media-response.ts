import { StreamableFile } from '@nestjs/common';
import type { ReadableLearningMedia } from '../../application/use-cases/media/get-learning-media.use-case';

export const PRIVATE_MEDIA_HEADERS = {
  CACHE_CONTROL: 'private, no-store, max-age=0',
  CONTENT_TYPE_OPTIONS: 'nosniff',
  RESOURCE_POLICY: 'same-origin',
} as const;

export function inlineLearningMedia(media: ReadableLearningMedia): StreamableFile {
  return new StreamableFile(media.bytes, {
    type: media.mimeType,
    disposition: 'inline',
    length: media.bytes.length,
  });
}
