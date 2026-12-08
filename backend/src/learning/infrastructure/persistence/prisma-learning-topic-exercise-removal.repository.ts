import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL,
  type RemoveLearningTopicExerciseCommand,
} from '../../application/commands/remove-learning-topic-exercise.command';
import type { RestoreLearningTopicExerciseCommand } from '../../application/commands/restore-learning-topic-exercise.command';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT,
  type LearningTopicExerciseRemovalRepositoryPort,
  type RemovedLearningTopicExercise,
  type RestoredLearningTopicExercise,
} from '../../application/ports/learning-topic-exercise-removal.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { LEARNING_TOPIC_LIMITS } from '../../domain/topics/learning-topic-limits';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';

const OPERATION_NAME = 'REMOVE_TOPIC_EXERCISE';
const RESTORE_OPERATION_NAME = 'RESTORE_TOPIC_EXERCISE';
const removalReceiptSchema = z
  .object({
    topicId: z.string().min(1),
    testId: z.string().min(1),
    revision: z.number().int().nonnegative(),
    result: z.enum([
      LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT,
      LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE,
      LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.DELETED,
    ]),
  })
  .strict();
const restorationReceiptSchema = z
  .object({
    topicId: z.string().min(1),
    testId: z.string().min(1),
    revision: z.number().int().nonnegative(),
  })
  .strict();

@Injectable()
export class PrismaLearningTopicExerciseRemovalRepository implements LearningTopicExerciseRemovalRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async removeFromOwnedTopic(
    input: RemoveLearningTopicExerciseCommand,
  ): Promise<RemovedLearningTopicExercise> {
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', input.actorUserId),
      operationName: OPERATION_NAME,
      operationId: input.operationId,
    };
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          topicId: input.topicId,
          testId: input.testId,
          expectedRevision: input.expectedRevision,
          choice: input.choice,
        }),
      )
      .digest('hex');

    try {
      return await this.prisma.$transaction((tx) =>
        this.removeWithinTransaction(tx, input, receiptKey, payloadHash),
      );
    } catch (error: unknown) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }
      const receipt = await this.prisma.learningReceipt.findUnique({
        where: { principalKey_operationName_operationId: receiptKey },
        select: { payloadHash: true, expiresAt: true, outcome: true },
      });
      if (receipt === null) throw error;
      if (receipt.payloadHash !== payloadHash) {
        throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
      }
      if (receipt.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
      }
      return this.parseReceipt(receipt.outcome);
    }
  }

  async restoreToOwnedTopic(
    input: RestoreLearningTopicExerciseCommand,
  ): Promise<RestoredLearningTopicExercise> {
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', input.actorUserId),
      operationName: RESTORE_OPERATION_NAME,
      operationId: input.operationId,
    };
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          topicId: input.topicId,
          testId: input.testId,
          expectedRevision: input.expectedRevision,
        }),
      )
      .digest('hex');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const priorReceipt = await this.readRestorationReceipt(tx, receiptKey, payloadHash);
        if (priorReceipt !== null) return priorReceipt;

        const reference = await tx.learningTest.findUnique({
          where: { id: input.testId },
          select: { lineage: { select: { rootId: true } } },
        });
        if (reference === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        await tx.$queryRaw`
          SELECT "id" FROM "learning_test_lineage"
          WHERE "id" = ${reference.lineage.rootId}
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id" FROM "learning_topics"
          WHERE "id" = ${input.topicId}
          FOR UPDATE
        `;
        const concurrentReceipt = await this.readRestorationReceipt(tx, receiptKey, payloadHash);
        if (concurrentReceipt !== null) return concurrentReceipt;

        const topic = await tx.learningTopic.findUnique({
          where: { id: input.topicId },
          select: {
            ownerUserId: true,
            deletedAt: true,
            currentVersionId: true,
            draft: { select: { revision: true } },
          },
        });
        if (
          topic === null ||
          topic.deletedAt !== null ||
          topic.ownerUserId !== input.actorUserId ||
          topic.draft === null
        ) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
        }
        const topicRestriction = await tx.learningTopicRestriction.findFirst({
          where: { topicId: input.topicId, liftedAt: null },
          select: { caseId: true },
        });
        if (topicRestriction !== null) {
          throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
        }
        if (topic.draft.revision !== input.expectedRevision) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
        }

        await tx.$queryRaw`SELECT "id" FROM "learning_tests" WHERE "id" = ${input.testId} FOR UPDATE`;
        const test = await tx.learningTest.findUnique({
          where: { id: input.testId },
          select: {
            ownerUserId: true,
            topicId: true,
            deletedAt: true,
            lineage: { select: { rootId: true } },
          },
        });
        if (
          test === null ||
          test.deletedAt !== null ||
          test.ownerUserId !== input.actorUserId ||
          test.topicId !== input.topicId ||
          test.lineage.rootId !== reference.lineage.rootId
        ) {
          throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        }
        const exerciseRestriction = await tx.learningTestRestriction.findFirst({
          where: { lineageId: test.lineage.rootId, liftedAt: null },
          select: { caseId: true },
        });
        if (exerciseRestriction !== null) {
          throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
        }
        const publishedMembership =
          topic.currentVersionId === null
            ? null
            : await tx.learningTopicVersionExercise.findUnique({
                where: {
                  topicVersionId_testId: {
                    topicVersionId: topic.currentVersionId,
                    testId: input.testId,
                  },
                },
                select: { testId: true },
              });
        if (publishedMembership === null) {
          throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        }

        const existing = await tx.learningTopicDraftExercise.findUnique({
          where: { topicId_testId: { topicId: input.topicId, testId: input.testId } },
          select: { testId: true },
        });
        if (existing !== null) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
        }
        const exercises = await tx.learningTopicDraftExercise.findMany({
          where: { topicId: input.topicId },
          select: { position: true },
        });
        if (exercises.length >= LEARNING_TOPIC_LIMITS.MAX_EXERCISES) {
          throw new ConflictException(LEARNING_ERRORS.TOPIC_EXERCISES_LIMIT_EXCEEDED);
        }
        const position =
          exercises.reduce((maximum, exercise) => Math.max(maximum, exercise.position), -1) + 1;
        await tx.learningTopicDraftExercise.create({
          data: { topicId: input.topicId, testId: input.testId, position },
        });
        const updatedDraft = await tx.learningTopicDraft.update({
          where: { topicId: input.topicId },
          data: { revision: { increment: 1 } },
          select: { revision: true },
        });
        const outcome: RestoredLearningTopicExercise = {
          topicId: input.topicId,
          testId: input.testId,
          revision: updatedDraft.revision,
        };
        const now = new Date();
        await tx.learningReceipt.create({
          data: {
            ...receiptKey,
            payloadHash,
            outcome,
            createdAt: now,
            expiresAt: new Date(now.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          },
        });
        return outcome;
      });
    } catch (error: unknown) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }
      const receipt = await this.prisma.learningReceipt.findUnique({
        where: { principalKey_operationName_operationId: receiptKey },
        select: { payloadHash: true, expiresAt: true, outcome: true },
      });
      if (receipt === null) throw error;
      if (receipt.payloadHash !== payloadHash) {
        throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
      }
      if (receipt.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
      }
      const parsed = restorationReceiptSchema.safeParse(receipt.outcome);
      if (!parsed.success) throw new Error('Stored topic exercise restoration receipt is invalid');
      return parsed.data;
    }
  }

  private async readRestorationReceipt(
    tx: Prisma.TransactionClient,
    receiptKey: { principalKey: string; operationName: string; operationId: string },
    payloadHash: string,
  ): Promise<RestoredLearningTopicExercise | null> {
    const receipt = await tx.learningReceipt.findUnique({
      where: { principalKey_operationName_operationId: receiptKey },
      select: { payloadHash: true, expiresAt: true, outcome: true },
    });
    if (receipt === null) return null;
    if (receipt.payloadHash !== payloadHash) {
      throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
    }
    if (receipt.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
    }
    const parsed = restorationReceiptSchema.safeParse(receipt.outcome);
    if (!parsed.success) throw new Error('Stored topic exercise restoration receipt is invalid');
    return parsed.data;
  }

  private async removeWithinTransaction(
    tx: Prisma.TransactionClient,
    input: RemoveLearningTopicExerciseCommand,
    receiptKey: { principalKey: string; operationName: string; operationId: string },
    payloadHash: string,
  ): Promise<RemovedLearningTopicExercise> {
    const priorReceipt = await this.readReceipt(tx, receiptKey, payloadHash);
    if (priorReceipt !== null) return priorReceipt;

    const reference = await tx.learningTest.findUnique({
      where: { id: input.testId },
      select: { lineage: { select: { rootId: true } } },
    });
    if (reference === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    await tx.$queryRaw`
      SELECT "id" FROM "learning_test_lineage"
      WHERE "id" = ${reference.lineage.rootId}
      FOR UPDATE
    `;
    await tx.$queryRaw`
      SELECT "id" FROM "learning_topics"
      WHERE "id" = ${input.topicId}
      FOR UPDATE
    `;
    const concurrentReceipt = await this.readReceipt(tx, receiptKey, payloadHash);
    if (concurrentReceipt !== null) return concurrentReceipt;

    const topic = await tx.learningTopic.findUnique({
      where: { id: input.topicId },
      select: {
        ownerUserId: true,
        deletedAt: true,
        currentVersionId: true,
        draft: { select: { revision: true } },
      },
    });
    if (
      topic === null ||
      topic.deletedAt !== null ||
      topic.ownerUserId !== input.actorUserId ||
      topic.draft === null
    ) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }
    const topicRestriction = await tx.learningTopicRestriction.findFirst({
      where: { topicId: input.topicId, liftedAt: null },
      select: { caseId: true },
    });
    if (topicRestriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    }

    await tx.$queryRaw`SELECT "id" FROM "learning_tests" WHERE "id" = ${input.testId} FOR UPDATE`;
    const test = await tx.learningTest.findUnique({
      where: { id: input.testId },
      select: {
        ownerUserId: true,
        topicId: true,
        lineageId: true,
        deletedAt: true,
        lineage: { select: { rootId: true } },
      },
    });
    if (
      test === null ||
      test.deletedAt !== null ||
      test.ownerUserId !== input.actorUserId ||
      test.topicId !== input.topicId ||
      test.lineage.rootId !== reference.lineage.rootId
    ) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    if (topic.draft.revision !== input.expectedRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }

    const membership = await tx.learningTopicDraftExercise.findUnique({
      where: { topicId_testId: { topicId: input.topicId, testId: input.testId } },
      select: { position: true },
    });
    if (membership === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);

    const appearedInPublication =
      topic.currentVersionId !== null &&
      (await tx.learningTopicVersionExercise.findUnique({
        where: {
          topicVersionId_testId: {
            topicVersionId: topic.currentVersionId,
            testId: input.testId,
          },
        },
        select: { testId: true },
      })) !== null;
    if (appearedInPublication && input.choice === LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE) {
      throw new ConflictException(LEARNING_ERRORS.TOPIC_EXERCISE_PUBLICATION_STATE_CHANGED);
    }

    await tx.learningTopicDraftExercise.delete({
      where: { topicId_testId: { topicId: input.topicId, testId: input.testId } },
    });
    const remaining = await tx.learningTopicDraftExercise.findMany({
      where: { topicId: input.topicId },
      orderBy: [{ position: 'asc' }, { testId: 'asc' }],
      select: { testId: true, position: true },
    });
    await tx.learningTopicDraftExercise.updateMany({
      where: { topicId: input.topicId },
      data: { position: { increment: 50 } },
    });
    await Promise.all(
      remaining.map((exercise, position) =>
        tx.learningTopicDraftExercise.update({
          where: { topicId_testId: { topicId: input.topicId, testId: exercise.testId } },
          data: { position },
        }),
      ),
    );

    let result: RemovedLearningTopicExercise['result'];
    if (appearedInPublication) {
      result = LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT;
    } else if (input.choice === LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE) {
      await tx.learningTest.update({
        where: { id: input.testId },
        data: {
          topicId: null,
          visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
          accessRevision: { increment: 1 },
          deletedAt: new Date(),
          updatedAt: new Date(),
        },
      });
      result = LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.DELETED;
    } else {
      await tx.learningTest.update({
        where: { id: input.testId },
        data: {
          topicId: null,
          visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
          accessRevision: { increment: 1 },
          updatedAt: new Date(),
        },
      });
      result = LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE;
    }

    const updatedDraft = await tx.learningTopicDraft.update({
      where: { topicId: input.topicId },
      data: { revision: { increment: 1 } },
      select: { revision: true },
    });
    const outcome: RemovedLearningTopicExercise = {
      topicId: input.topicId,
      testId: input.testId,
      revision: updatedDraft.revision,
      result,
    };
    const now = new Date();
    await tx.learningReceipt.create({
      data: {
        ...receiptKey,
        payloadHash,
        outcome,
        createdAt: now,
        expiresAt: new Date(now.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
      },
    });
    return outcome;
  }

  private parseReceipt(value: Prisma.JsonValue): RemovedLearningTopicExercise {
    const parsed = removalReceiptSchema.safeParse(value);
    if (!parsed.success) {
      throw new Error('Stored topic exercise removal receipt is invalid');
    }
    return parsed.data;
  }

  private async readReceipt(
    tx: Prisma.TransactionClient,
    receiptKey: { principalKey: string; operationName: string; operationId: string },
    payloadHash: string,
  ): Promise<RemovedLearningTopicExercise | null> {
    const receipt = await tx.learningReceipt.findUnique({
      where: { principalKey_operationName_operationId: receiptKey },
      select: { payloadHash: true, expiresAt: true, outcome: true },
    });
    if (receipt === null) return null;
    if (receipt.payloadHash !== payloadHash) {
      throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
    }
    if (receipt.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
    }
    return this.parseReceipt(receipt.outcome);
  }
}
