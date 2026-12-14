import type { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import {
  type LearningTestDraftRepositoryPort,
  type SavedLearningTestDraft,
  type SaveLearningTestDraftInput,
} from '../../../application/ports/authoring/learning-test-draft.repository.port';
import { PrismaService } from 'nestjs-prisma';
import { toPersistedQuestionConfiguration } from '../mappers/learning-question-configuration.persistence-mapper';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { lockActiveUser } from '@common/persistence/lock-active-user';

@Injectable()
export class PrismaLearningTestDraftRepository implements LearningTestDraftRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async saveOwnedDraft(input: SaveLearningTestDraftInput): Promise<SavedLearningTestDraft> {
    const { testId, actorUserId, expectedRevision } = input;

    return this.prisma.$transaction(async (tx) => {
      if (!(await lockActiveUser(tx, actorUserId))) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      const reference = await tx.learningTest.findUnique({
        where: { id: testId },
        select: {
          topicId: true,
          lineage: {
            select: { rootId: true },
          },
        },
      });

      if (!reference) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_test_lineage"
        WHERE "id" = ${reference.lineage.rootId}
        FOR UPDATE
            `;

      if (reference.topicId !== null) {
        await tx.$queryRaw`
        SELECT "id"
        FROM "learning_topics"
        WHERE "id" = ${reference.topicId}
        FOR UPDATE
            `;
      }

      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_tests"
        WHERE "id" = ${testId}
        FOR UPDATE
        `;

      const current = await tx.learningTest.findUnique({
        where: { id: testId },
        select: {
          ownerUserId: true,
          deletedAt: true,
          topicId: true,
          lineageId: true,
          lineage: {
            select: { rootId: true },
          },
          draft: {
            select: { revision: true },
          },
        },
      });

      if (!current || current.deletedAt !== null) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      if (current.ownerUserId !== actorUserId) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      if (
        current.topicId !== reference.topicId ||
        current.lineage.rootId !== reference.lineage.rootId
      ) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
      }

      if (current.draft === null) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      const restriction = await tx.learningTestRestriction.findFirst({
        where: {
          lineageId: current.lineageId,
          liftedAt: null,
        },
        select: { caseId: true },
      });

      if (restriction !== null) {
        throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
      }

      if (current.topicId !== null) {
        await assertOwnedUnrestrictedTopic(tx, current.topicId, actorUserId);
      }

      if (current.draft.revision !== expectedRevision) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_REVISION_CONFLICT);
      }

      const saved = await tx.learningTestDraft.update({
        where: { testId },
        data: {
          title: input.content.title,
          description: input.content.description,
          schemaVersion: input.content.schemaVersion,
          revision: { increment: 1 },
        },
        select: {
          testId: true,
          revision: true,
        },
      });

      await tx.learningTestDraftQuestion.deleteMany({
        where: { testId },
      });

      await tx.learningTestDraftGroup.deleteMany({
        where: { testId },
      });

      if (input.content.groups.length > 0) {
        await tx.learningTestDraftGroup.createMany({
          data: input.content.groups.map((group, position) => ({
            testId,
            groupKey: group.groupId,
            position,
            title: group.title,
            instruction: group.instruction,
            material: group.material,
          })),
        });
      }

      const questions = input.content.groups.flatMap((group) =>
        group.questions.map((question, position) => ({
          testId,
          questionKey: question.questionId,
          groupKey: group.groupId,
          position,
          kind: question.kind,
          prompt: question.prompt,
          configuration: toPersistedQuestionConfiguration(question),
          solution: question.solution,
          explanation: question.explanation,
        })),
      );

      if (questions.length > 0) {
        await tx.learningTestDraftQuestion.createMany({
          data: questions,
        });
      }

      if (current.topicId !== null) {
        const updatedTopic = await tx.learningTopicDraft.updateMany({
          where: { topicId: current.topicId },
          data: { revision: { increment: 1 } },
        });

        if (updatedTopic.count !== 1) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
        }
      }

      return saved;
    });
  }
}

async function assertOwnedUnrestrictedTopic(
  tx: Prisma.TransactionClient,
  topicId: string,
  actorUserId: string,
): Promise<void> {
  const topic = await tx.learningTopic.findUnique({
    where: { id: topicId },
    select: { ownerUserId: true, deletedAt: true },
  });
  if (topic === null || topic.deletedAt !== null || topic.ownerUserId !== actorUserId) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
  }
  const topicRestriction = await tx.learningTopicRestriction.findFirst({
    where: { topicId, liftedAt: null },
    select: { caseId: true },
  });
  if (topicRestriction !== null) {
    throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
  }
}
