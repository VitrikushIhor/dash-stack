import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { lockActiveUser } from '@common/persistence/lock-active-user';
import type { LearningModerationMediaLookup } from '../../../application/commands/content-moderation/get-learning-media-for-moderation.command';
import type {
  CreateUploadingLearningMediaInput,
  LearningMediaRepositoryPort,
} from '../../../application/ports/media/learning-media.repository.port';
import {
  LEARNING_MEDIA_STATE,
  type LearningMediaAsset,
  isLearningMediaMimeType,
} from '../../../domain/topics/learning-media.types';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  LEARNING_OPERATION_PRINCIPAL_KIND,
  type LearningOperationTicketClaims,
} from '../../../application/ports/learning-operation-ticket.port';
import type { LearningTopicMediaRepositoryPort } from '../../../application/ports/media/learning-topic-media.repository.port';
import { canOpenLearningTopic } from '../../../domain/policies/learning-topic-opening.policy';
import { parseLearningTopicOpeningReceiptOutcome } from '../mappers/learning-receipt.persistence-mapper';
import { readLearningAuthoringReceipt } from '../learning-authoring-receipt';

const UNAVAILABLE_TOPIC = {
  OR: [{ deletedAt: { not: null } }, { restrictions: { some: { liftedAt: null } } }],
} satisfies Prisma.LearningTopicWhereInput;

const AVAILABLE_TOPIC = {
  deletedAt: null,
  restrictions: { none: { liftedAt: null } },
} satisfies Prisma.LearningTopicWhereInput;

const UNAVAILABLE_TEST = {
  OR: [
    { deletedAt: { not: null } },
    { lineage: { is: { restrictions: { some: { liftedAt: null } } } } },
    { topic: { is: UNAVAILABLE_TOPIC } },
  ],
} satisfies Prisma.LearningTestWhereInput;

const UNAVAILABLE_USES = [
  { topicDraft: { is: { topic: { is: UNAVAILABLE_TOPIC } } } },
  { topicVersion: { is: { topic: { is: UNAVAILABLE_TOPIC } } } },
  { testDraft: { is: { test: { is: UNAVAILABLE_TEST } } } },
  { testVersion: { is: { test: { is: UNAVAILABLE_TEST } } } },
] satisfies Prisma.LearningMediaUseWhereInput[];

// A draft the actor owns and may still edit: its images stay readable even when another
// author uploaded them, as happens for an exercise copied from a public topic.
function ownedEditableUses(actorUserId: string): Prisma.LearningMediaUseWhereInput[] {
  return [
    {
      testDraft: {
        is: {
          test: {
            is: {
              ownerUserId: actorUserId,
              deletedAt: null,
              lineage: { is: { restrictions: { none: { liftedAt: null } } } },
              OR: [{ topicId: null }, { topic: { is: AVAILABLE_TOPIC } }],
            },
          },
        },
      },
    },
    { topicDraft: { is: { topic: { is: { ownerUserId: actorUserId, ...AVAILABLE_TOPIC } } } } },
  ];
}

const READABLE_ASSET_SELECT = {
  id: true,
  storageKey: true,
  mimeType: true,
  byteSize: true,
  width: true,
  height: true,
} satisfies Prisma.LearningAssetSelect;

type ReadableAssetRow = Prisma.LearningAssetGetPayload<{ select: typeof READABLE_ASSET_SELECT }>;

function toReadableAsset(asset: ReadableAssetRow): LearningMediaAsset | null {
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

function ticketUserId(claims: LearningOperationTicketClaims): string | undefined {
  return claims.principalKind === LEARNING_OPERATION_PRINCIPAL_KIND.USER
    ? claims.principalId
    : undefined;
}

// Media is served only from the topic version the ticket's opening receipt pinned.
async function readOpenedTopicVersionId(
  tx: Prisma.TransactionClient,
  topicId: string,
  claims: LearningOperationTicketClaims,
): Promise<string> {
  const receipt = await readLearningAuthoringReceipt(tx, claims);
  if (receipt === null) {
    throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
  }
  const { topicVersionId } = parseLearningTopicOpeningReceiptOutcome(receipt);
  const version = await tx.learningTopicVersion.findFirst({
    where: { id: topicVersionId, topicId },
    select: { id: true },
  });
  if (version === null) {
    throw new UnauthorizedException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
  }
  return version.id;
}

@Injectable()
export class PrismaLearningMediaRepository
  implements LearningMediaRepositoryPort, LearningTopicMediaRepositoryPort
{
  constructor(private readonly prisma: PrismaService) {}

  async createUploading(input: CreateUploadingLearningMediaInput): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (!(await lockActiveUser(tx, input.uploaderUserId))) {
        throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
      }
      await tx.learningAsset.create({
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
        state: LEARNING_MEDIA_STATE.READY,
        deletionClaimedAt: null,
      },
      select: { ...READABLE_ASSET_SELECT, uploaderUserId: true },
    });
    if (asset === null) return null;
    if (!(await this.canRead(asset.uploaderUserId, input))) return null;

    return toReadableAsset(asset);
  }

  async findReadableForModeration(
    lookup: LearningModerationMediaLookup,
  ): Promise<LearningMediaAsset | null> {
    const asset = await this.prisma.learningAsset.findFirst({
      where: {
        id: lookup.assetId,
        state: LEARNING_MEDIA_STATE.READY,
        deletionClaimedAt: null,
        uses: {
          some: {
            topicVersion: {
              is: { topicId: lookup.topicId, versionNumber: lookup.versionNumber },
            },
          },
        },
      },
      select: READABLE_ASSET_SELECT,
    });
    return asset === null ? null : toReadableAsset(asset);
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
        FOR SHARE
      `;
      const topic = await tx.learningTopic.findUnique({
        where: { id: input.topicId },
        select: {
          ownerUserId: true,
          visibility: true,
          deletedAt: true,
          publishedAt: true,
          currentVersionId: true,
          restrictions: { where: { liftedAt: null }, select: { caseId: true }, take: 1 },
        },
      });
      if (topic === null || topic.restrictions.length > 0) return null;
      if (!canOpenLearningTopic(topic, ticketUserId(input.claims))) return null;

      const topicVersionId = await readOpenedTopicVersionId(tx, input.topicId, input.claims);
      const asset = await tx.learningAsset.findFirst({
        where: {
          id: input.assetId,
          state: LEARNING_MEDIA_STATE.READY,
          deletionClaimedAt: null,
          uses: { some: { topicVersionId } },
        },
        select: READABLE_ASSET_SELECT,
      });
      return asset === null ? null : toReadableAsset(asset);
    });
  }

  private async canRead(
    uploaderUserId: string,
    input: { readonly assetId: string; readonly actorUserId: string },
  ): Promise<boolean> {
    if (await this.hasUse(input.assetId, ownedEditableUses(input.actorUserId))) return true;
    if (uploaderUserId !== input.actorUserId) return false;
    return !(await this.hasUse(input.assetId, UNAVAILABLE_USES));
  }

  private async hasUse(
    assetId: string,
    uses: Prisma.LearningMediaUseWhereInput[],
  ): Promise<boolean> {
    const use = await this.prisma.learningMediaUse.findFirst({
      where: { assetId, OR: uses },
      select: { id: true },
    });
    return use !== null;
  }
}
