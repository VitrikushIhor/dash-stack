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
import type {
  BlockedLearningTestDeletionPort,
  DeleteBlockedLearningTestCommand,
  DeletedBlockedLearningTest,
} from '../../application/ports/blocked-learning-test-deletion.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';

const OPERATION_NAME = 'DELETE_BLOCKED_TEST';
const receiptSchema = z
  .object({ testId: z.string().min(1), deletedAt: z.string().datetime() })
  .strict();

@Injectable()
export class PrismaLearningBlockedTestDeletionRepository implements BlockedLearningTestDeletionPort {
  constructor(private readonly prisma: PrismaService) {}

  async deleteOwnedBlockedTest(
    input: DeleteBlockedLearningTestCommand,
  ): Promise<DeletedBlockedLearningTest> {
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', input.actorUserId),
      operationName: OPERATION_NAME,
      operationId: input.operationId,
    };
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ testId: input.testId }))
      .digest('hex');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const priorReceipt = await this.readReceipt(tx, receiptKey, payloadHash);
        if (priorReceipt !== null) return priorReceipt;

        const reference = await tx.learningTest.findUnique({
          where: { id: input.testId },
          select: { topicId: true, lineage: { select: { rootId: true } } },
        });
        if (reference === null)
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);

        await tx.$queryRaw`
          SELECT "id" FROM "learning_test_lineage"
          WHERE "id" = ${reference.lineage.rootId}
          FOR UPDATE
        `;
        if (reference.topicId !== null) {
          await tx.$queryRaw`
            SELECT "id" FROM "learning_topics"
            WHERE "id" = ${reference.topicId}
            FOR UPDATE
          `;
        }
        await tx.$queryRaw`
          SELECT "id" FROM "learning_tests"
          WHERE "id" = ${input.testId}
          FOR UPDATE
        `;

        const concurrentReceipt = await this.readReceipt(tx, receiptKey, payloadHash);
        if (concurrentReceipt !== null) return concurrentReceipt;

        const test = await tx.learningTest.findUnique({
          where: { id: input.testId },
          select: {
            id: true,
            ownerUserId: true,
            deletedAt: true,
            topicId: true,
            lineageId: true,
            lineage: { select: { rootId: true } },
          },
        });
        if (test === null || test.deletedAt !== null || test.ownerUserId !== input.actorUserId) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (
          test.topicId !== reference.topicId ||
          test.lineage.rootId !== reference.lineage.rootId
        ) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
        }

        const [testRestriction, topic, topicRestriction] = await Promise.all([
          tx.learningTestRestriction.findFirst({
            where: { lineageId: test.lineageId, liftedAt: null },
            select: { caseId: true },
          }),
          test.topicId === null
            ? Promise.resolve(null)
            : tx.learningTopic.findUnique({
                where: { id: test.topicId },
                select: { ownerUserId: true, currentVersionId: true, deletedAt: true },
              }),
          test.topicId === null
            ? Promise.resolve(null)
            : tx.learningTopicRestriction.findFirst({
                where: { topicId: test.topicId, liftedAt: null },
                select: { caseId: true },
              }),
        ]);
        if (test.topicId !== null && topic === null) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
        }
        if (topic !== null && topic.ownerUserId !== input.actorUserId) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (testRestriction === null && topicRestriction === null) {
          throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_NOT_RESTRICTED);
        }

        const currentPublishedExercise =
          topic?.currentVersionId === null || topic?.currentVersionId === undefined
            ? null
            : await tx.learningTopicVersionExercise.findUnique({
                where: {
                  topicVersionId_testId: {
                    topicVersionId: topic.currentVersionId,
                    testId: test.id,
                  },
                },
                select: { testId: true },
              });
        if (currentPublishedExercise !== null) {
          throw new ConflictException(LEARNING_ERRORS.TOPIC_EXERCISE_PUBLICATION_STATE_CHANGED);
        }

        if (test.topicId !== null) {
          const topicId = test.topicId;
          const draftMembership = await tx.learningTopicDraftExercise.findUnique({
            where: { topicId_testId: { topicId, testId: test.id } },
            select: { position: true },
          });
          if (draftMembership !== null) {
            await tx.learningTopicDraftExercise.delete({
              where: { topicId_testId: { topicId, testId: test.id } },
            });
            const remainingExercises = await tx.learningTopicDraftExercise.findMany({
              where: { topicId },
              orderBy: [{ position: 'asc' }, { testId: 'asc' }],
              select: { testId: true, position: true },
            });
            await tx.learningTopicDraftExercise.updateMany({
              where: { topicId },
              data: { position: { increment: 50 } },
            });
            await Promise.all(
              remainingExercises.map((exercise, position) =>
                tx.learningTopicDraftExercise.update({
                  where: { topicId_testId: { topicId, testId: exercise.testId } },
                  data: { position },
                }),
              ),
            );
            await tx.learningTopicDraft.update({
              where: { topicId },
              data: { revision: { increment: 1 } },
            });
          }
        }

        const deletedAt = new Date();
        await tx.learningTest.update({
          where: { id: test.id },
          data: { deletedAt, accessRevision: { increment: 1 }, updatedAt: deletedAt },
        });
        const outcome = { testId: test.id, deletedAt: deletedAt.toISOString() };
        await tx.learningReceipt.create({
          data: {
            ...receiptKey,
            payloadHash,
            outcome,
            createdAt: deletedAt,
            expiresAt: new Date(deletedAt.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          },
        });
        return { testId: outcome.testId, deletedAt };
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
      return this.parseReceipt(receipt.outcome);
    }
  }

  private async readReceipt(
    tx: Prisma.TransactionClient,
    receiptKey: { principalKey: string; operationName: string; operationId: string },
    payloadHash: string,
  ): Promise<DeletedBlockedLearningTest | null> {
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

  private parseReceipt(value: Prisma.JsonValue): DeletedBlockedLearningTest {
    const parsed = receiptSchema.safeParse(value);
    if (!parsed.success) throw new Error('Stored blocked-test deletion receipt is invalid');
    return { testId: parsed.data.testId, deletedAt: new Date(parsed.data.deletedAt) };
  }
}
