import { Prisma, PrismaClient } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import type { PreviewLearningTestLineageBlockImpactCommand } from '../../../application/commands/content-moderation/preview-learning-test-lineage-block-impact.command';
import type {
  LearningTestLineageImpactEntry,
  LearningTestLineageImpactPreview,
} from '../../../application/dto/content-moderation/learning-test-lineage-impact-preview';
import type { LearningTestLineageImpactPreviewReaderPort } from '../../../application/ports/content-moderation/learning-test-lineage-impact-preview.reader.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  LEARNING_TEST_VISIBILITY,
  type LearningTestVisibility,
} from '../../../domain/enums/learning-test-visibility';
import { isValidModerationReviewReason } from '../../../domain/moderation/is-valid-review-reason';
import { LEARNING_MODERATION_REVIEW } from '../../../domain/moderation/learning-moderation';
import {
  assertCanPreviewLineageAnchor,
  effectiveReviewVisibility,
  isVisibleToReviewer,
} from '../../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_ROLE,
  type LearningPlatformRole,
} from '../../../domain/platform/learning-platform-role';
import {
  isEligibleLineageImpactTest,
  isRestricted,
  LINEAGE_IMPACT_TEST_SELECT,
  type ActiveRestrictions,
  type ActorModerationCase,
  type LineageImpactEligibility,
  type LineageImpactTest,
  type ScopedModerationCase,
} from './learning-lineage-impact-scope';
import { readLineageSubtree } from './learning-lineage-subtree';
import { orderIdsForLocking } from '../learning-lock-order';
import { actorCasesWhere, retainedCasesWhere } from './learning-moderation-case-where';
import { readSeniorModerationRole, writeModerationReviewAudit } from './learning-moderation-review';
import { lockLearningPlatformRolesForRead } from '../platform-administration/learning-platform-role-lock';

type Transaction = Prisma.TransactionClient;

type PreviewScope = {
  readonly command: PreviewLearningTestLineageBlockImpactCommand;
  readonly now: Date;
  readonly role: LearningPlatformRole;
  readonly hasPrivateReviewAccess: boolean;
  readonly anchor: LineageImpactTest;
  readonly scopeRevision: number;
  readonly scopeLineageIds: string[];
};

type CandidatePage = {
  readonly candidates: readonly LineageImpactTest[];
  readonly hasNextPage: boolean;
};

// Each lineage holds one test, so blocked lineages count blocked tests.
async function countBlockedLineages(
  transaction: Transaction,
  lineageIds: readonly string[],
): Promise<number> {
  const blocked = await transaction.learningTestRestriction.groupBy({
    by: ['lineageId'],
    where: { lineageId: { in: [...lineageIds] }, liftedAt: null },
  });
  return blocked.length;
}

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
          where: { lineageId: { in: scope.scopeLineageIds } },
        });
        const blockedTestCount = await countBlockedLineages(transaction, scope.scopeLineageIds);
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
            anchorTestId: scope.anchor.id,
            anchorLineageId: scope.anchor.lineageId,
            scopeRevision: scope.scopeRevision,
            totalTestCount,
            blockedTestCount,
            returnedTestCount: entries.length,
            actorRole: scope.role,
          },
        });
        return {
          rootLineageId,
          scopeRevision: scope.scopeRevision,
          totalTestCount,
          blockedTestCount,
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
  const role = await readSeniorModerationRole(
    transaction,
    command.actorUserId,
    LEARNING_ERRORS.SENIOR_MODERATION_ROLE_REQUIRED,
  );
  const { anchor, scopeRevision } = await lockAnchor(transaction, command.testId);
  const scopeLineageIds = await readLineageSubtree(
    transaction,
    anchor.lineage.rootId,
    anchor.lineageId,
  );
  if (scopeLineageIds.length === 0) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  }
  if (anchor.ownerUserId === command.actorUserId) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_OWNED_LINEAGE_PREVIEW);
  }
  assertCanPreviewLineageAnchor(anchorVisibility(anchor), role, command.reason);
  await assertNoActorAnchorCase(transaction, command.actorUserId, scopeLineageIds, anchor, now);
  if (command.afterTestId !== null) {
    await assertCursorInScope(transaction, command.afterTestId, scopeLineageIds);
  }
  const hasPrivateReviewAccess =
    role === LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN &&
    isValidModerationReviewReason(command.reason ?? '');
  return { command, now, role, hasPrivateReviewAccess, anchor, scopeRevision, scopeLineageIds };
}

// Unpublished anchors have no visibility yet; a published one must have a reviewable visibility.
function anchorVisibility(anchor: LineageImpactTest): LearningTestVisibility | null {
  if (!isPublished(anchor)) return null;
  const visibility = effectiveReviewVisibility(anchor.visibility, anchor.topic?.visibility);
  if (visibility === null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  return visibility;
}

async function findLiveTest(transaction: Transaction, testId: string): Promise<LineageImpactTest> {
  const test = await transaction.learningTest.findUnique({
    where: { id: testId },
    select: LINEAGE_IMPACT_TEST_SELECT,
  });
  if (test === null || test.deletedAt !== null) {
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
  const initialAnchor = await findLiveTest(transaction, testId);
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
  const anchor = await findLiveTest(transaction, testId);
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
  scopeLineageIds: string[],
  anchor: LineageImpactTest,
  now: Date,
): Promise<void> {
  const actorCase = await transaction.learningModerationCase.findFirst({
    where: actorCasesWhere(
      actorUserId,
      { lineageIds: { in: scopeLineageIds }, topicIds: anchor.topicId },
      now,
    ),
    select: { id: true },
  });
  if (actorCase !== null) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_CASE_LINEAGE_PREVIEW);
  }
}

async function assertCursorInScope(
  transaction: Transaction,
  afterTestId: string,
  scopeLineageIds: readonly string[],
): Promise<void> {
  const cursorTest = await transaction.learningTest.findUnique({
    where: { id: afterTestId },
    select: { id: true, lineageId: true },
  });
  if (cursorTest === null || !scopeLineageIds.includes(cursorTest.lineageId)) {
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
  { command, scopeLineageIds, hasPrivateReviewAccess }: PreviewScope,
): Promise<CandidatePage> {
  const cursor = command.afterTestId === null ? [] : [{ id: { gt: command.afterTestId } }];
  const page = await transaction.learningTest.findMany({
    where: {
      lineageId: { in: scopeLineageIds },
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
  scopeLineageIds: readonly string[],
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
      !scopeLineageIds.includes(current.lineageId),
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
  { command, now }: PreviewScope,
  lineageIds: string[],
  topicIds: string[],
): Promise<ActorModerationCase[]> {
  if (lineageIds.length === 0) return Promise.resolve([]);
  return transaction.learningModerationCase.findMany({
    where: actorCasesWhere(
      command.actorUserId,
      { lineageIds: { in: lineageIds }, topicIds: topicIds.length === 0 ? null : { in: topicIds } },
      now,
    ),
    select: {
      scope: true,
      state: true,
      evidenceExpiresAt: true,
      rootLineageId: true,
      topicId: true,
      testRestrictions: {
        where: { lineageId: { in: lineageIds } },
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
  const lineageIds = deletedTests.map(({ lineageId }) => lineageId);
  return transaction.learningModerationCase.findMany({
    where: retainedCasesWhere(
      { lineageIds: { in: lineageIds }, topicIds: topicIds.length === 0 ? null : { in: topicIds } },
      now,
    ),
    select: {
      scope: true,
      state: true,
      evidenceExpiresAt: true,
      rootLineageId: true,
      topicId: true,
      testRestrictions: { where: { lineageId: { in: lineageIds } }, select: { lineageId: true } },
    },
  });
}

async function readEntries(
  transaction: Transaction,
  scope: PreviewScope,
  candidates: readonly LineageImpactTest[],
): Promise<LearningTestLineageImpactEntry[]> {
  const locked = await lockCandidates(transaction, scope.scopeLineageIds, candidates);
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
