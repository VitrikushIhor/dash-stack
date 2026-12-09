import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { Prisma } from '@prisma/client';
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
import { isExactLearningTopicExerciseOrder } from '../../domain/topics/learning-topic-exercise-order';
import { LEARNING_TOPIC_LIMITS } from '../../domain/topics/learning-topic-limits';

@Injectable()
export class PrismaLearningTopicDraftRepository implements LearningTopicDraftRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async saveOwnedDraft(input: SaveLearningTopicDraftInput): Promise<SavedLearningTopicDraft> {
    return this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "User"
        WHERE "id" = ${input.actorUserId} AND "deleted_at" IS NULL
        FOR UPDATE
      `;
      if (users.length === 0) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
      }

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
      if (topic === null || topic.deletedAt !== null || topic.ownerUserId !== input.actorUserId) {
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

      if (input.exerciseOrder !== undefined) {
        const currentExercises = await tx.learningTopicDraftExercise.findMany({
          where: { topicId: input.topicId },
          orderBy: [{ position: 'asc' }, { testId: 'asc' }],
          select: { testId: true },
        });
        const currentExerciseIds = currentExercises.map(({ testId }) => testId);
        if (!isExactLearningTopicExerciseOrder(currentExerciseIds, input.exerciseOrder)) {
          throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_EXERCISE_ORDER);
        }
        if (input.exerciseOrder.some((testId, index) => testId !== currentExerciseIds[index])) {
          await tx.learningTopicDraftExercise.updateMany({
            where: { topicId: input.topicId },
            data: { position: { increment: LEARNING_TOPIC_LIMITS.MAX_EXERCISES } },
          });
          await Promise.all(
            input.exerciseOrder.map((testId, position) =>
              tx.learningTopicDraftExercise.update({
                where: { topicId_testId: { topicId: input.topicId, testId } },
                data: { position },
              }),
            ),
          );
        }
      }

      const assetIds = extractLearningMaterialAssetIds(input.content.materials);
      const existingUses = await tx.learningMediaUse.findMany({
        where: { topicDraftId: input.topicId },
        select: { assetId: true },
      });
      const assetIdsToLock = [
        ...new Set([...assetIds, ...existingUses.map((use) => use.assetId)]),
      ].sort();
      if (assetIdsToLock.length > 0) {
        // Keep cleanup claims from racing the READY check and media-use replacement.
        await tx.$queryRaw`
          SELECT "id"
          FROM "learning_media_assets"
          WHERE "id" IN (${Prisma.join(assetIdsToLock)})
          ORDER BY "id"
          FOR UPDATE
        `;
      }

      if (assetIds.length > 0) {
        const ownedReadyAssets = await tx.learningAsset.findMany({
          where: {
            id: { in: assetIds },
            uploaderUserId: input.actorUserId,
            state: 'READY',
            deletionClaimedAt: null,
          },
          select: { id: true },
        });
        if (ownedReadyAssets.length !== assetIds.length) {
          throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
        }
      }

      await tx.learningMediaUse.deleteMany({ where: { topicDraftId: input.topicId } });
      if (assetIds.length > 0) {
        await tx.learningMediaUse.createMany({
          data: assetIds.map((assetId) => ({ assetId, topicDraftId: input.topicId })),
        });
      }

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
