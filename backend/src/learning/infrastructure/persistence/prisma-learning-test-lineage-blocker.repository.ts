import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import {
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type {
  BlockLearningTestLineageCommand,
  BlockedLearningTestLineage,
  LearningTestLineageBlockerPort,
} from '../../application/ports/learning-test-lineage-blocker.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { collectLearningLineageSubtree } from '../../domain/moderation/collect-learning-lineage-subtree';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';

const blockAction = 'LEARNING_TEST_LINEAGE_BLOCKED';

type BlockAuditEvent = {
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly details: Prisma.JsonValue;
};

function parseIdempotentResult(
  event: BlockAuditEvent,
  command: BlockLearningTestLineageCommand,
): BlockedLearningTestLineage {
  const details = event.details;
  if (
    event.action !== blockAction ||
    event.actorUserId !== command.actorUserId ||
    event.targetKind !== 'LEARNING_TEST_LINEAGE' ||
    event.reason !== command.reason ||
    typeof details !== 'object' ||
    details === null ||
    Array.isArray(details)
  ) {
    throw new ConflictException('Idempotency key was already used for a different operation');
  }
  const record = details as Record<string, Prisma.JsonValue>;
  if (
    record.idempotencyKey !== command.idempotencyKey ||
    record.testId !== command.testId ||
    record.expectedScopeRevision !== command.expectedScopeRevision ||
    typeof record.caseId !== 'string' ||
    record.caseId.length === 0 ||
    typeof record.rootLineageId !== 'string' ||
    record.rootLineageId.length === 0 ||
    typeof record.scopeRevision !== 'number' ||
    !Number.isSafeInteger(record.scopeRevision) ||
    record.scopeRevision < 0 ||
    record.scopeRevision !== command.expectedScopeRevision ||
    typeof record.affectedTestCount !== 'number' ||
    !Number.isSafeInteger(record.affectedTestCount) ||
    record.affectedTestCount < 1 ||
    event.targetId !== record.rootLineageId
  ) {
    throw new ConflictException('Idempotency key was already used for a different operation');
  }
  return {
    caseId: record.caseId,
    rootLineageId: record.rootLineageId,
    scopeRevision: record.scopeRevision,
    affectedTestCount: record.affectedTestCount,
  };
}

export class PrismaLearningTestLineageBlocker implements LearningTestLineageBlockerPort {
  constructor(private readonly prisma: PrismaClient) {}

  async blockTestLineage(
    command: BlockLearningTestLineageCommand,
  ): Promise<BlockedLearningTestLineage> {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
        const assignment = await transaction.platformRoleAssignment.findUnique({
          where: { userId: command.actorUserId },
          select: { role: true },
        });
        const role = assignment?.role;
        if (role !== 'SENIOR_MODERATOR' && role !== 'PLATFORM_ADMIN') {
          throw new ForbiddenException('Senior moderator role required to block a test lineage');
        }

        const previousEvent = await transaction.platformAuditEvent.findFirst({
          where: {
            action: blockAction,
            details: { path: ['idempotencyKey'], equals: command.idempotencyKey },
          },
          select: {
            actorUserId: true,
            action: true,
            targetKind: true,
            targetId: true,
            reason: true,
            details: true,
          },
        });
        if (previousEvent !== null) return parseIdempotentResult(previousEvent, command);

        const initialAnchor = await transaction.learningTest.findUnique({
          where: { id: command.testId },
          select: { id: true, lineageId: true, lineage: { select: { rootId: true } } },
        });
        if (initialAnchor === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const rootLineageId = initialAnchor.lineage.rootId;
        const lockedRoots = await transaction.$queryRaw<Array<{ treeRevision: number }>>`
          SELECT "tree_revision" AS "treeRevision"
          FROM "learning_test_lineage"
          WHERE "id" = ${rootLineageId}
          FOR UPDATE
        `;
        const root = lockedRoots[0];
        if (root === undefined) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (root.treeRevision !== command.expectedScopeRevision) {
          throw new ConflictException(
            'Lineage changed; refresh the impact preview before blocking',
          );
        }

        const treeLineages = await transaction.learningLineage.findMany({
          where: { rootId: rootLineageId },
          orderBy: { id: 'asc' },
          select: { id: true, parentId: true },
        });
        const lineageIds = collectLearningLineageSubtree(treeLineages, initialAnchor.lineageId);
        if (lineageIds.length === 0) {
          throw new ConflictException('Lineage membership changed; refresh the impact preview');
        }
        const initialTests = await transaction.learningTest.findMany({
          where: { lineageId: { in: lineageIds } },
          orderBy: { lineageId: 'asc' },
          select: { id: true, lineageId: true, ownerUserId: true, topicId: true },
        });
        if (
          initialTests.length !== lineageIds.length ||
          new Set(initialTests.map(({ lineageId }) => lineageId)).size !== lineageIds.length
        ) {
          throw new InternalErrorException('Test lineage membership is inconsistent');
        }
        const topicIds = [
          ...new Set(initialTests.flatMap(({ topicId }) => (topicId === null ? [] : [topicId]))),
        ].sort();
        const lockBatchSize = 500;
        for (let start = 0; start < topicIds.length; start += lockBatchSize) {
          const topicBatch = topicIds.slice(start, start + lockBatchSize);
          await transaction.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "learning_topics"
            WHERE "id" IN (${Prisma.join(topicBatch)})
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }
        const anchor = await transaction.learningTest.findUnique({
          where: { id: command.testId },
          select: {
            id: true,
            lineageId: true,
            ownerUserId: true,
            visibility: true,
            publishedAt: true,
            currentVersionId: true,
            deletedAt: true,
            topicId: true,
            lineage: { select: { rootId: true } },
            topic: { select: { visibility: true } },
          },
        });
        if (
          anchor === null ||
          anchor.deletedAt !== null ||
          anchor.lineage.rootId !== rootLineageId ||
          anchor.lineageId !== initialAnchor.lineageId
        ) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (anchor.ownerUserId === command.actorUserId) {
          throw new ForbiddenException('Staff cannot block a lineage containing their own test');
        }
        const anchorVisibility = anchor.visibility ?? anchor.topic?.visibility;
        const anchorIsPublished = anchor.publishedAt !== null && anchor.currentVersionId !== null;
        if (
          anchorIsPublished &&
          anchorVisibility !== LEARNING_TEST_VISIBILITY.PUBLIC &&
          anchorVisibility !== LEARNING_TEST_VISIBILITY.UNLISTED &&
          anchorVisibility !== LEARNING_TEST_VISIBILITY.PRIVATE
        ) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const tests = await transaction.learningTest.findMany({
          where: { lineageId: { in: lineageIds } },
          orderBy: { lineageId: 'asc' },
          select: {
            id: true,
            lineageId: true,
            ownerUserId: true,
            topicId: true,
            currentVersionId: true,
            publishedAt: true,
          },
        });
        if (
          tests.length !== lineageIds.length ||
          new Set(tests.map(({ lineageId }) => lineageId)).size !== lineageIds.length
        ) {
          throw new InternalErrorException('Test lineage membership is inconsistent');
        }
        if (tests.some(({ ownerUserId }) => ownerUserId === command.actorUserId)) {
          throw new ForbiddenException('Staff cannot block a lineage containing their own test');
        }

        const now = new Date();
        if (
          tests.length !== initialTests.length ||
          tests.some(
            (test, index) =>
              test.lineageId !== initialTests[index]?.lineageId ||
              test.topicId !== initialTests[index]?.topicId,
          )
        ) {
          throw new ConflictException('Lineage membership changed; refresh the impact preview');
        }
        const actorOpenedRelatedCase = await transaction.learningModerationCase.findFirst({
          where: {
            openedByUserId: command.actorUserId,
            OR: [
              {
                testRestrictions: { some: { lineageId: { in: lineageIds } } },
                OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
              },
              {
                scope: 'TEST',
                rootLineageId: { in: lineageIds },
                OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
              },
              { testRestrictions: { some: { lineageId: { in: lineageIds }, liftedAt: null } } },
              ...(topicIds.length === 0
                ? []
                : [
                    {
                      scope: 'TOPIC',
                      topicId: { in: topicIds },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      topicRestrictions: { some: { topicId: { in: topicIds }, liftedAt: null } },
                    },
                  ]),
            ],
          },
          select: { id: true },
        });
        if (actorOpenedRelatedCase !== null) {
          throw new ForbiddenException('Staff cannot adjudicate a case they opened');
        }

        const openedCase = await transaction.learningModerationCase.create({
          data: {
            scope: 'TEST_LINEAGE',
            rootLineageId,
            reason: command.reason,
            openedByUserId: command.actorUserId,
            openedAt: now,
            scopeRevision: root.treeRevision,
            state: 'OPEN',
          },
          select: { id: true },
        });
        const restrictions = lineageIds.map((lineageId) => ({
          caseId: openedCase.id,
          lineageId,
          appliedAt: now,
        }));
        for (let start = 0; start < restrictions.length; start += lockBatchSize) {
          await transaction.learningTestRestriction.createMany({
            data: restrictions.slice(start, start + lockBatchSize),
          });
        }
        const evidence = tests.flatMap((test) =>
          test.publishedAt !== null &&
          test.publishedAt !== undefined &&
          typeof test.currentVersionId === 'string'
            ? [{ caseId: openedCase.id, testVersionId: test.currentVersionId }]
            : [],
        );
        for (let start = 0; start < evidence.length; start += lockBatchSize) {
          await transaction.learningEvidence.createMany({
            data: evidence.slice(start, start + lockBatchSize),
          });
        }

        const result: BlockedLearningTestLineage = {
          caseId: openedCase.id,
          rootLineageId,
          scopeRevision: root.treeRevision,
          affectedTestCount: tests.length,
        };
        await transaction.platformAuditEvent.create({
          data: {
            actorUserId: command.actorUserId,
            actorKey: `user:${command.actorUserId}`,
            action: blockAction,
            targetKind: 'LEARNING_TEST_LINEAGE',
            targetId: rootLineageId,
            reason: command.reason,
            requestId: command.requestId,
            occurredAt: now,
            expiresAt: addYears(now, 1),
            details: {
              idempotencyKey: command.idempotencyKey,
              testId: command.testId,
              expectedScopeRevision: command.expectedScopeRevision,
              caseId: result.caseId,
              rootLineageId: result.rootLineageId,
              scopeRevision: result.scopeRevision,
              affectedTestCount: result.affectedTestCount,
            } satisfies Prisma.InputJsonObject,
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
