import { Prisma, PrismaClient } from '@prisma/client';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import {
  LEARNING_CONTENT_PURGE_TARGET,
  type PurgeLearningContentCommand,
} from '../../../application/commands/content-moderation/purge-learning-content.command';
import type { PurgedLearningContent } from '../../../application/dto/content-moderation/purged-learning-content';
import type { LearningContentPurgePort } from '../../../application/ports/content-moderation/learning-content-purge.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_MODERATION_CASE_STATE } from '../../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import { LEARNING_PLATFORM_ROLE } from '../../../domain/platform/learning-platform-role';
import { purgeTestContent, purgeTopicContent } from './learning-content-purge';
import { orderIdsForLocking } from '../learning-lock-order';
import { writeModerationReviewAudit } from './learning-moderation-review';
import {
  findIdempotentAuditEvent,
  isCountAtLeast,
  isJsonObject,
  isSameAuditedOperation,
  lockLineageRootsForUpdate,
  lockTestsForUpdate,
  lockTopicsForUpdate,
  parseRecordedDate,
  type IdempotentAuditEvent,
} from './learning-moderation-write';
import { lockLearningPlatformRoles } from '../platform-administration/learning-platform-role-lock';
import { detachTestFromTopicDraft } from '../learning-topic-draft-membership';

type Transaction = Prisma.TransactionClient;

const PURGE_AUDIT = {
  [LEARNING_CONTENT_PURGE_TARGET.TEST]: {
    action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_TEST_PURGED,
    targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TEST,
  },
  [LEARNING_CONTENT_PURGE_TARGET.TOPIC]: {
    action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_TOPIC_PURGED,
    targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TOPIC,
  },
} as const;

const SCOPE_TEST_SELECT = {
  id: true,
  ownerUserId: true,
  topicId: true,
  lineageId: true,
  lineage: { select: { rootId: true } },
} satisfies Prisma.LearningTestSelect;

type ScopeTest = Prisma.LearningTestGetPayload<{ select: typeof SCOPE_TEST_SELECT }>;

// The content a purge removes; parentTopicId is the live topic a purged test belongs to.
type PurgeScope = {
  readonly ownerUserIds: readonly (string | null)[];
  readonly tests: readonly ScopeTest[];
  readonly topicId: string | null;
  readonly parentTopicId: string | null;
};

export class PrismaLearningContentPurgeRepository implements LearningContentPurgePort {
  constructor(private readonly prisma: PrismaClient) {}

  purge(command: PurgeLearningContentCommand): Promise<PurgedLearningContent> {
    return this.prisma.$transaction(
      async (transaction) => {
        // Exclusive, so concurrent requests with one idempotency key replay instead of racing.
        await lockLearningPlatformRoles(transaction);
        await assertPlatformAdmin(transaction, command.actorUserId);
        const previousEvent = await findIdempotentAuditEvent(
          transaction,
          PURGE_AUDIT[command.targetKind].action,
          command.idempotencyKey,
        );
        if (previousEvent !== null) return replayedPurge(previousEvent, command);

        const scope =
          command.targetKind === LEARNING_CONTENT_PURGE_TARGET.TEST
            ? await lockTestScope(transaction, command.targetId)
            : await lockTopicScope(transaction, command.targetId);
        await assertPurgeAllowed(transaction, scope, command.actorUserId);
        return purgeScope(transaction, scope, command);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}

async function assertPlatformAdmin(transaction: Transaction, actorUserId: string): Promise<void> {
  const assignment = await transaction.platformRoleAssignment.findUnique({
    where: { userId: actorUserId },
    select: { role: true },
  });
  if (assignment?.role !== LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN) {
    throw new ForbiddenException(LEARNING_ERRORS.PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE);
  }
}

// A reused idempotency key replays the recorded result only for the identical purge.
function replayedPurge(
  event: IdempotentAuditEvent,
  command: PurgeLearningContentCommand,
): PurgedLearningContent {
  const audit = PURGE_AUDIT[command.targetKind];
  const isSameOperation =
    event.targetId === command.targetId &&
    isSameAuditedOperation(event, {
      action: audit.action,
      actorUserId: command.actorUserId,
      targetKind: audit.targetKind,
      reason: command.reason,
    });
  const recorded =
    isSameOperation && isJsonObject(event.details)
      ? readRecordedPurge(event.details, command)
      : null;
  if (recorded === null) {
    throw new ConflictException(LEARNING_ERRORS.CONTENT_PURGE_IDEMPOTENCY_KEY_REUSED);
  }
  return recorded;
}

function readRecordedPurge(
  details: Prisma.JsonObject,
  command: PurgeLearningContentCommand,
): PurgedLearningContent | null {
  const { purgedTestCount, deletedAttemptCount } = details;
  const purgedAt = parseRecordedDate(details.purgedAt);
  const isValid = [
    details.idempotencyKey === command.idempotencyKey,
    purgedAt !== null,
    isCountAtLeast(purgedTestCount, 0),
    isCountAtLeast(deletedAttemptCount, 0),
  ].every(Boolean);
  if (!isValid || purgedAt === null) return null;
  return {
    targetKind: command.targetKind,
    targetId: command.targetId,
    purgedAt,
    purgedTestCount: Number(purgedTestCount),
    deletedAttemptCount: Number(deletedAttemptCount),
  };
}

// Lock order: lineage roots, then the topic, then the tests.
async function lockTestScope(transaction: Transaction, testId: string): Promise<PurgeScope> {
  const reference = await readPurgeableTest(transaction, testId);
  await lockLineageRootsForUpdate(transaction, [reference.lineage.rootId]);
  if (reference.topicId !== null) await lockTopicsForUpdate(transaction, [reference.topicId]);
  await lockTestsForUpdate(transaction, [testId]);
  const test = await readPurgeableTest(transaction, testId);
  const bindingChanged = [
    test.topicId !== reference.topicId,
    test.lineage.rootId !== reference.lineage.rootId,
  ].some(Boolean);
  if (bindingChanged) throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  return {
    ownerUserIds: [test.ownerUserId],
    tests: [test],
    topicId: null,
    parentTopicId: test.topicId,
  };
}

// A test without a draft has already been purged.
async function readPurgeableTest(transaction: Transaction, testId: string): Promise<ScopeTest> {
  const test = await transaction.learningTest.findUnique({
    where: { id: testId },
    select: { ...SCOPE_TEST_SELECT, draft: { select: { testId: true } } },
  });
  if (test?.draft == null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  const { draft: _draft, ...scopeTest } = test;
  return scopeTest;
}

async function lockTopicScope(transaction: Transaction, topicId: string): Promise<PurgeScope> {
  await readPurgeableTopic(transaction, topicId);
  const initialTests = await readTopicTests(transaction, topicId);
  await lockLineageRootsForUpdate(
    transaction,
    orderIdsForLocking(initialTests.map((test) => test.lineage.rootId)),
  );
  await lockTopicsForUpdate(transaction, [topicId]);
  await lockTestsForUpdate(
    transaction,
    initialTests.map(({ id }) => id),
  );
  const topic = await readPurgeableTopic(transaction, topicId);
  const tests = await readTopicTests(transaction, topicId);
  const membershipChanged =
    tests.length !== initialTests.length ||
    tests.some((test, index) => test.id !== initialTests[index].id);
  if (membershipChanged) {
    throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  }
  return {
    ownerUserIds: [topic.ownerUserId, ...tests.map(({ ownerUserId }) => ownerUserId)],
    tests,
    topicId,
    parentTopicId: null,
  };
}

// A topic without a draft has already been purged.
async function readPurgeableTopic(
  transaction: Transaction,
  topicId: string,
): Promise<{ readonly ownerUserId: string | null }> {
  const topic = await transaction.learningTopic.findUnique({
    where: { id: topicId },
    select: { ownerUserId: true, draft: { select: { topicId: true } } },
  });
  if (topic?.draft == null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
  return { ownerUserId: topic.ownerUserId };
}

function readTopicTests(transaction: Transaction, topicId: string): Promise<ScopeTest[]> {
  return transaction.learningTest.findMany({
    where: { topicId },
    orderBy: { id: 'asc' },
    select: SCOPE_TEST_SELECT,
  });
}

async function assertPurgeAllowed(
  transaction: Transaction,
  scope: PurgeScope,
  actorUserId: string,
): Promise<void> {
  if (scope.ownerUserIds.includes(actorUserId)) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_OWNED_CONTENT_PURGE);
  }
  if (await isUnderModeration(transaction, scope)) {
    throw new ConflictException(LEARNING_ERRORS.CONTENT_PURGE_UNDER_MODERATION);
  }
  if (await isRetainedAsEvidence(transaction, scope)) {
    throw new ConflictException(LEARNING_ERRORS.CONTENT_PURGE_RETAINED_AS_EVIDENCE);
  }
  if (await isPinnedInLiveTopic(transaction, scope)) {
    throw new ConflictException(LEARNING_ERRORS.CONTENT_PURGE_PINNED_IN_TOPIC);
  }
}

function scopeTopicIds(scope: PurgeScope): string[] {
  return [scope.topicId, scope.parentTopicId].filter((id): id is string => id !== null);
}

async function isUnderModeration(transaction: Transaction, scope: PurgeScope): Promise<boolean> {
  const lineageIds = scope.tests.map(({ lineageId }) => lineageId);
  const topicIds = scopeTopicIds(scope);
  const [testRestrictions, topicRestrictions, openCases] = await Promise.all([
    transaction.learningTestRestriction.count({
      where: { lineageId: { in: lineageIds }, liftedAt: null },
    }),
    transaction.learningTopicRestriction.count({
      where: { topicId: { in: topicIds }, liftedAt: null },
    }),
    transaction.learningModerationCase.count({
      where: {
        state: LEARNING_MODERATION_CASE_STATE.OPEN,
        OR: [{ rootLineageId: { in: lineageIds } }, { topicId: { in: topicIds } }],
      },
    }),
  ]);
  return testRestrictions + topicRestrictions + openCases > 0;
}

async function isRetainedAsEvidence(transaction: Transaction, scope: PurgeScope): Promise<boolean> {
  const testIds = scope.tests.map(({ id }) => id);
  const evidence = await transaction.learningEvidence.count({
    where: {
      OR: [
        { testVersion: { testId: { in: testIds } } },
        ...(scope.topicId === null ? [] : [{ topicVersion: { topicId: scope.topicId } }]),
      ],
    },
  });
  return evidence > 0;
}

// Exercises pinned only in older or deleted topic versions are removed with the test.
async function isPinnedInLiveTopic(transaction: Transaction, scope: PurgeScope): Promise<boolean> {
  const exercises = await transaction.learningTopicVersionExercise.findMany({
    where: { testId: { in: scope.tests.map(({ id }) => id) } },
    select: {
      topicVersionId: true,
      topicVersion: {
        select: { topic: { select: { id: true, currentVersionId: true, deletedAt: true } } },
      },
    },
  });
  return exercises.some(({ topicVersionId, topicVersion: { topic } }) =>
    [
      topic.id !== scope.topicId,
      topic.deletedAt === null,
      topic.currentVersionId === topicVersionId,
    ].every(Boolean),
  );
}

async function purgeScope(
  transaction: Transaction,
  scope: PurgeScope,
  command: PurgeLearningContentCommand,
): Promise<PurgedLearningContent> {
  const purgedAt = new Date();
  const testIds = scope.tests.map(({ id }) => id);
  if (scope.parentTopicId !== null) {
    await detachTestFromTopicDraft(transaction, scope.parentTopicId, command.targetId);
  }
  if (scope.topicId !== null) await purgeTopicContent(transaction, scope.topicId, purgedAt);
  const deletedAttemptCount = await purgeTestContent(transaction, testIds, purgedAt);
  const result: PurgedLearningContent = {
    targetKind: command.targetKind,
    targetId: command.targetId,
    purgedAt,
    purgedTestCount: testIds.length,
    deletedAttemptCount,
  };
  const audit = PURGE_AUDIT[command.targetKind];
  await writeModerationReviewAudit(transaction, {
    actorUserId: command.actorUserId,
    requestId: command.requestId,
    action: audit.action,
    targetKind: audit.targetKind,
    targetId: command.targetId,
    reason: command.reason,
    details: {
      idempotencyKey: command.idempotencyKey,
      purgedAt: purgedAt.toISOString(),
      purgedTestCount: result.purgedTestCount,
      deletedAttemptCount,
      actorRole: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN,
    },
  });
  return result;
}
