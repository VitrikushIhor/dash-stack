import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { ConflictException } from '@common/exceptions/domain.exception';
import type {
  CreateUploadingLearningMediaInput,
  LearningMediaRepositoryPort,
} from '../../application/ports/learning-media.repository.port';
import type {
  LearningMediaAsset,
  LearningMediaMimeType,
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
        state: 'UPLOADING',
        createdAt: input.createdAt,
        leaseExpiresAt: input.leaseExpiresAt,
      },
      select: { id: true },
    });
  }

  async markReady(assetId: string): Promise<void> {
    const updated = await this.prisma.learningAsset.updateMany({
      where: { id: assetId, state: 'UPLOADING', deletionClaimedAt: null },
      data: { state: 'READY' },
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
        state: 'READY',
        deletionClaimedAt: null,
      },
      select: {
        id: true,
        uploaderUserId: true,
        storageKey: true,
        mimeType: true,
        byteSize: true,
        width: true,
        height: true,
      },
    });
    if (asset === null) return null;

    const authorizedUseWhere: Prisma.LearningMediaUseWhereInput = {
      assetId: input.assetId,
      OR: [
        {
          testDraftId: { not: null },
          testDraft: {
            is: {
              test: {
                is: {
                  ownerUserId: input.actorUserId,
                  deletedAt: null,
                  lineage: { is: { restrictions: { none: { liftedAt: null } } } },
                  OR: [
                    { topicId: null },
                    {
                      topic: {
                        is: {
                          deletedAt: null,
                          restrictions: { none: { liftedAt: null } },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        },
        {
          topicDraftId: { not: null },
          topicDraft: {
            is: {
              topic: {
                is: {
                  ownerUserId: input.actorUserId,
                  deletedAt: null,
                  restrictions: { none: { liftedAt: null } },
                },
              },
            },
          },
        },
      ],
    };
    const authorizedUse = await this.prisma.learningMediaUse.findFirst({
      where: authorizedUseWhere,
      select: { id: true },
    });
    if (authorizedUse === null && asset.uploaderUserId !== input.actorUserId) return null;

    const restrictedUse =
      authorizedUse === null
        ? await this.prisma.learningMediaUse.findFirst({
            where: {
              assetId: input.assetId,
              OR: [
                {
                  topicDraftId: { not: null },
                  topicDraft: {
                    is: {
                      topic: {
                        is: {
                          OR: [
                            { deletedAt: { not: null } },
                            { restrictions: { some: { liftedAt: null } } },
                          ],
                        },
                      },
                    },
                  },
                },
                {
                  testDraftId: { not: null },
                  testDraft: {
                    is: {
                      test: {
                        is: {
                          OR: [
                            { deletedAt: { not: null } },
                            { lineage: { is: { restrictions: { some: { liftedAt: null } } } } },
                            {
                              topic: {
                                is: {
                                  OR: [
                                    { deletedAt: { not: null } },
                                    { restrictions: { some: { liftedAt: null } } },
                                  ],
                                },
                              },
                            },
                          ],
                        },
                      },
                    },
                  },
                },
                {
                  testVersionId: { not: null },
                  testVersion: {
                    is: {
                      test: {
                        is: {
                          OR: [
                            { deletedAt: { not: null } },
                            { lineage: { is: { restrictions: { some: { liftedAt: null } } } } },
                            {
                              topic: {
                                is: {
                                  OR: [
                                    { deletedAt: { not: null } },
                                    { restrictions: { some: { liftedAt: null } } },
                                  ],
                                },
                              },
                            },
                          ],
                        },
                      },
                    },
                  },
                },
                {
                  topicVersionId: { not: null },
                  topicVersion: {
                    is: {
                      topic: {
                        is: {
                          OR: [
                            { deletedAt: { not: null } },
                            { restrictions: { some: { liftedAt: null } } },
                          ],
                        },
                      },
                    },
                  },
                },
              ],
            },
            select: { id: true },
          })
        : null;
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
  return value === 'image/jpeg' || value === 'image/png' || value === 'image/webp';
}
