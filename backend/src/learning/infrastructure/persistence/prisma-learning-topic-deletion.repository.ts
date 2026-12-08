import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  ConflictException,
  InternalErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import {
  LEARNING_TOPIC_DELETION_CHOICE,
  type DeleteLearningTopicCommand,
} from '../../application/commands/delete-learning-topic.command';
import type {
  DeletedLearningTopic,
  LearningTopicDeletionPort,
} from '../../application/ports/learning-topic-deletion.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';

const OPERATION_NAME = 'DELETE_TOPIC';
const receiptSchema = z
  .object({
    topicId: z.string().min(1),
    deletedAt: z.string().datetime(),
    detachedExerciseCount: z.number().int().nonnegative(),
    deletedExerciseCount: z.number().int().nonnegative(),
  })
  .strict();

type TopicSnapshot = {
  readonly ownerUserId: string | null;
  readonly topicId: string;
  readonly deletedAt: Date | null;
  readonly currentVersionId: string | null;
  readonly accessRevision: number;
  readonly draftRevision: number | null;
  readonly testIds: readonly string[];
  readonly tests: readonly {
    readonly id: string;
    readonly ownerUserId: string | null;
    readonly topicId: string | null;
    readonly deletedAt: Date | null;
    readonly lineageId: string;
    readonly rootId: string;
  }[];
};

@Injectable()
export class PrismaLearningTopicDeletionRepository implements LearningTopicDeletionPort {
  constructor(private readonly prisma: PrismaService) {}

  async deleteOwnedTopic(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic> {
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', command.actorUserId),
      operationName: OPERATION_NAME,
      operationId: command.operationId,
    };
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          topicId: command.topicId,
          expectedRevision: command.expectedRevision,
          choice: command.choice,
        }),
      )
      .digest('hex');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const receipt = await this.readReceipt(tx, receiptKey, payloadHash);
        if (receipt !== null) return receipt;

        const initial = await this.readSnapshot(tx, command.topicId);
        this.assertOwnedTopic(initial, command.actorUserId);
        if (initial.draftRevision !== command.expectedRevision) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
        }

        const rootIds = [...new Set(initial.tests.map((test) => test.rootId))].sort();
        if (rootIds.length > 0) {
          const lockedRoots = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "learning_test_lineage"
            WHERE "id" IN (${Prisma.join(rootIds)})
            ORDER BY "id"
            FOR UPDATE
          `;
          if (lockedRoots.length !== rootIds.length) {
            throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
          }
        }

        await tx.$queryRaw`
          SELECT "id" FROM "learning_topics"
          WHERE "id" = ${command.topicId}
          FOR UPDATE
        `;
        if (initial.testIds.length > 0) {
          const testIds = [...initial.testIds].sort();
          const lockedTests = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "learning_tests"
            WHERE "id" IN (${Prisma.join(testIds)})
            ORDER BY "id"
            FOR UPDATE
          `;
          if (lockedTests.length !== testIds.length) {
            throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
          }
        }

        const concurrentReceipt = await this.readReceipt(tx, receiptKey, payloadHash);
        if (concurrentReceipt !== null) return concurrentReceipt;
        const current = await this.readSnapshot(tx, command.topicId);
        this.assertOwnedTopic(current, command.actorUserId);
        if (
          current.draftRevision !== command.expectedRevision ||
          this.snapshotKey(current) !== this.snapshotKey(initial)
        ) {
          throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
        }

        const now = new Date();
        if (command.choice === LEARNING_TOPIC_DELETION_CHOICE.KEEP_PRIVATE) {
          const activeCases = await tx.learningTopicRestriction.findMany({
            where: { topicId: command.topicId, liftedAt: null },
            select: { caseId: true },
          });
          const propagatedRestrictions = current.tests.flatMap((test) =>
            activeCases.map(({ caseId }) => ({ caseId, lineageId: test.lineageId })),
          );
          if (propagatedRestrictions.length > 0) {
            await tx.learningTestRestriction.createMany({
              data: propagatedRestrictions,
              skipDuplicates: true,
            });
          }
        }

        if (current.testIds.length > 0) {
          await tx.learningTest.updateMany({
            where: { id: { in: [...current.testIds] } },
            data: {
              topicId: null,
              visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
              accessRevision: { increment: 1 },
              updatedAt: now,
            },
          });
          if (command.choice === LEARNING_TOPIC_DELETION_CHOICE.DELETE) {
            await tx.learningTest.updateMany({
              where: { id: { in: [...current.testIds] }, deletedAt: null },
              data: { deletedAt: now },
            });
          }
        }

        await tx.learningTopic.update({
          where: { id: command.topicId },
          data: {
            visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
            deletedAt: now,
            accessRevision: { increment: 1 },
            updatedAt: now,
          },
        });
        const result: DeletedLearningTopic = {
          topicId: command.topicId,
          deletedAt: now,
          detachedExerciseCount: current.tests.length,
          deletedExerciseCount:
            command.choice === LEARNING_TOPIC_DELETION_CHOICE.DELETE
              ? current.tests.filter((test) => test.deletedAt === null).length
              : 0,
        };
        await tx.learningReceipt.create({
          data: {
            ...receiptKey,
            payloadHash,
            outcome: { ...result, deletedAt: now.toISOString() },
            createdAt: now,
            expiresAt: new Date(now.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          },
        });
        return result;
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

  private async readSnapshot(
    tx: Prisma.TransactionClient,
    topicId: string,
  ): Promise<TopicSnapshot> {
    const topic = await tx.learningTopic.findUnique({
      where: { id: topicId },
      select: {
        ownerUserId: true,
        deletedAt: true,
        currentVersionId: true,
        accessRevision: true,
        draft: {
          select: {
            revision: true,
            exercises: { select: { testId: true } },
          },
        },
      },
    });
    if (topic === null || topic.draft === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }
    const publishedExercises =
      topic.currentVersionId === null
        ? []
        : await tx.learningTopicVersionExercise.findMany({
            where: { topicVersionId: topic.currentVersionId },
            select: { testId: true },
          });
    const testIds = [
      ...new Set([
        ...topic.draft.exercises.map(({ testId }) => testId),
        ...publishedExercises.map(({ testId }) => testId),
      ]),
    ].sort();
    const tests =
      testIds.length === 0
        ? []
        : await tx.learningTest.findMany({
            where: { id: { in: testIds } },
            orderBy: { id: 'asc' },
            select: {
              id: true,
              ownerUserId: true,
              topicId: true,
              deletedAt: true,
              lineageId: true,
              lineage: { select: { rootId: true } },
            },
          });
    if (tests.length !== testIds.length) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
    }
    return {
      ownerUserId: topic.ownerUserId,
      topicId,
      deletedAt: topic.deletedAt,
      currentVersionId: topic.currentVersionId,
      accessRevision: topic.accessRevision,
      draftRevision: topic.draft.revision,
      testIds,
      tests: tests.map((test) => ({
        id: test.id,
        ownerUserId: test.ownerUserId,
        topicId: test.topicId,
        deletedAt: test.deletedAt,
        lineageId: test.lineageId,
        rootId: test.lineage.rootId,
      })),
    };
  }

  private assertOwnedTopic(snapshot: TopicSnapshot, actorUserId: string): void {
    if (snapshot.deletedAt !== null || snapshot.ownerUserId !== actorUserId) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }
    if (
      snapshot.tests.some(
        (test) => test.ownerUserId !== actorUserId || test.topicId !== snapshot.topicId,
      )
    ) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
    }
  }

  private snapshotKey(snapshot: TopicSnapshot): string {
    return JSON.stringify({
      ownerUserId: snapshot.ownerUserId,
      topicId: snapshot.topicId,
      deletedAt: snapshot.deletedAt?.toISOString() ?? null,
      currentVersionId: snapshot.currentVersionId,
      accessRevision: snapshot.accessRevision,
      draftRevision: snapshot.draftRevision,
      testIds: snapshot.testIds,
      tests: snapshot.tests.map((test) => ({
        ...test,
        deletedAt: test.deletedAt?.toISOString() ?? null,
      })),
    });
  }

  private async readReceipt(
    tx: Prisma.TransactionClient,
    receiptKey: { principalKey: string; operationName: string; operationId: string },
    payloadHash: string,
  ): Promise<DeletedLearningTopic | null> {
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

  private parseReceipt(value: Prisma.JsonValue): DeletedLearningTopic {
    const parsed = receiptSchema.safeParse(value);
    if (!parsed.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
    }
    return { ...parsed.data, deletedAt: new Date(parsed.data.deletedAt) };
  }
}
