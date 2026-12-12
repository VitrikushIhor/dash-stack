import { Prisma, PrismaClient } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type { PreviewLearningTestLineageBlockImpactCommand } from '../../application/commands/preview-learning-test-lineage-block-impact.command';
import type {
  LearningTestLineageImpactEntry,
  LearningTestLineageImpactPreview,
} from '../../application/dto/learning-test-lineage-impact-preview';
import type { LearningTestLineageImpactPreviewReaderPort } from '../../application/ports/learning-test-lineage-impact-preview.reader.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from '../../domain/moderation/learning-moderation';
import {
  assertCanReviewVisibility,
  effectiveReviewVisibility,
  isVisibleToReviewer,
} from '../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_PLATFORM_AUDIT } from '../../domain/platform/learning-platform-audit';
import {
  isSeniorModerationRole,
  LEARNING_PLATFORM_ROLE,
  type LearningPlatformRole,
} from '../../domain/platform/learning-platform-role';
import {
  actorCasesWhere,
  isEligibleLineageImpactTest,
  isRestricted,
  LINEAGE_IMPACT_TEST_SELECT,
  retainedCasesWhere,
  type ActiveRestrictions,
  type ActorModerationCase,
  type LineageImpactEligibility,
  type LineageImpactTest,
  type ScopedModerationCase,
} from './learning-lineage-impact-scope';
import { orderIdsForLocking } from './learning-lock-order';
import { writeModerationReviewAudit } from './learning-moderation-review';
import { lockLearningPlatformRolesForRead } from './learning-platform-role-lock';

type Transaction = Prisma.TransactionClient;

type PreviewScope = {
  readonly command: PreviewLearningTestLineageBlockImpactCommand;
  readonly now: Date;
  readonly role: LearningPlatformRole;
  readonly hasPrivateReviewAccess: boolean;
  readonly anchor: LineageImpactTest;
  readonly scopeRevision: number;
};

type CandidatePage = {
  readonly candidates: readonly LineageImpactTest[];
  readonly hasNextPage: boolean;
};

const SHARED_VISIBILITIES = [LEARNING_TEST_VISIBILITY.PUBLIC, LEARNING_TEST_VISIBILITY.UNLISTED];

export class PrismaLearningTestLineageImpactPreviewReader implements LearningTestLineageImpactPreviewReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async previewLineageBlockImpact(
    command: PreviewLearningTestLineageBlockImpactCommand,
  ): Promise<LearningTestLineageImpactPreview> {
    return this.prisma.$transaction(
      async (transaction) => {
        const scope = await openPreviewScope(transaction, command);
        const rootLineageId = scope.anchor.lineage.rootId;
        const totalTestCount = await transaction.learningTest.count({
          where: { lineage: { rootId: rootLineageId } },
        });
        const { candidates, hasNextPage } = await readCandidatePage(transaction, scope);
        const entries = await readEntries(transaction, scope, candidates);
        await writeModerationReviewAudit(transaction, {
          actorUserId: command.actorUserId,
          requestId: command.requestId,
          action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_LINEAGE_BLOCK_PREVIEWED,
          targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TEST_LINEAGE,
          targetId: rootLineageId,
          reason: previewAuditReason(scope),
          details: {
            scopeRevision: scope.scopeRevision,
            totalTestCount,
            returnedTestCount: entries.length,
            actorRole: scope.role,
          },
        });
        return {
          rootLineageId,
          scopeRevision: scope.scopeRevision,
          totalTestCount,
          entries,
          hasNextPage,
          endCursor: candidates.slice(-1)[0]?.id ?? null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}

async function openPreviewScope(
  transaction: Transaction,
  command: PreviewLearningTestLineageBlockImpactCommand,
): Promise<PreviewScope> {
  const now = new Date();
  await lockLearningPlatformRolesForRead(transaction);
  const role = await readSeniorModerationRole(transaction, command.actorUserId);
  const { anchor, scopeRevision } = await lockAnchor(transaction, command.testId);
  if (anchor.ownerUserId === command.actorUserId) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_OWNED_LINEAGE_PREVIEW);
  }
  const visibility = effectiveReviewVisibility(anchor.visibility, anchor.topic?.visibility);
  if (visibility === null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  assertCanReviewVisibility(visibility, role, command.reason);
  await assertNoActorAnchorCase(transaction, command.actorUserId, anchor, now);
  if (anchor.deletedAt !== null) await assertDeletedAnchorRetained(transaction, anchor, now);
  if (command.afterTestId !== null) {
    await assertCursorInLineage(transaction, command.afterTestId, anchor.lineage.rootId);
  }
  const hasPrivateReviewAccess =
    role === LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN &&
    isValidModerationReviewReason(command.reason ?? '');
  return { command, now, role, hasPrivateReviewAccess, anchor, scopeRevision };
}

async function readSeniorModerationRole(
  transaction: Transaction,
  actorUserId: string,
): Promise<LearningPlatformRole> {
  const assignment = await transaction.platformRoleAssignment.findUnique({
    where: { userId: actorUserId },
    select: { role: true },
  });
  if (!isSeniorModerationRole(assignment?.role)) {
    throw new ForbiddenException(LEARNING_ERRORS.SENIOR_MODERATION_ROLE_REQUIRED);
  }
  return assignment.role;
}

async function findPublishedTest(
  transaction: Transaction,
  testId: string,
): Promise<LineageImpactTest> {
  const test = await transaction.learningTest.findUnique({
    where: { id: testId },
    select: LINEAGE_IMPACT_TEST_SELECT,
  });
  if (test === null || !isPublished(test)) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  }
  return test;
}

function isPublished(test: LineageImpactTest): boolean {
  return test.publishedAt !== null && test.currentVersionId !== null;
}

// Lock order: lineage root, topic, then the anchor test; re-read so the scope cannot drift.
async function lockAnchor(
  transaction: Transaction,
  testId: string,
): Promise<{ anchor: LineageImpactTest; scopeRevision: number }> {
  const initialAnchor = await findPublishedTest(transaction, testId);
  const [root] = await transaction.$queryRaw<Array<{ treeRevision: number }>>`
    SELECT "tree_revision" AS "treeRevision"
    FROM "learning_test_lineage"
    WHERE "id" = ${initialAnchor.lineage.rootId}
    FOR SHARE
  `;
  if (root === undefined) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  if (initialAnchor.topicId !== null) {
    await lockTopicsForShare(transaction, [initialAnchor.topicId]);
  }
  await lockTestsForShare(transaction, [initialAnchor.id]);
  const anchor = await findPublishedTest(transaction, testId);
  const scopeChanged = [
    anchor.lineage.rootId !== initialAnchor.lineage.rootId,
    anchor.topicId !== initialAnchor.topicId,
  ].some(Boolean);
  if (scopeChanged) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
  }
  return { anchor, scopeRevision: root.treeRevision };
}

async function lockTopicsForShare(transaction: Transaction, topicIds: string[]): Promise<void> {
  if (topicIds.length === 0) return;
  await transaction.$queryRaw`
    SELECT "id"
    FROM "learning_topics"
    WHERE "id" IN (${Prisma.join(topicIds)})
    ORDER BY "id"
    FOR SHARE
  `;
}

async function lockTestsForShare(transaction: Transaction, testIds: string[]): Promise<void> {
  if (testIds.length === 0) return;
  await transaction.$queryRaw`
    SELECT "id"
    FROM "learning_tests"
    WHERE "id" IN (${Prisma.join(testIds)})
    ORDER BY "id"
    FOR SHARE
  `;
}

async function assertNoActorAnchorCase(
  transaction: Transaction,
  actorUserId: string,
  anchor: LineageImpactTest,
  now: Date,
): Promise<void> {
  const actorCase = await transaction.learningModerationCase.findFirst({
    where: actorCasesWhere(
      actorUserId,
      {
        rootLineageId: anchor.lineage.rootId,
        lineageId: anchor.lineageId,
        topicId: anchor.topicId,
      },
      now,
    ),
    select: { id: true },
  });
  if (actorCase !== null) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_CASE_LINEAGE_PREVIEW);
  }
}

async function assertDeletedAnchorRetained(
  transaction: Transaction,
  anchor: LineageImpactTest,
  now: Date,
): Promise<void> {
  const [restrictions, retainedCase] = await Promise.all([
    readActiveRestrictions(transaction, [anchor.lineageId], topicIdsOf([anchor])),
    transaction.learningModerationCase.findFirst({
      where: retainedCasesWhere(
        {
          rootLineageId: anchor.lineage.rootId,
          lineageId: anchor.lineageId,
          topicId: anchor.topicId,
        },
        now,
      ),
      select: { id: true },
    }),
  ]);
  if (retainedCase === null && !isRestricted(anchor, restrictions)) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  }
}

async function assertCursorInLineage(
  transaction: Transaction,
  afterTestId: string,
  rootLineageId: string,
): Promise<void> {
  const cursorTest = await transaction.learningTest.findUnique({
    where: { id: afterTestId },
    select: { id: true, lineage: { select: { rootId: true } } },
  });
  if (cursorTest?.lineage.rootId !== rootLineageId) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
  }
}

function visibilityFilters(hasPrivateReviewAccess: boolean): Prisma.LearningTestWhereInput[] {
  const shared = { in: SHARED_VISIBILITIES };
  const filters: Prisma.LearningTestWhereInput[] = [
    { visibility: shared },
    { visibility: null, topic: { is: { visibility: shared } } },
  ];
  if (!hasPrivateReviewAccess) return filters;
  const restricted = LEARNING_TEST_VISIBILITY.PRIVATE;
  return [
    ...filters,
    { visibility: restricted },
    { visibility: null, topic: { is: { visibility: restricted } } },
  ];
}

async function readCandidatePage(
  transaction: Transaction,
  { command, anchor, hasPrivateReviewAccess }: PreviewScope,
): Promise<CandidatePage> {
  const cursor = command.afterTestId === null ? [] : [{ id: { gt: command.afterTestId } }];
  const page = await transaction.learningTest.findMany({
    where: {
      lineage: { rootId: anchor.lineage.rootId },
      publishedAt: { not: null },
      currentVersionId: { not: null },
      OR: visibilityFilters(hasPrivateReviewAccess),
      AND: [
        { OR: [{ ownerUserId: null }, { ownerUserId: { not: command.actorUserId } }] },
        ...cursor,
      ],
    },
    orderBy: { id: 'asc' },
    take: command.first + 1,
    select: LINEAGE_IMPACT_TEST_SELECT,
  });
  return { candidates: page.slice(0, command.first), hasNextPage: page.length > command.first };
}

// Locks the page's topics then tests and re-reads them, dropping rows deleted meanwhile.
async function lockCandidates(
  transaction: Transaction,
  rootLineageId: string,
  candidates: readonly LineageImpactTest[],
): Promise<LineageImpactTest[]> {
  if (candidates.length === 0) return [];
  const candidateIds = orderIdsForLocking(candidates.map(({ id }) => id));
  await lockTopicsForShare(transaction, orderIdsForLocking(topicIdsOf(candidates)));
  await lockTestsForShare(transaction, candidateIds);
  const locked = await transaction.learningTest.findMany({
    where: { id: { in: candidateIds } },
    select: LINEAGE_IMPACT_TEST_SELECT,
  });
  const lockedById = new Map(locked.map((test) => [test.id, test]));
  return candidates.flatMap((candidate) => {
    const current = lockedById.get(candidate.id);
    if (current === undefined) return [];
    const moved = [
      current.lineage.rootId !== rootLineageId,
      current.topicId !== candidate.topicId,
    ].some(Boolean);
    if (moved) throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
    return [current];
  });
}

async function readEligibility(
  transaction: Transaction,
  scope: PreviewScope,
  tests: readonly LineageImpactTest[],
): Promise<LineageImpactEligibility> {
  const lineageIds = tests.map(({ lineageId }) => lineageId);
  const topicIds = topicIdsOf(tests);
  const [actorCases, restrictions, retentionCases] = await Promise.all([
    readActorCases(transaction, scope, lineageIds, topicIds),
    readActiveRestrictions(transaction, lineageIds, topicIds),
    readRetentionCases(
      transaction,
      tests.filter((test) => test.deletedAt !== null),
      scope.now,
    ),
  ]);
  return {
    actorUserId: scope.command.actorUserId,
    now: scope.now,
    hasPrivateReviewAccess: scope.hasPrivateReviewAccess,
    restrictions,
    retentionCases,
    actorCases,
  };
}

function readActorCases(
  transaction: Transaction,
  { command, anchor, now }: PreviewScope,
  lineageIds: string[],
  topicIds: string[],
): Promise<ActorModerationCase[]> {
  if (lineageIds.length === 0) return Promise.resolve([]);
  return transaction.learningModerationCase.findMany({
    where: actorCasesWhere(
      command.actorUserId,
      {
        rootLineageId: anchor.lineage.rootId,
        lineageId: { in: lineageIds },
        topicId: topicIds.length === 0 ? null : { in: topicIds },
      },
      now,
    ),
    select: {
      scope: true,
      state: true,
      evidenceExpiresAt: true,
      rootLineageId: true,
      topicId: true,
      testRestrictions: {
        where: { lineageId: { in: lineageIds }, liftedAt: null },
        select: { lineageId: true },
      },
      topicRestrictions: {
        where: { topicId: { in: topicIds }, liftedAt: null },
        select: { topicId: true },
      },
    },
  });
}

async function readActiveRestrictions(
  transaction: Transaction,
  lineageIds: string[],
  topicIds: string[],
): Promise<ActiveRestrictions> {
  const [testRestrictions, topicRestrictions] = await Promise.all([
    lineageIds.length === 0
      ? []
      : transaction.learningTestRestriction.findMany({
          where: { lineageId: { in: lineageIds }, liftedAt: null },
          select: { lineageId: true },
        }),
    topicIds.length === 0
      ? []
      : transaction.learningTopicRestriction.findMany({
          where: { topicId: { in: topicIds }, liftedAt: null },
          select: { topicId: true },
        }),
  ]);
  return {
    lineageIds: new Set(testRestrictions.map(({ lineageId }) => lineageId)),
    topicIds: new Set(topicRestrictions.map(({ topicId }) => topicId)),
  };
}

function readRetentionCases(
  transaction: Transaction,
  deletedTests: readonly LineageImpactTest[],
  now: Date,
): Promise<ScopedModerationCase[]> {
  if (deletedTests.length === 0) return Promise.resolve([]);
  const topicIds = topicIdsOf(deletedTests);
  return transaction.learningModerationCase.findMany({
    where: retainedCasesWhere(
      {
        rootLineageId: { in: [...new Set(deletedTests.map(({ lineage }) => lineage.rootId))] },
        lineageId: { in: deletedTests.map(({ lineageId }) => lineageId) },
        topicId: topicIds.length === 0 ? null : { in: topicIds },
      },
      now,
    ),
    select: {
      scope: true,
      state: true,
      evidenceExpiresAt: true,
      rootLineageId: true,
      topicId: true,
    },
  });
}

async function readEntries(
  transaction: Transaction,
  scope: PreviewScope,
  candidates: readonly LineageImpactTest[],
): Promise<LearningTestLineageImpactEntry[]> {
  const locked = await lockCandidates(transaction, scope.anchor.lineage.rootId, candidates);
  const eligibility = await readEligibility(transaction, scope, locked);
  const eligibleTests = locked.filter((test) => isEligibleLineageImpactTest(test, eligibility));
  if (eligibleTests.length === 0) return [];
  const versions = await transaction.learningTestVersion.findMany({
    where: { id: { in: eligibleTests.flatMap(({ currentVersionId }) => currentVersionId ?? []) } },
    select: { id: true, testId: true, title: true },
  });
  const versionsById = new Map(versions.map((version) => [version.id, version]));
  return eligibleTests.map((test) =>
    toEntry(test, versionsById, eligibility.restrictions, scope.hasPrivateReviewAccess),
  );
}

function toEntry(
  test: LineageImpactTest,
  versionsById: ReadonlyMap<string, { testId: string; title: string }>,
  restrictions: ActiveRestrictions,
  hasPrivateReviewAccess: boolean,
): LearningTestLineageImpactEntry {
  const version = versionsById.get(test.currentVersionId ?? '');
  const visibility = effectiveReviewVisibility(test.visibility, test.topic?.visibility);
  const isConsistent = [
    version?.testId === test.id,
    isVisibleToReviewer(visibility, hasPrivateReviewAccess),
  ].every(Boolean);
  if (!isConsistent || version === undefined || visibility === null) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
  }
  return {
    testId: test.id,
    title: version.title,
    authorUserId: test.ownerUserId,
    visibility,
    isRestricted: isRestricted(test, restrictions),
  };
}

function topicIdsOf(tests: readonly LineageImpactTest[]): string[] {
  return tests.flatMap(({ topicId }) => topicId ?? []);
}

function previewAuditReason({ hasPrivateReviewAccess, command }: PreviewScope): string {
  if (hasPrivateReviewAccess) return (command.reason ?? '').trim();
  return LEARNING_MODERATION_REVIEW.PUBLIC_LINEAGE_PREVIEW_REASON;
}
