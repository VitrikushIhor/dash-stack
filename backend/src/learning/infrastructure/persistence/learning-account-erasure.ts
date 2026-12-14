import type { Prisma } from '@prisma/client';
import { ConflictException } from '@common/exceptions/domain.exception';
import { LEARNING_OPERATION_PRINCIPAL_KIND } from '../../application/ports/learning-operation-ticket.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_PLATFORM_ROLE } from '../../domain/platform/learning-platform-role';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';
import { orderIdsForLocking } from './learning-lock-order';
import { assertAnotherPlatformAdminExists } from './platform-administration/learning-platform-role-lock';
import {
  lockLineageRootsForUpdate,
  lockTestsForUpdate,
  lockTopicsForUpdate,
} from './content-moderation/learning-moderation-write';

type TransactionClient = Prisma.TransactionClient;

type TestBinding = {
  readonly id: string;
  readonly ownerUserId: string | null;
  readonly topicId: string | null;
};

type TopicTest = {
  readonly topicId: string;
  readonly lineageId: string;
};

type OwnedLearningContent = {
  readonly ownedTestIds: readonly string[];
  readonly topicIds: readonly string[];
  readonly topicTests: readonly TopicTest[];
};

const ACCESS_REVISION_STEP = 1;
const TEST_BINDING_SELECT = { id: true, ownerUserId: true, topicId: true } as const;

// Callers hold the platform-role lock taken by lockLearningPlatformRoles.
export async function ensureAccountIsNotLastPlatformAdmin(
  tx: TransactionClient,
  userId: string,
): Promise<void> {
  const assignment = await tx.platformRoleAssignment.findUnique({
    where: { userId },
    select: { role: true },
  });
  if (assignment?.role === LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN) {
    await assertAnotherPlatformAdminExists(tx, userId);
  }
}

// Hides the account's own Learning content and access while independent copies stay intact.
// Callers hold the account row lock taken before any Learning content lock.
export async function eraseLearningAccountData(
  tx: TransactionClient,
  userId: string,
  erasedAt: Date,
): Promise<void> {
  const content = await lockOwnedLearningContent(tx, userId);
  await detachTopicTests(tx, content, erasedAt);
  await tx.learningTopic.updateMany({
    where: { ownerUserId: userId, deletedAt: null },
    data: { deletedAt: erasedAt, accessRevision: { increment: ACCESS_REVISION_STEP } },
  });
  // Detached own topic tests are bumped again here; access revisions only need to grow.
  await tx.learningTest.updateMany({
    where: { ownerUserId: userId, deletedAt: null },
    data: { deletedAt: erasedAt, accessRevision: { increment: ACCESS_REVISION_STEP } },
  });
  // Tombstoned drafts can never be published, so their images stop counting as in use;
  // published versions keep theirs for copies that still reference them.
  await tx.learningMediaUse.deleteMany({
    where: {
      OR: [
        { testDraftId: { in: [...content.ownedTestIds] } },
        { topicDraftId: { in: [...content.topicIds] } },
      ],
    },
  });
  // In-flight uploads lose their uploader, so they can never be attached and expire unreferenced.
  await tx.learningAsset.updateMany({
    where: { uploaderUserId: userId },
    data: { uploaderUserId: null },
  });
  await tx.learningReceipt.deleteMany({
    where: {
      principalKey: createLearningPrincipalKey(LEARNING_OPERATION_PRINCIPAL_KIND.USER, userId),
    },
  });
  await tx.learningOpening.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: erasedAt },
  });
  await tx.learningAttempt.updateMany({
    where: { userId, erasedAt: null },
    data: { erasedAt },
  });
}

async function lockOwnedLearningContent(
  tx: TransactionClient,
  userId: string,
): Promise<OwnedLearningContent> {
  const topics = await tx.learningTopic.findMany({
    where: { ownerUserId: userId },
    select: { id: true },
  });
  const topicIds = orderIdsForLocking(topics.map(({ id }) => id));
  const affectedTests = { OR: [{ ownerUserId: userId }, { topicId: { in: topicIds } }] };
  const tests = await tx.learningTest.findMany({
    where: affectedTests,
    orderBy: { id: 'asc' },
    select: { ...TEST_BINDING_SELECT, lineageId: true, lineage: { select: { rootId: true } } },
  });

  await lockLineageRootsForUpdate(
    tx,
    orderIdsForLocking(tests.map(({ lineage }) => lineage.rootId)),
  );
  await lockTopicsForUpdate(tx, topicIds);
  await lockTestsForUpdate(tx, orderIdsForLocking(tests.map(({ id }) => id)));

  const lockedTests = await tx.learningTest.findMany({
    where: affectedTests,
    orderBy: { id: 'asc' },
    select: TEST_BINDING_SELECT,
  });
  if (!hasSameBindings(tests, lockedTests)) {
    throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
  }
  const ownedTopicIds = new Set(topicIds);
  return {
    ownedTestIds: tests.flatMap(({ id, ownerUserId }) => (ownerUserId === userId ? [id] : [])),
    topicIds,
    topicTests: tests.flatMap(({ topicId, lineageId }) =>
      topicId !== null && ownedTopicIds.has(topicId) ? [{ topicId, lineageId }] : [],
    ),
  };
}

function hasSameBindings(left: readonly TestBinding[], right: readonly TestBinding[]): boolean {
  return (
    left.length === right.length &&
    left.every(
      (test, index) =>
        test.id === right[index].id &&
        test.ownerUserId === right[index].ownerUserId &&
        test.topicId === right[index].topicId,
    )
  );
}

// Tests inside the deleted topics become private standalone tests carrying the topics' active cases.
async function detachTopicTests(
  tx: TransactionClient,
  content: OwnedLearningContent,
  detachedAt: Date,
): Promise<void> {
  if (content.topicIds.length === 0) return;
  const topicIds = [...content.topicIds];
  const activeCases = await tx.learningTopicRestriction.findMany({
    where: { topicId: { in: topicIds }, liftedAt: null },
    select: { caseId: true, topicId: true },
  });
  const restrictions = content.topicTests.flatMap((test) =>
    activeCases
      .filter(({ topicId }) => topicId === test.topicId)
      .map(({ caseId }) => ({ caseId, lineageId: test.lineageId })),
  );
  if (restrictions.length > 0) {
    await tx.learningTestRestriction.createMany({ data: restrictions, skipDuplicates: true });
  }
  // Draft memberships reference the test's topic binding, so they go first.
  await tx.learningTopicDraftExercise.deleteMany({ where: { topicId: { in: topicIds } } });
  await tx.learningTest.updateMany({
    where: { topicId: { in: topicIds } },
    data: {
      topicId: null,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: { increment: ACCESS_REVISION_STEP },
      updatedAt: detachedAt,
    },
  });
}
