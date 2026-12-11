import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type {
  LearningTopicDraftRepositoryPort,
  SaveLearningTopicDraftInput,
  SavedLearningTopicDraft,
} from '../../application/ports/learning-topic-draft.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { extractLearningMaterialAssetIds } from '../../domain/documents/learning-material-document-assets';
import { LEARNING_MEDIA_STATE } from '../../domain/topics/learning-media.types';
import { isActiveTopicOwnedBy } from './learning-topic-ownership';

@Injectable()
export class PrismaLearningTopicDraftRepository implements LearningTopicDraftRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async saveOwnedDraft(input: SaveLearningTopicDraftInput): Promise<SavedLearningTopicDraft> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_topics"
        WHERE "id" = ${input.topicId}
        FOR UPDATE
      `;

      const topic = await tx.learningTopic.findUnique({
        where: { id: input.topicId },
        select: { ownerUserId: true, deletedAt: true },
      });
      if (!isActiveTopicOwnedBy(topic, input.actorUserId)) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
      }

      const restriction = await tx.learningTopicRestriction.findFirst({
        where: { topicId: input.topicId, liftedAt: null },
        select: { caseId: true },
      });
      if (restriction !== null) {
        throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
      }

      const draft = await tx.learningTopicDraft.findUnique({
        where: { topicId: input.topicId },
        select: { revision: true },
      });
      if (draft === null) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
      }
      if (draft.revision !== input.expectedRevision) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
      }

      await syncDraftMediaUses(tx, input);

      const saved = await tx.learningTopicDraft.update({
        where: { topicId: input.topicId },
        data: {
          title: input.content.title,
          description: input.content.description,
          englishLevel: input.content.englishLevel,
          schemaVersion: input.content.schemaVersion,
          materials: input.content.materials,
          revision: { increment: 1 },
        },
        select: { revision: true },
      });
      await tx.learningTopic.update({
        where: { id: input.topicId },
        data: { updatedAt: new Date() },
      });

      return { topicId: input.topicId, revision: saved.revision };
    });
  }
}

type TransactionClient = Prisma.TransactionClient;

// Locks every asset the draft references now or referenced before, in id order,
// so concurrent saves cannot interleave and media cleanup claims cannot race the
// READY check and media-use replacement.
async function lockAssets(tx: TransactionClient, assetIds: readonly string[]): Promise<void> {
  if (assetIds.length === 0) return;
  await tx.$queryRaw`
    SELECT "id"
    FROM "learning_media_assets"
    WHERE "id" IN (${Prisma.join([...assetIds])})
    ORDER BY "id"
    FOR UPDATE
  `;
}

async function assertOwnedReadyAssets(
  tx: TransactionClient,
  assetIds: readonly string[],
  actorUserId: string,
): Promise<void> {
  if (assetIds.length === 0) return;
  const ownedReadyAssets = await tx.learningAsset.findMany({
    where: {
      id: { in: [...assetIds] },
      uploaderUserId: actorUserId,
      state: LEARNING_MEDIA_STATE.READY,
      deletionClaimedAt: null,
    },
    select: { id: true },
  });
  if (ownedReadyAssets.length !== assetIds.length) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
  }
}

async function syncDraftMediaUses(
  tx: TransactionClient,
  input: SaveLearningTopicDraftInput,
): Promise<void> {
  const assetIds = extractLearningMaterialAssetIds(input.content.materials);
  const existingUses = await tx.learningMediaUse.findMany({
    where: { topicDraftId: input.topicId },
    select: { assetId: true },
  });
  const previousAssetIds = existingUses.map((use) => use.assetId);
  await lockAssets(
    tx,
    [...new Set([...assetIds, ...previousAssetIds])].sort((left, right) =>
      left.localeCompare(right),
    ),
  );
  await assertOwnedReadyAssets(tx, assetIds, input.actorUserId);

  await tx.learningMediaUse.deleteMany({ where: { topicDraftId: input.topicId } });
  if (assetIds.length > 0) {
    await tx.learningMediaUse.createMany({
      data: assetIds.map((assetId) => ({ assetId, topicDraftId: input.topicId })),
    });
  }
}
