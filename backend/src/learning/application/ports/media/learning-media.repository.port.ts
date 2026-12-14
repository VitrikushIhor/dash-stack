import type { LearningModerationMediaLookup } from '../../commands/content-moderation/get-learning-media-for-moderation.command';
import type {
  LearningMediaAsset,
  LearningMediaMimeType,
} from '../../../domain/topics/learning-media.types';

export type CreateUploadingLearningMediaInput = {
  readonly id: string;
  readonly storageKey: string;
  readonly uploaderUserId: string;
  readonly mimeType: LearningMediaMimeType;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
  readonly createdAt: Date;
  readonly leaseExpiresAt: Date;
};

export interface LearningMediaRepositoryPort {
  createUploading(input: CreateUploadingLearningMediaInput): Promise<void>;
  markReady(assetId: string): Promise<void>;
  findReadableOwned(input: {
    readonly assetId: string;
    readonly actorUserId: string;
  }): Promise<LearningMediaAsset | null>;
  findReadableForModeration(
    lookup: LearningModerationMediaLookup,
  ): Promise<LearningMediaAsset | null>;
}
