import { randomUUID } from 'node:crypto';
import type { LearningMediaRepositoryPort } from '../ports/learning-media.repository.port';
import type { LearningMediaStoragePort } from '../ports/learning-media-storage.port';
import type { LearningImageProcessorPort } from '../ports/learning-image-processor.port';
import {
  LEARNING_MEDIA_LIMITS,
  type LearningMediaMimeType,
} from '../../domain/topics/learning-media.types';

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

function extensionFor(mimeType: LearningMediaMimeType): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
  }
}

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
    const storageKey = `files/learning/${id}.${extensionFor(image.mimeType)}`;
    const createdAt = this.now();
    const leaseExpiresAt = new Date(
      createdAt.getTime() + LEARNING_MEDIA_LIMITS.UPLOAD_LEASE_HOURS * 60 * 60 * 1000,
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
    await this.storage.write({ key: storageKey, bytes: image.bytes, mimeType: image.mimeType });
    await this.repository.markReady(id);

    return {
      id,
      mimeType: image.mimeType,
      byteSize: image.bytes.length,
      width: image.width,
      height: image.height,
    };
  }
}
