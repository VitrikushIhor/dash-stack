import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL,
  type LearningTopicExerciseRemovalChoice,
  type RemoveLearningTopicExerciseCommand,
} from '../../application/commands/remove-learning-topic-exercise.command';
import type { RestoreLearningTopicExerciseCommand } from '../../application/commands/restore-learning-topic-exercise.command';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT,
  type LearningTopicExerciseRemovalRepositoryPort,
  type LearningTopicExerciseRemovalResult,
  type RemovedLearningTopicExercise,
  type RestoredLearningTopicExercise,
} from '../../application/ports/learning-topic-exercise-removal.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_TOPIC_LIMITS } from '../../domain/topics/learning-topic-limits';
import { isActiveTopicOwnedBy } from './learning-topic-ownership';
import {
  recordUserOperation,
  replayUserOperation,
  runIdempotentUserOperation,
  userOperation,
  type UserOperation,
} from './learning-user-operation-receipt';

type TransactionClient = Prisma.TransactionClient;
type RemovalOperation = UserOperation<RemovedLearningTopicExercise>;
type RestorationOperation = UserOperation<RestoredLearningTopicExercise>;

const OPERATION_NAME = {
  REMOVE: 'REMOVE_TOPIC_EXERCISE',
  RESTORE: 'RESTORE_TOPIC_EXERCISE',
} as const;
const NO_POSITION = -1;

const removalReceiptSchema = z
  .object({
    topicId: z.string().min(1),
    testId: z.string().min(1),
    revision: z.number().int().nonnegative(),
    result: z.enum(LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT),
  })
  .strict();
const restorationReceiptSchema = z
  .object({
    topicId: z.string().min(1),
    testId: z.string().min(1),
    revision: z.number().int().nonnegative(),
  })
  .strict();

type RemovableTest = {
  readonly ownerUserId: string;
  readonly topicId: string | null;
  readonly deletedAt: Date | null;
  readonly lineage: { readonly rootId: string };
};

type TopicExerciseTarget = {
  readonly actorUserId: string;
  readonly topicId: string;
  readonly testId: string;
};

type LockedTopic = {
  readonly currentVersionId: string | null;
  readonly draftRevision: number;
};

function isRemovableTopicTest(
  test: RemovableTest | null,
  input: TopicExerciseTarget,
  lockedRootId: string,
): test is RemovableTest {
  if (test === null || test.deletedAt !== null) return false;
  const ownedInTopic = test.ownerUserId === input.actorUserId && test.topicId === input.topicId;
  return ownedInTopic && test.lineage.rootId === lockedRootId;
}

function draftMembership(input: TopicExerciseTarget) {
  return { topicId_testId: { topicId: input.topicId, testId: input.testId } };
}

function removalResult(
  appearedInPublication: boolean,
  choice: LearningTopicExerciseRemovalChoice,
): LearningTopicExerciseRemovalResult {
  if (appearedInPublication) return LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT;
  return choice === LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE
    ? LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.DELETED
    : LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE;
}

// A never-published exercise leaves the topic as a private standalone test, or is
// logically deleted; either way its access revision advances.
function detachedTestData(
  result: LearningTopicExerciseRemovalResult,
  now: Date,
): Prisma.LearningTestUncheckedUpdateInput {
  const deleted =
    result === LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.DELETED ? { deletedAt: now } : {};
  return {
    topicId: null,
    visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
    accessRevision: { increment: 1 },
    updatedAt: now,
    ...deleted,
  };
}

@Injectable()
export class PrismaLearningTopicExerciseRemovalRepository implements LearningTopicExerciseRemovalRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  removeFromOwnedTopic(
    input: RemoveLearningTopicExerciseCommand,
  ): Promise<RemovedLearningTopicExercise> {
    const operation = userOperation({
      actorUserId: input.actorUserId,
      operationName: OPERATION_NAME.REMOVE,
      operationId: input.operationId,
      payload: {
        topicId: input.topicId,
        testId: input.testId,
        expectedRevision: input.expectedRevision,
        choice: input.choice,
      },
      outcomeSchema: removalReceiptSchema,
    });
    return runIdempotentUserOperation(this.prisma, operation, (tx) =>
      this.removeWithinTransaction(tx, input, operation),
    );
  }

  restoreToOwnedTopic(
    input: RestoreLearningTopicExerciseCommand,
  ): Promise<RestoredLearningTopicExercise> {
    const operation = userOperation({
      actorUserId: input.actorUserId,
      operationName: OPERATION_NAME.RESTORE,
      operationId: input.operationId,
      payload: {
        topicId: input.topicId,
        testId: input.testId,
        expectedRevision: input.expectedRevision,
      },
      outcomeSchema: restorationReceiptSchema,
    });
    return runIdempotentUserOperation(this.prisma, operation, (tx) =>
      this.restoreWithinTransaction(tx, input, operation),
    );
  }

  private async restoreWithinTransaction(
    tx: TransactionClient,
    input: RestoreLearningTopicExerciseCommand,
    operation: RestorationOperation,
  ): Promise<RestoredLearningTopicExercise> {
    const priorOutcome = await replayUserOperation(tx, operation);
    if (priorOutcome !== null) return priorOutcome;

    const rootId = await this.lockSourceLineage(tx, input.testId);
    await tx.$queryRaw`SELECT "id" FROM "learning_topics" WHERE "id" = ${input.topicId} FOR UPDATE`;
    const concurrentOutcome = await replayUserOperation(tx, operation);
    if (concurrentOutcome !== null) return concurrentOutcome;

    const topic = await this.authorizeTopic(tx, input);
    if (topic.draftRevision !== input.expectedRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }
    await this.authorizeTest(tx, input, rootId);
    await this.ensureExerciseNotRestricted(tx, rootId);
    if (!(await this.appearsInPublication(tx, topic, input.testId))) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }

    await this.appendDraftMembership(tx, input);
    const updatedDraft = await tx.learningTopicDraft.update({
      where: { topicId: input.topicId },
      data: { revision: { increment: 1 } },
      select: { revision: true },
    });
    return recordUserOperation(tx, operation, {
      topicId: input.topicId,
      testId: input.testId,
      revision: updatedDraft.revision,
    });
  }

  private async ensureExerciseNotRestricted(
    tx: TransactionClient,
    lineageId: string,
  ): Promise<void> {
    const restriction = await tx.learningTestRestriction.findFirst({
      where: { lineageId, liftedAt: null },
      select: { caseId: true },
    });
    if (restriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
    }
  }

  private async appendDraftMembership(
    tx: TransactionClient,
    input: TopicExerciseTarget,
  ): Promise<void> {
    const exercises = await tx.learningTopicDraftExercise.findMany({
      where: { topicId: input.topicId },
      select: { testId: true, position: true },
    });
    if (exercises.some((exercise) => exercise.testId === input.testId)) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }
    if (exercises.length >= LEARNING_TOPIC_LIMITS.MAX_EXERCISES) {
      throw new ConflictException(LEARNING_ERRORS.TOPIC_EXERCISES_LIMIT_EXCEEDED);
    }
    const lastPosition = exercises.reduce(
      (maximum, exercise) => Math.max(maximum, exercise.position),
      NO_POSITION,
    );
    await tx.learningTopicDraftExercise.create({
      data: { topicId: input.topicId, testId: input.testId, position: lastPosition + 1 },
    });
  }

  private async removeWithinTransaction(
    tx: TransactionClient,
    input: RemoveLearningTopicExerciseCommand,
    operation: RemovalOperation,
  ): Promise<RemovedLearningTopicExercise> {
    const priorOutcome = await replayUserOperation(tx, operation);
    if (priorOutcome !== null) return priorOutcome;

    const rootId = await this.lockSourceLineage(tx, input.testId);
    await tx.$queryRaw`SELECT "id" FROM "learning_topics" WHERE "id" = ${input.topicId} FOR UPDATE`;
    const concurrentOutcome = await replayUserOperation(tx, operation);
    if (concurrentOutcome !== null) return concurrentOutcome;

    const topic = await this.authorizeTopic(tx, input);
    await this.authorizeTest(tx, input, rootId);
    if (topic.draftRevision !== input.expectedRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }

    const membership = draftMembership(input);
    const existing = await tx.learningTopicDraftExercise.findUnique({
      where: membership,
      select: { position: true },
    });
    if (existing === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);

    const appearedInPublication = await this.appearsInPublication(tx, topic, input.testId);
    const requestsDeletion = input.choice === LEARNING_TOPIC_EXERCISE_REMOVAL.DELETE;
    if (appearedInPublication && requestsDeletion) {
      throw new ConflictException(LEARNING_ERRORS.TOPIC_EXERCISE_PUBLICATION_STATE_CHANGED);
    }

    await this.removeDraftMembership(tx, input.topicId, membership);
    const result = removalResult(appearedInPublication, input.choice);
    if (result !== LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT) {
      await tx.learningTest.update({
        where: { id: input.testId },
        data: detachedTestData(result, new Date()),
      });
    }

    const updatedDraft = await tx.learningTopicDraft.update({
      where: { topicId: input.topicId },
      data: { revision: { increment: 1 } },
      select: { revision: true },
    });
    return recordUserOperation(tx, operation, {
      topicId: input.topicId,
      testId: input.testId,
      revision: updatedDraft.revision,
      result,
    });
  }

  private async lockSourceLineage(tx: TransactionClient, testId: string): Promise<string> {
    const reference = await tx.learningTest.findUnique({
      where: { id: testId },
      select: { lineage: { select: { rootId: true } } },
    });
    if (reference === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    const { rootId } = reference.lineage;
    await tx.$queryRaw`SELECT "id" FROM "learning_test_lineage" WHERE "id" = ${rootId} FOR UPDATE`;
    return rootId;
  }

  private async authorizeTopic(
    tx: TransactionClient,
    input: TopicExerciseTarget,
  ): Promise<LockedTopic> {
    const topic = await tx.learningTopic.findUnique({
      where: { id: input.topicId },
      select: {
        ownerUserId: true,
        deletedAt: true,
        currentVersionId: true,
        draft: { select: { revision: true } },
      },
    });
    if (!isActiveTopicOwnedBy(topic, input.actorUserId) || topic.draft === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }
    const restriction = await tx.learningTopicRestriction.findFirst({
      where: { topicId: input.topicId, liftedAt: null },
      select: { caseId: true },
    });
    if (restriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    }
    return { currentVersionId: topic.currentVersionId, draftRevision: topic.draft.revision };
  }

  private async authorizeTest(
    tx: TransactionClient,
    input: TopicExerciseTarget,
    lockedRootId: string,
  ): Promise<void> {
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
    if (!isRemovableTopicTest(test, input, lockedRootId)) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
  }

  private async appearsInPublication(
    tx: TransactionClient,
    topic: LockedTopic,
    testId: string,
  ): Promise<boolean> {
    if (topic.currentVersionId === null) return false;
    const published = await tx.learningTopicVersionExercise.findUnique({
      where: { topicVersionId_testId: { topicVersionId: topic.currentVersionId, testId } },
      select: { testId: true },
    });
    return published !== null;
  }

  // Positions are unique per topic, so the remaining exercises are first moved past
  // every possible position and then renumbered from zero.
  private async removeDraftMembership(
    tx: TransactionClient,
    topicId: string,
    membership: Prisma.LearningTopicDraftExerciseWhereUniqueInput,
  ): Promise<void> {
    await tx.learningTopicDraftExercise.delete({ where: membership });
    const remaining = await tx.learningTopicDraftExercise.findMany({
      where: { topicId },
      orderBy: [{ position: 'asc' }, { testId: 'asc' }],
      select: { testId: true },
    });
    await tx.learningTopicDraftExercise.updateMany({
      where: { topicId },
      data: { position: { increment: LEARNING_TOPIC_LIMITS.MAX_EXERCISES } },
    });
    await Promise.all(
      remaining.map((exercise, position) =>
        tx.learningTopicDraftExercise.update({
          where: { topicId_testId: { topicId, testId: exercise.testId } },
          data: { position },
        }),
      ),
    );
  }
}
