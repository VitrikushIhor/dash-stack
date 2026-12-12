import { Prisma, PrismaClient } from '@prisma/client';
import {
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type { BlockLearningTestLineageCommand } from '../../application/commands/block-learning-test-lineage.command';
import type { BlockedLearningTestLineage } from '../../application/dto/blocked-learning-test-lineage';
import type { LearningTestLineageBlockerPort } from '../../application/ports/learning-test-lineage-blocker.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
} from '../../domain/moderation/learning-moderation';
import { effectiveReviewVisibility } from '../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_PLATFORM_AUDIT } from '../../domain/platform/learning-platform-audit';
import {
  LINEAGE_IMPACT_TEST_SELECT,
  type LineageImpactTest,
} from './learning-lineage-impact-scope';
import { readLineageSubtree } from './learning-lineage-subtree';
import { orderIdsForLocking } from './learning-lock-order';
import { actorCasesWhere } from './learning-moderation-case-where';
import { readSeniorModerationRole, writeModerationReviewAudit } from './learning-moderation-review';
import { lockLearningPlatformRoles } from './learning-platform-role-lock';

type Transaction = Prisma.TransactionClient;

const WRITE_BATCH_SIZE = 500;

const BLOCK_AUDIT_SELECT = {
  actorUserId: true,
  action: true,
  targetKind: true,
  targetId: true,
  reason: true,
  details: true,
} satisfies Prisma.PlatformAuditEventSelect;

type BlockAuditEvent = Prisma.PlatformAuditEventGetPayload<{ select: typeof BLOCK_AUDIT_SELECT }>;

type SubtreeTest = {
  readonly lineageId: string;
  readonly ownerUserId: string | null;
  readonly topicId: string | null;
};

type BlockScope = {
  readonly rootLineageId: string;
  readonly scopeRevision: number;
  readonly lineageIds: string[];
  readonly topicIds: string[];
  readonly tests: readonly SubtreeTest[];
};

function isJsonObject(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: Prisma.JsonValue | undefined): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isCountAtLeast(value: Prisma.JsonValue | undefined, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
}

function isSameBlockOperation(
  event: BlockAuditEvent,
  command: BlockLearningTestLineageCommand,
): boolean {
  return [
    event.action === LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_LINEAGE_BLOCKED,
    event.actorUserId === command.actorUserId,
    event.targetKind === LEARNING_PLATFORM_AUDIT.TARGET_KIND.TEST_LINEAGE,
    event.reason === command.reason,
  ].every(Boolean);
}

function readRecordedBlock(
  details: Prisma.JsonObject,
  event: BlockAuditEvent,
  command: BlockLearningTestLineageCommand,
): BlockedLearningTestLineage | null {
  const { caseId, rootLineageId, scopeRevision, affectedTestCount } = details;
  const matchesRequest = [
    details.idempotencyKey === command.idempotencyKey,
    details.testId === command.testId,
    details.expectedScopeRevision === command.expectedScopeRevision,
    scopeRevision === command.expectedScopeRevision,
    rootLineageId === event.targetId,
  ].every(Boolean);
  if (!matchesRequest) return null;
  if (!isNonEmptyString(caseId) || !isNonEmptyString(rootLineageId)) return null;
  if (!isCountAtLeast(scopeRevision, 0) || !isCountAtLeast(affectedTestCount, 1)) return null;
  return { caseId, rootLineageId, scopeRevision, affectedTestCount };
}

// A reused idempotency key replays the recorded result only for the identical block request.
function replayedBlock(
  event: BlockAuditEvent,
  command: BlockLearningTestLineageCommand,
): BlockedLearningTestLineage {
  const recorded =
    isSameBlockOperation(event, command) && isJsonObject(event.details)
      ? readRecordedBlock(event.details, event, command)
      : null;
  if (recorded === null) {
    throw new ConflictException(LEARNING_ERRORS.LINEAGE_BLOCK_IDEMPOTENCY_KEY_REUSED);
  }
  return recorded;
}

export class PrismaLearningTestLineageBlocker implements LearningTestLineageBlockerPort {
  constructor(private readonly prisma: PrismaClient) {}

  async blockTestLineage(
    command: BlockLearningTestLineageCommand,
  ): Promise<BlockedLearningTestLineage> {
    return this.prisma.$transaction(
      async (transaction) => {
        // Exclusive, so concurrent requests with one idempotency key replay instead of racing.
        await lockLearningPlatformRoles(transaction);
        await readSeniorModerationRole(
          transaction,
          command.actorUserId,
          LEARNING_ERRORS.SENIOR_MODERATION_ROLE_REQUIRED_FOR_BLOCK,
        );
        const previousEvent = await transaction.platformAuditEvent.findFirst({
          where: {
            action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_LINEAGE_BLOCKED,
            details: { path: ['idempotencyKey'], equals: command.idempotencyKey },
          },
          select: BLOCK_AUDIT_SELECT,
        });
        if (previousEvent !== null) return replayedBlock(previousEvent, command);

        const scope = await lockBlockScope(transaction, command);
        const now = new Date();
        await assertNoActorCase(transaction, command.actorUserId, scope, now);
        const caseId = await openLineageBlockCase(transaction, command, scope, now);
        const result: BlockedLearningTestLineage = {
          caseId,
          rootLineageId: scope.rootLineageId,
          scopeRevision: scope.scopeRevision,
          affectedTestCount: scope.tests.length,
        };
        await writeModerationReviewAudit(transaction, {
          actorUserId: command.actorUserId,
          requestId: command.requestId,
          action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_LINEAGE_BLOCKED,
          targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TEST_LINEAGE,
          targetId: scope.rootLineageId,
          reason: command.reason,
          details: {
            idempotencyKey: command.idempotencyKey,
            testId: command.testId,
            expectedScopeRevision: command.expectedScopeRevision,
            ...result,
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}

// Lock order: tree root, then the subtree's topics; membership is re-read under the locks.
async function lockBlockScope(
  transaction: Transaction,
  command: BlockLearningTestLineageCommand,
): Promise<BlockScope> {
  const initialAnchor = await transaction.learningTest.findUnique({
    where: { id: command.testId },
    select: { lineageId: true, lineage: { select: { rootId: true } } },
  });
  if (initialAnchor === null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  const rootLineageId = initialAnchor.lineage.rootId;
  const scopeRevision = await lockTreeRoot(transaction, rootLineageId);
  if (scopeRevision !== command.expectedScopeRevision) {
    throw new ConflictException(LEARNING_ERRORS.LINEAGE_BLOCK_SCOPE_CHANGED);
  }
  const lineageIds = await readLineageSubtree(transaction, rootLineageId, initialAnchor.lineageId);
  if (lineageIds.length === 0) {
    throw new ConflictException(LEARNING_ERRORS.LINEAGE_BLOCK_MEMBERSHIP_CHANGED);
  }
  const initialTests = await readSubtreeTests(transaction, lineageIds);
  const topicIds = orderIdsForLocking(initialTests.flatMap(({ topicId }) => topicId ?? []));
  await lockTopicsForUpdate(transaction, topicIds);

  const anchor = await transaction.learningTest.findUnique({
    where: { id: command.testId },
    select: LINEAGE_IMPACT_TEST_SELECT,
  });
  assertBlockableAnchor(anchor, initialAnchor.lineageId, rootLineageId);
  if (anchor.ownerUserId === command.actorUserId) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_OWNED_LINEAGE_BLOCK);
  }
  const tests = await readSubtreeTests(transaction, lineageIds);
  if (tests.some(({ ownerUserId }) => ownerUserId === command.actorUserId)) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_OWNED_LINEAGE_BLOCK);
  }
  if (!hasSameMembership(initialTests, tests)) {
    throw new ConflictException(LEARNING_ERRORS.LINEAGE_BLOCK_MEMBERSHIP_CHANGED);
  }
  return { rootLineageId, scopeRevision, lineageIds, topicIds, tests };
}

async function lockTreeRoot(transaction: Transaction, rootLineageId: string): Promise<number> {
  const [root] = await transaction.$queryRaw<Array<{ treeRevision: number }>>`
    SELECT "tree_revision" AS "treeRevision"
    FROM "learning_test_lineage"
    WHERE "id" = ${rootLineageId}
    FOR UPDATE
  `;
  if (root === undefined) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  return root.treeRevision;
}

async function lockTopicsForUpdate(transaction: Transaction, topicIds: string[]): Promise<void> {
  for (let start = 0; start < topicIds.length; start += WRITE_BATCH_SIZE) {
    const batch = topicIds.slice(start, start + WRITE_BATCH_SIZE);
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "learning_topics"
      WHERE "id" IN (${Prisma.join(batch)})
      ORDER BY "id" ASC
      FOR UPDATE
    `;
  }
}

// Every lineage in the subtree holds exactly one test.
async function readSubtreeTests(
  transaction: Transaction,
  lineageIds: string[],
): Promise<SubtreeTest[]> {
  const tests = await transaction.learningTest.findMany({
    where: { lineageId: { in: lineageIds } },
    orderBy: { lineageId: 'asc' },
    select: { id: true, lineageId: true, ownerUserId: true, topicId: true },
  });
  const coveredLineages = new Set(tests.map(({ lineageId }) => lineageId));
  const isOneToOne = [
    tests.length === lineageIds.length,
    coveredLineages.size === lineageIds.length,
  ].every(Boolean);
  if (!isOneToOne) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LINEAGE_MEMBERSHIP);
  }
  return tests;
}

function assertBlockableAnchor(
  anchor: LineageImpactTest | null,
  lineageId: string,
  rootLineageId: string,
): asserts anchor is LineageImpactTest {
  const isSameLiveAnchor =
    anchor !== null &&
    [
      anchor.deletedAt === null,
      anchor.lineage.rootId === rootLineageId,
      anchor.lineageId === lineageId,
    ].every(Boolean);
  if (!isSameLiveAnchor) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  const isPublished = anchor.publishedAt !== null && anchor.currentVersionId !== null;
  const visibility = effectiveReviewVisibility(anchor.visibility, anchor.topic?.visibility);
  if (isPublished && visibility === null) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
  }
}

function hasSameMembership(
  initialTests: readonly SubtreeTest[],
  tests: readonly SubtreeTest[],
): boolean {
  return tests.every((test, index) => {
    const initial = initialTests[index];
    return initial?.lineageId === test.lineageId && initial.topicId === test.topicId;
  });
}

async function assertNoActorCase(
  transaction: Transaction,
  actorUserId: string,
  scope: BlockScope,
  now: Date,
): Promise<void> {
  const actorCase = await transaction.learningModerationCase.findFirst({
    where: actorCasesWhere(
      actorUserId,
      {
        lineageIds: { in: scope.lineageIds },
        topicIds: scope.topicIds.length === 0 ? null : { in: scope.topicIds },
      },
      now,
    ),
    select: { id: true },
  });
  if (actorCase !== null) throw new ForbiddenException(LEARNING_ERRORS.SELF_CASE_LINEAGE_BLOCK);
}

async function openLineageBlockCase(
  transaction: Transaction,
  command: BlockLearningTestLineageCommand,
  scope: BlockScope,
  now: Date,
): Promise<string> {
  const openedCase = await transaction.learningModerationCase.create({
    data: {
      scope: LEARNING_MODERATION_CASE_SCOPE.TEST_LINEAGE,
      rootLineageId: scope.rootLineageId,
      reason: command.reason,
      openedByUserId: command.actorUserId,
      openedAt: now,
      scopeRevision: scope.scopeRevision,
      state: LEARNING_MODERATION_CASE_STATE.OPEN,
    },
    select: { id: true },
  });
  const restrictions = scope.lineageIds.map((lineageId) => ({
    caseId: openedCase.id,
    lineageId,
    appliedAt: now,
  }));
  for (let start = 0; start < restrictions.length; start += WRITE_BATCH_SIZE) {
    await transaction.learningTestRestriction.createMany({
      data: restrictions.slice(start, start + WRITE_BATCH_SIZE),
    });
  }
  return openedCase.id;
}
