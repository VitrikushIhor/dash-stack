import { Inject, Injectable } from '@nestjs/common';
import {
  type IStorageProvider,
  STORAGE_PROVIDER,
} from '../../../storage/interfaces/storage.interface';
import type { LearningMediaStoragePort } from '../../application/ports/learning-media-storage.port';
import {
  LEARNING_MEDIA_LIMITS,
  type LearningMediaMimeType,
} from '../../domain/topics/learning-media.types';

@Injectable()
export class LearningMediaStorageAdapter implements LearningMediaStoragePort {
  constructor(@Inject(STORAGE_PROVIDER) private readonly provider: IStorageProvider) {}

  async write(input: {
    readonly key: string;
    readonly bytes: Buffer;
    readonly mimeType: LearningMediaMimeType;
  }): Promise<void> {
    const fileName = input.key.slice(input.key.lastIndexOf('/') + 1);
    const result = await this.provider.upload({
      key: input.key,
      buffer: input.bytes,
      originalName: fileName,
      mimeType: input.mimeType,
      folder: 'files/learning',
      abortSignal: AbortSignal.timeout(LEARNING_MEDIA_LIMITS.UPLOAD_TIMEOUT_MS),
    });
    if (
      result.key !== input.key ||
      result.size !== input.bytes.length ||
      result.mimeType !== input.mimeType
    ) {
      throw new Error('Private storage returned inconsistent Learning image metadata');
    }
  }

  read(key: string): Promise<Buffer> {
    return this.provider.read(key);
  }

  delete(key: string): Promise<void> {
    return this.provider.delete(key);
  }
}
