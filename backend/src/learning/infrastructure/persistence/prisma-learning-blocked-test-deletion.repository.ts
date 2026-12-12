import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type { DeleteBlockedLearningTestCommand } from '../../application/commands/delete-blocked-learning-test.command';
import type { DeletedBlockedLearningTest } from '../../application/dto/deleted-blocked-learning-test';
import type { BlockedLearningTestDeletionPort } from '../../application/ports/blocked-learning-test-deletion.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  removeTopicDraftMembership,
  topicDraftMembership,
} from './learning-topic-draft-membership';
import {
  recordUserOperation,
  replayUserOperation,
  runIdempotentUserOperation,
  userOperation,
  type UserOperation,
} from './learning-user-operation-receipt';

type TransactionClient = Prisma.TransactionClient;

const OPERATION_NAME = 'DELETE_BLOCKED_TEST';

const deletionReceiptSchema = z
  .object({ testId: z.string().min(1), deletedAt: z.string().datetime() })
  .strict();

type DeletionOutcome = z.infer<typeof deletionReceiptSchema>;
type DeletionOperation = UserOperation<DeletionOutcome>;

type TestReference = { readonly topicId: string | null; readonly rootLineageId: string };

const OWNED_TEST_SELECT = {
  id: true,
  ownerUserId: true,
  deletedAt: true,
  topicId: true,
  lineageId: true,
  lineage: { select: { rootId: true } },
} satisfies Prisma.LearningTestSelect;

type OwnedTest = Prisma.LearningTestGetPayload<{ select: typeof OWNED_TEST_SELECT }>;

type OwnedTopic = { readonly currentVersionId: string | null };

@Injectable()
export class PrismaLearningBlockedTestDeletionRepository implements BlockedLearningTestDeletionPort {
  constructor(private readonly prisma: PrismaService) {}

  async deleteOwnedBlockedTest(
    input: DeleteBlockedLearningTestCommand,
  ): Promise<DeletedBlockedLearningTest> {
    const operation = userOperation({
      actorUserId: input.actorUserId,
      operationName: OPERATION_NAME,
      operationId: input.operationId,
      payload: { testId: input.testId },
      outcomeSchema: deletionReceiptSchema,
    });
    const outcome = await runIdempotentUserOperation(this.prisma, operation, (tx) =>
      deleteWithinTransaction(tx, input, operation),
    );
    return { testId: outcome.testId, deletedAt: new Date(outcome.deletedAt) };
  }
}

async function deleteWithinTransaction(
  tx: TransactionClient,
  input: DeleteBlockedLearningTestCommand,
  operation: DeletionOperation,
): Promise<DeletionOutcome> {
  const priorOutcome = await replayUserOperation(tx, operation);
  if (priorOutcome !== null) return priorOutcome;

  const reference = await lockTestScope(tx, input.testId);
  const concurrentOutcome = await replayUserOperation(tx, operation);
  if (concurrentOutcome !== null) return concurrentOutcome;

  const test = await readOwnedLiveTest(tx, input, reference);
  const topic = await readOwnedTopic(tx, test.topicId, input.actorUserId);
  await assertRestricted(tx, test);
  await assertNotPublishedInTopic(tx, topic, test.id);
  if (test.topicId !== null) await detachFromTopicDraft(tx, test.topicId, test.id);

  const deletedAt = new Date();
  await tx.learningTest.update({
    where: { id: test.id },
    data: { deletedAt, accessRevision: { increment: 1 }, updatedAt: deletedAt },
  });
  return recordUserOperation(tx, operation, {
    testId: test.id,
    deletedAt: deletedAt.toISOString(),
  });
}

// Lock order: lineage root, then topic, then the test itself.
async function lockTestScope(tx: TransactionClient, testId: string): Promise<TestReference> {
  const reference = await tx.learningTest.findUnique({
    where: { id: testId },
    select: { topicId: true, lineage: { select: { rootId: true } } },
  });
  if (reference === null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  const rootLineageId = reference.lineage.rootId;
  await tx.$queryRaw`SELECT "id" FROM "learning_test_lineage" WHERE "id" = ${rootLineageId} FOR UPDATE`;
  if (reference.topicId !== null) {
    await tx.$queryRaw`SELECT "id" FROM "learning_topics" WHERE "id" = ${reference.topicId} FOR UPDATE`;
  }
  await tx.$queryRaw`SELECT "id" FROM "learning_tests" WHERE "id" = ${testId} FOR UPDATE`;
  return { topicId: reference.topicId, rootLineageId };
}

async function readOwnedLiveTest(
  tx: TransactionClient,
  input: DeleteBlockedLearningTestCommand,
  reference: TestReference,
): Promise<OwnedTest> {
  const test = await tx.learningTest.findUnique({
    where: { id: input.testId },
    select: OWNED_TEST_SELECT,
  });
  const isOwnedLive = test?.deletedAt === null && test.ownerUserId === input.actorUserId;
  if (test === null || !isOwnedLive) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  }
  const bindingChanged = [
    test.topicId !== reference.topicId,
    test.lineage.rootId !== reference.rootLineageId,
  ].some(Boolean);
  if (bindingChanged) throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  return test;
}

async function readOwnedTopic(
  tx: TransactionClient,
  topicId: string | null,
  actorUserId: string,
): Promise<OwnedTopic | null> {
  if (topicId === null) return null;
  const topic = await tx.learningTopic.findUnique({
    where: { id: topicId },
    select: { ownerUserId: true, currentVersionId: true },
  });
  if (topic === null) throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  if (topic.ownerUserId !== actorUserId) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  }
  return topic;
}

// Owners may only delete a test while it, or its parent topic, is actively restricted.
async function assertRestricted(tx: TransactionClient, test: OwnedTest): Promise<void> {
  const [testRestriction, topicRestriction] = await Promise.all([
    tx.learningTestRestriction.findFirst({
      where: { lineageId: test.lineageId, liftedAt: null },
      select: { caseId: true },
    }),
    test.topicId === null
      ? null
      : tx.learningTopicRestriction.findFirst({
          where: { topicId: test.topicId, liftedAt: null },
          select: { caseId: true },
        }),
  ]);
  if (testRestriction === null && topicRestriction === null) {
    throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_NOT_RESTRICTED);
  }
}

async function assertNotPublishedInTopic(
  tx: TransactionClient,
  topic: OwnedTopic | null,
  testId: string,
): Promise<void> {
  if (topic === null || topic.currentVersionId === null) return;
  const published = await tx.learningTopicVersionExercise.findUnique({
    where: { topicVersionId_testId: { topicVersionId: topic.currentVersionId, testId } },
    select: { testId: true },
  });
  if (published !== null) {
    throw new ConflictException(LEARNING_ERRORS.TOPIC_EXERCISE_PUBLICATION_STATE_CHANGED);
  }
}

async function detachFromTopicDraft(
  tx: TransactionClient,
  topicId: string,
  testId: string,
): Promise<void> {
  const membership = await tx.learningTopicDraftExercise.findUnique({
    where: topicDraftMembership(topicId, testId),
    select: { position: true },
  });
  if (membership === null) return;
  await removeTopicDraftMembership(tx, topicId, testId);
  await tx.learningTopicDraft.update({
    where: { topicId },
    data: { revision: { increment: 1 } },
  });
}
