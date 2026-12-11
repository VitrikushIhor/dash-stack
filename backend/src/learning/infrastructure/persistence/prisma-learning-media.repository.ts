import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { ConflictException } from '@common/exceptions/domain.exception';
import type {
  CreateUploadingLearningMediaInput,
  LearningMediaRepositoryPort,
} from '../../application/ports/learning-media.repository.port';
import {
  LEARNING_MEDIA_MIME_TYPES,
  LEARNING_MEDIA_STATE,
  type LearningMediaAsset,
  type LearningMediaMimeType,
} from '../../domain/topics/learning-media.types';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

@Injectable()
export class PrismaLearningMediaRepository implements LearningMediaRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async createUploading(input: CreateUploadingLearningMediaInput): Promise<void> {
    await this.prisma.learningAsset.create({
      data: {
        id: input.id,
        storageKey: input.storageKey,
        uploaderUserId: input.uploaderUserId,
        mimeType: input.mimeType,
        byteSize: BigInt(input.byteSize),
        width: input.width,
        height: input.height,
        state: LEARNING_MEDIA_STATE.UPLOADING,
        createdAt: input.createdAt,
        leaseExpiresAt: input.leaseExpiresAt,
      },
      select: { id: true },
    });
  }

  async markReady(assetId: string): Promise<void> {
    const updated = await this.prisma.learningAsset.updateMany({
      where: { id: assetId, state: LEARNING_MEDIA_STATE.UPLOADING, deletionClaimedAt: null },
      data: { state: LEARNING_MEDIA_STATE.READY },
    });
    if (updated.count !== 1) {
      throw new ConflictException(LEARNING_ERRORS.MEDIA_UPLOAD_STATE_CHANGED);
    }
  }

  async findReadableOwned(input: {
    readonly assetId: string;
    readonly actorUserId: string;
  }): Promise<LearningMediaAsset | null> {
    const asset = await this.prisma.learningAsset.findFirst({
      where: {
        id: input.assetId,
        uploaderUserId: input.actorUserId,
        state: LEARNING_MEDIA_STATE.READY,
        deletionClaimedAt: null,
      },
      select: {
        id: true,
        storageKey: true,
        mimeType: true,
        byteSize: true,
        width: true,
        height: true,
      },
    });
    if (asset === null) return null;

    const restrictedUse = await this.prisma.learningMediaUse.findFirst({
      where: {
        assetId: input.assetId,
        topicDraftId: { not: null },
        topicDraft: {
          is: {
            topic: {
              is: {
                OR: [{ deletedAt: { not: null } }, { restrictions: { some: { liftedAt: null } } }],
              },
            },
          },
        },
      },
      select: { id: true },
    });
    if (restrictedUse !== null) return null;

    if (!isLearningMediaMimeType(asset.mimeType)) return null;

    return {
      id: asset.id,
      storageKey: asset.storageKey,
      mimeType: asset.mimeType,
      byteSize: Number(asset.byteSize),
      width: asset.width,
      height: asset.height,
    };
  }
}

function isLearningMediaMimeType(value: string): value is LearningMediaMimeType {
  return LEARNING_MEDIA_MIME_TYPES.some((mimeType) => mimeType === value);
}
