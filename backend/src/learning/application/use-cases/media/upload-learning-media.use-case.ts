import { randomUUID } from 'node:crypto';
import type { LearningMediaRepositoryPort } from '../../ports/media/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../../ports/media/learning-media-storage.port';
import type { LearningImageProcessorPort } from '../../ports/media/learning-image-processor.port';
import {
  LEARNING_MEDIA_LIMITS,
  type LearningMediaMimeType,
  learningMediaStorageKey,
} from '../../../domain/topics/learning-media.types';
import { MS_PER_HOUR } from '../../../domain/time-units';

export type UploadLearningMediaCommand = {
  readonly actorUserId: string;
  readonly bytes: Buffer;
};

export type UploadedLearningMedia = {
  readonly id: string;
  readonly mimeType: LearningMediaMimeType;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
};

export class UploadLearningMediaUseCase {
  constructor(
    private readonly repository: LearningMediaRepositoryPort,
    private readonly storage: LearningMediaStoragePort,
    private readonly imageProcessor: LearningImageProcessorPort,
    private readonly now: () => Date = () => new Date(),
    private readonly createId: () => string = randomUUID,
  ) {}

  async execute(command: UploadLearningMediaCommand): Promise<UploadedLearningMedia> {
    const image = await this.imageProcessor.process(command.bytes);
    const id = this.createId();
    const storageKey = learningMediaStorageKey(id, image.mimeType);
    const createdAt = this.now();
    const leaseExpiresAt = new Date(
      createdAt.getTime() + LEARNING_MEDIA_LIMITS.UPLOAD_LEASE_HOURS * MS_PER_HOUR,
    );

    await this.repository.createUploading({
      id,
      storageKey,
      uploaderUserId: command.actorUserId,
      mimeType: image.mimeType,
      byteSize: image.bytes.length,
      width: image.width,
      height: image.height,
      createdAt,
      leaseExpiresAt,
    });
    try {
      await this.storage.write({ key: storageKey, bytes: image.bytes, mimeType: image.mimeType });
      await this.repository.markReady(id);
    } catch (error: unknown) {
      // The UPLOADING row stays until its lease expires and media cleanup removes it;
      // drop the bytes now so a failed upload never keeps an orphaned object.
      await this.discardStoredBytes(storageKey);
      throw error;
    }

    return {
      id,
      mimeType: image.mimeType,
      byteSize: image.bytes.length,
      width: image.width,
      height: image.height,
    };
  }

  private async discardStoredBytes(storageKey: string): Promise<void> {
    try {
      await this.storage.delete(storageKey);
    } catch {
      // Best effort: the original failure is what the caller must see.
    }
  }
}
