import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import { ConflictException, NotFoundException } from '@common/exceptions/domain.exception';
import {
  LEARNING_TOPIC_DELETION_CHOICE,
  type DeleteLearningTopicCommand,
} from '../../../application/commands/authoring/delete-learning-topic.command';
import type { DeletedLearningTopic } from '../../../application/dto/authoring/deleted-learning-topic';
import type { LearningTopicDeletionPort } from '../../../application/ports/authoring/learning-topic-deletion.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { orderIdsForLocking } from '../learning-lock-order';
import {
  lockLineageRootsForUpdate,
  lockTestsForUpdate,
  lockTopicsForUpdate,
} from '../content-moderation/learning-moderation-write';
import {
  recordUserOperation,
  replayUserOperation,
  runIdempotentUserOperation,
  userOperation,
  type UserOperation,
} from '../learning-user-operation-receipt';

type TransactionClient = Prisma.TransactionClient;

const OPERATION_NAME = 'DELETE_TOPIC';

const deletionReceiptSchema = z
  .object({
    topicId: z.string().min(1),
    deletedAt: z.string().datetime(),
    detachedExerciseCount: z.number().int().nonnegative(),
    deletedExerciseCount: z.number().int().nonnegative(),
  })
  .strict();

type DeletionOutcome = z.infer<typeof deletionReceiptSchema>;
type DeletionOperation = UserOperation<DeletionOutcome>;

const TOPIC_SNAPSHOT_SELECT = {
  ownerUserId: true,
  deletedAt: true,
  currentVersionId: true,
  accessRevision: true,
  draft: { select: { revision: true, exercises: { select: { testId: true } } } },
} satisfies Prisma.LearningTopicSelect;

const TOPIC_TEST_SELECT = {
  id: true,
  ownerUserId: true,
  topicId: true,
  deletedAt: true,
  lineageId: true,
  lineage: { select: { rootId: true } },
} satisfies Prisma.LearningTestSelect;

type TopicTest = Prisma.LearningTestGetPayload<{ select: typeof TOPIC_TEST_SELECT }>;

type TopicSnapshot = {
  readonly topicId: string;
  readonly ownerUserId: string | null;
  readonly deletedAt: Date | null;
  readonly currentVersionId: string | null;
  readonly accessRevision: number;
  readonly draftRevision: number;
  readonly testIds: readonly string[];
  readonly rootLineageIds: readonly string[];
  readonly tests: readonly TopicTest[];
};

@Injectable()
export class PrismaLearningTopicDeletionRepository implements LearningTopicDeletionPort {
  constructor(private readonly prisma: PrismaService) {}

  async deleteOwnedTopic(command: DeleteLearningTopicCommand): Promise<DeletedLearningTopic> {
    const operation = userOperation({
      actorUserId: command.actorUserId,
      operationName: OPERATION_NAME,
      operationId: command.operationId,
      payload: {
        topicId: command.topicId,
        expectedRevision: command.expectedRevision,
        choice: command.choice,
      },
      outcomeSchema: deletionReceiptSchema,
    });
    const outcome = await runIdempotentUserOperation(this.prisma, operation, (tx) =>
      deleteWithinTransaction(tx, command, operation),
    );
    return { ...outcome, deletedAt: new Date(outcome.deletedAt) };
  }
}

async function deleteWithinTransaction(
  tx: TransactionClient,
  command: DeleteLearningTopicCommand,
  operation: DeletionOperation,
): Promise<DeletionOutcome> {
  const priorOutcome = await replayUserOperation(tx, operation);
  if (priorOutcome !== null) return priorOutcome;

  const initial = await readOwnedSnapshot(tx, command);
  await lockTopicScope(tx, initial);
  const concurrentOutcome = await replayUserOperation(tx, operation);
  if (concurrentOutcome !== null) return concurrentOutcome;

  const current = await readOwnedSnapshot(tx, command);
  if (!isSameTopicScope(initial, current)) {
    throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
  }
  if (command.choice === LEARNING_TOPIC_DELETION_CHOICE.KEEP_PRIVATE) {
    await propagateTopicRestrictions(tx, current);
  }
  const deletedAt = new Date();
  const deletedExerciseCount = await detachTopicTests(tx, current, command.choice, deletedAt);
  await tx.learningTopic.update({
    where: { id: current.topicId },
    data: {
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      deletedAt,
      accessRevision: { increment: 1 },
      updatedAt: deletedAt,
    },
  });
  return recordUserOperation(tx, operation, {
    topicId: current.topicId,
    deletedAt: deletedAt.toISOString(),
    detachedExerciseCount: current.tests.length,
    deletedExerciseCount,
  });
}

// Lock order: lineage roots, then the topic, then its tests.
async function lockTopicScope(tx: TransactionClient, snapshot: TopicSnapshot): Promise<void> {
  await lockLineageRootsForUpdate(tx, snapshot.rootLineageIds);
  await lockTopicsForUpdate(tx, [snapshot.topicId]);
  await lockTestsForUpdate(tx, snapshot.testIds);
}

async function readOwnedSnapshot(
  tx: TransactionClient,
  command: DeleteLearningTopicCommand,
): Promise<TopicSnapshot> {
  const snapshot = await readSnapshot(tx, command.topicId);
  assertOwnedTopic(snapshot, command.actorUserId);
  if (snapshot.draftRevision !== command.expectedRevision) {
    throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
  }
  return snapshot;
}

async function readSnapshot(tx: TransactionClient, topicId: string): Promise<TopicSnapshot> {
  const topic = await tx.learningTopic.findUnique({
    where: { id: topicId },
    select: TOPIC_SNAPSHOT_SELECT,
  });
  if (topic?.draft == null) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
  }
  const publishedTestIds = await readPublishedTestIds(tx, topic.currentVersionId);
  const testIds = orderIdsForLocking([
    ...topic.draft.exercises.map(({ testId }) => testId),
    ...publishedTestIds,
  ]);
  const tests = await readTopicTests(tx, testIds);
  return {
    topicId,
    ownerUserId: topic.ownerUserId,
    deletedAt: topic.deletedAt,
    currentVersionId: topic.currentVersionId,
    accessRevision: topic.accessRevision,
    draftRevision: topic.draft.revision,
    testIds,
    rootLineageIds: orderIdsForLocking(tests.map((test) => test.lineage.rootId)),
    tests,
  };
}

async function readPublishedTestIds(
  tx: TransactionClient,
  currentVersionId: string | null,
): Promise<string[]> {
  if (currentVersionId === null) return [];
  const exercises = await tx.learningTopicVersionExercise.findMany({
    where: { topicVersionId: currentVersionId },
    select: { testId: true },
  });
  return exercises.map(({ testId }) => testId);
}

async function readTopicTests(
  tx: TransactionClient,
  testIds: readonly string[],
): Promise<TopicTest[]> {
  if (testIds.length === 0) return [];
  const tests = await tx.learningTest.findMany({
    where: { id: { in: [...testIds] } },
    orderBy: { id: 'asc' },
    select: TOPIC_TEST_SELECT,
  });
  if (tests.length !== testIds.length) {
    throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  }
  return tests;
}

function assertOwnedTopic(snapshot: TopicSnapshot, actorUserId: string): void {
  const isOwnedLive = snapshot.deletedAt === null && snapshot.ownerUserId === actorUserId;
  if (!isOwnedLive) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
  }
  const hasForeignTest = snapshot.tests.some(
    (test) => test.ownerUserId !== actorUserId || test.topicId !== snapshot.topicId,
  );
  if (hasForeignTest) {
    throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  }
}

function isSameTopicScope(initial: TopicSnapshot, current: TopicSnapshot): boolean {
  return [
    initial.currentVersionId === current.currentVersionId,
    initial.accessRevision === current.accessRevision,
    hasSameIds(initial.testIds, current.testIds),
    hasSameIds(initial.rootLineageIds, current.rootLineageIds),
  ].every(Boolean);
}

function hasSameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

// Kept exercises become standalone tests, so the topic's active cases follow them.
async function propagateTopicRestrictions(
  tx: TransactionClient,
  snapshot: TopicSnapshot,
): Promise<void> {
  const activeCases = await tx.learningTopicRestriction.findMany({
    where: { topicId: snapshot.topicId, liftedAt: null },
    select: { caseId: true },
  });
  const restrictions = snapshot.tests.flatMap((test) =>
    activeCases.map(({ caseId }) => ({ caseId, lineageId: test.lineageId })),
  );
  if (restrictions.length === 0) return;
  await tx.learningTestRestriction.createMany({ data: restrictions, skipDuplicates: true });
}

async function detachTopicTests(
  tx: TransactionClient,
  snapshot: TopicSnapshot,
  choice: DeleteLearningTopicCommand['choice'],
  now: Date,
): Promise<number> {
  if (snapshot.testIds.length === 0) return 0;
  const testIds = [...snapshot.testIds];
  // Draft memberships reference the test's topic binding, so they go first.
  await tx.learningTopicDraftExercise.deleteMany({ where: { topicId: snapshot.topicId } });
  await tx.learningTest.updateMany({
    where: { id: { in: testIds } },
    data: {
      topicId: null,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: { increment: 1 },
      updatedAt: now,
    },
  });
  if (choice !== LEARNING_TOPIC_DELETION_CHOICE.DELETE) return 0;
  const deleted = await tx.learningTest.updateMany({
    where: { id: { in: testIds }, deletedAt: null },
    data: { deletedAt: now },
  });
  return deleted.count;
}
