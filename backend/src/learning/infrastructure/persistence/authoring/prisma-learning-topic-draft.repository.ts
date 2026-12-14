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
} from '../../../application/ports/authoring/learning-topic-draft.repository.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { extractLearningMaterialAssetIds } from '../../../domain/documents/learning-material-document-assets';
import { isActiveTopicOwnedBy } from '../learning-topic-ownership';
import { assertOwnedReadyAssets, lockAssets } from '../learning-media-asset-locks';
import { isExactLearningTopicExerciseOrder } from '../../../domain/topics/learning-topic-exercise-order';
import { LEARNING_TOPIC_LIMITS } from '../../../domain/topics/learning-topic-limits';
import { lockActiveUser } from '@common/persistence/lock-active-user';

@Injectable()
export class PrismaLearningTopicDraftRepository implements LearningTopicDraftRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async saveOwnedDraft(input: SaveLearningTopicDraftInput): Promise<SavedLearningTopicDraft> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await lockActiveUser(tx, input.actorUserId))) {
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

      if (input.exerciseOrder !== undefined) {
        await reorderDraftExercises(tx, input.topicId, input.exerciseOrder);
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

// The requested order must name exactly the current draft exercises. Positions are first
// shifted past the exercise limit so the per-row updates never collide on the unique
// (topic, position) index.
async function reorderDraftExercises(
  tx: TransactionClient,
  topicId: string,
  exerciseOrder: readonly string[],
): Promise<void> {
  const currentExercises = await tx.learningTopicDraftExercise.findMany({
    where: { topicId },
    orderBy: [{ position: 'asc' }, { testId: 'asc' }],
    select: { testId: true },
  });
  const currentIds = currentExercises.map(({ testId }) => testId);
  if (!isExactLearningTopicExerciseOrder(currentIds, exerciseOrder)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_EXERCISE_ORDER);
  }
  const unchanged = exerciseOrder.every((testId, index) => testId === currentIds[index]);
  if (unchanged) return;

  await tx.learningTopicDraftExercise.updateMany({
    where: { topicId },
    data: { position: { increment: LEARNING_TOPIC_LIMITS.MAX_EXERCISES } },
  });
  await Promise.all(
    exerciseOrder.map((testId, position) =>
      tx.learningTopicDraftExercise.update({
        where: { topicId_testId: { topicId, testId } },
        data: { position },
      }),
    ),
  );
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
