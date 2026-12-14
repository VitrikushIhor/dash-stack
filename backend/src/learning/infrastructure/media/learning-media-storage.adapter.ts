import { Inject, Injectable } from '@nestjs/common';
import {
  type IStorageProvider,
  STORAGE_PROVIDER,
} from '../../../storage/interfaces/storage.interface';
import type { LearningMediaStoragePort } from '../../application/ports/media/learning-media-storage.port';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_MEDIA_LIMITS,
  LEARNING_MEDIA_STORAGE_FOLDER,
  type LearningMediaMimeType,
} from '../../domain/topics/learning-media.types';

type LearningMediaWrite = {
  readonly key: string;
  readonly bytes: Buffer;
  readonly mimeType: LearningMediaMimeType;
};

function matchesStoredObject(
  stored: { readonly key: string; readonly size: number; readonly mimeType: string },
  requested: LearningMediaWrite,
): boolean {
  const sameObject = stored.key === requested.key && stored.size === requested.bytes.length;
  return sameObject && stored.mimeType === requested.mimeType;
}

@Injectable()
export class LearningMediaStorageAdapter implements LearningMediaStoragePort {
  constructor(@Inject(STORAGE_PROVIDER) private readonly provider: IStorageProvider) {}

  async write(input: LearningMediaWrite): Promise<void> {
    const fileName = input.key.slice(input.key.lastIndexOf('/') + 1);
    const result = await this.provider.upload({
      key: input.key,
      buffer: input.bytes,
      originalName: fileName,
      mimeType: input.mimeType,
      folder: LEARNING_MEDIA_STORAGE_FOLDER,
      abortSignal: AbortSignal.timeout(LEARNING_MEDIA_LIMITS.UPLOAD_TIMEOUT_MS),
    });
    if (!matchesStoredObject(result, input)) {
      throw new InternalErrorException(LEARNING_ERRORS.STORED_LEARNING_MEDIA_METADATA_MISMATCH);
    }
  }

  read(key: string): Promise<Buffer> {
    return this.provider.read(key);
  }

  delete(key: string): Promise<void> {
    return this.provider.delete(key);
  }
}
