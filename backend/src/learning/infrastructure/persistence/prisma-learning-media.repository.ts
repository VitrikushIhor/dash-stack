import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { ConflictException, UnauthorizedException } from '@common/exceptions/domain.exception';
import type {
  CreateUploadingLearningMediaInput,
  LearningMediaRepositoryPort,
} from '../../application/ports/learning-media.repository.port';
import type {
  LearningMediaAsset,
  LearningMediaMimeType,
} from '../../domain/topics/learning-media.types';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { LearningOperationTicketClaims } from '../../application/ports/learning-operation-ticket.port';
import type { LearningTopicMediaRepositoryPort } from '../../application/ports/learning-topic-media.repository.port';
import { canOpenLearningTopic } from '../../domain/policies/learning-topic-opening.policy';
import { parseLearningTopicOpeningReceiptOutcome } from './mappers/learning-receipt.persistence-mapper';
import { readLearningAuthoringReceipt } from './learning-authoring-receipt';

@Injectable()
export class PrismaLearningMediaRepository
  implements LearningMediaRepositoryPort, LearningTopicMediaRepositoryPort
{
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
        uploaderUserId: input.actorUserId,
        state: 'READY',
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

  async findReadableInOpenedTopic(input: {
    readonly topicId: string;
    readonly assetId: string;
    readonly claims: LearningOperationTicketClaims;
  }): Promise<LearningMediaAsset | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_topics"
        WHERE "id" = ${input.topicId}
        FOR UPDATE
      `;
      const topic = await tx.learningTopic.findUnique({
        where: { id: input.topicId },
        select: {
          ownerUserId: true,
          visibility: true,
          deletedAt: true,
          publishedAt: true,
          currentVersionId: true,
          restrictions: {
            where: { liftedAt: null },
            select: { caseId: true },
            take: 1,
          },
        },
      });
      const actorUserId =
        input.claims.principalKind === 'USER' ? input.claims.principalId : undefined;
      if (topic === null || !canOpenLearningTopic(topic, actorUserId)) return null;
      if (topic.restrictions.length > 0) return null;

      const receipt = await readLearningAuthoringReceipt(tx, input.claims);
      if (receipt === null) {
        throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
      }
      const { topicVersionId } = parseLearningTopicOpeningReceiptOutcome(receipt);
      const version = await tx.learningTopicVersion.findFirst({
        where: { id: topicVersionId, topicId: input.topicId },
        select: { id: true },
      });
      if (version === null) {
        throw new UnauthorizedException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
      }

      const asset = await tx.learningAsset.findFirst({
        where: {
          id: input.assetId,
          state: 'READY',
          deletionClaimedAt: null,
          mimeType: { in: ['image/jpeg', 'image/png', 'image/webp'] },
          uses: { some: { topicVersionId: version.id } },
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
      if (asset === null || !isLearningMediaMimeType(asset.mimeType)) return null;

      return {
        id: asset.id,
        storageKey: asset.storageKey,
        mimeType: asset.mimeType,
        byteSize: Number(asset.byteSize),
        width: asset.width,
        height: asset.height,
      };
    });
  }
}

function isLearningMediaMimeType(value: string): value is LearningMediaMimeType {
  return value === 'image/jpeg' || value === 'image/png' || value === 'image/webp';
}
