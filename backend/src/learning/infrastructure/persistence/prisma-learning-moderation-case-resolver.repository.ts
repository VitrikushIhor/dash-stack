import { Prisma, PrismaClient } from '@prisma/client';
import { addDays, addYears } from 'date-fns';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type {
  LearningModerationCaseResolverPort,
  ResolveLearningModerationCaseCommand,
  ResolvedLearningModerationCase,
} from '../../application/ports/learning-moderation-case-resolver.port';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';

const resolveAction = 'LEARNING_MODERATION_CASE_RESOLVED';
const retentionDays = 30;
const lockBatchSize = 500;

type ResolveAuditEvent = {
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly details: Prisma.JsonValue;
};

function chunks<T>(values: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

function parseReplay(
  event: ResolveAuditEvent,
  command: ResolveLearningModerationCaseCommand,
): ResolvedLearningModerationCase {
  const details = event.details;
  if (
    event.action !== resolveAction ||
    event.actorUserId !== command.actorUserId ||
    event.targetKind !== 'LEARNING_MODERATION_CASE' ||
    event.targetId !== command.caseId ||
    event.reason !== command.reason ||
    typeof details !== 'object' ||
    details === null ||
    Array.isArray(details)
  ) {
    throw new ConflictException('Idempotency key was already used for a different operation');
  }
  const record = details as Record<string, Prisma.JsonValue>;
  if (
    record.caseId !== command.caseId ||
    record.idempotencyKey !== command.idempotencyKey ||
    typeof record.closedAt !== 'string' ||
    typeof record.evidenceExpiresAt !== 'string' ||
    typeof record.liftedTestRestrictionCount !== 'number' ||
    !Number.isSafeInteger(record.liftedTestRestrictionCount) ||
    record.liftedTestRestrictionCount < 0 ||
    typeof record.liftedTopicRestrictionCount !== 'number' ||
    !Number.isSafeInteger(record.liftedTopicRestrictionCount) ||
    record.liftedTopicRestrictionCount < 0
  ) {
    throw new ConflictException('Idempotency key was already used for a different operation');
  }
  const closedAt = new Date(record.closedAt);
  const evidenceExpiresAt = new Date(record.evidenceExpiresAt);
  if (Number.isNaN(closedAt.getTime()) || Number.isNaN(evidenceExpiresAt.getTime())) {
    throw new ConflictException('Idempotency key was already used for a different operation');
  }
  return {
    caseId: command.caseId,
    state: 'CLOSED',
    closedAt,
    evidenceExpiresAt,
    liftedTestRestrictionCount: record.liftedTestRestrictionCount,
    liftedTopicRestrictionCount: record.liftedTopicRestrictionCount,
  };
}

export class PrismaLearningModerationCaseResolverRepository implements LearningModerationCaseResolverPort {
  constructor(private readonly prisma: PrismaClient) {}

  async resolveCase(
    command: ResolveLearningModerationCaseCommand,
  ): Promise<ResolvedLearningModerationCase> {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
        const assignment = await transaction.platformRoleAssignment.findUnique({
          where: { userId: command.actorUserId },
          select: { role: true },
        });
        if (assignment?.role !== 'SENIOR_MODERATOR' && assignment?.role !== 'PLATFORM_ADMIN') {
          throw new ForbiddenException(
            'Senior moderator role required to resolve a moderation case',
          );
        }

        const previousEvent = await transaction.platformAuditEvent.findFirst({
          where: {
            action: resolveAction,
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
        if (previousEvent !== null) return parseReplay(previousEvent, command);

        const lockedCase = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "learning_moderation_cases"
          WHERE "id" = ${command.caseId}
          FOR UPDATE
        `;
        if (lockedCase.length === 0)
          throw new NotFoundException('Learning moderation case not found');

        const moderationCase = await transaction.learningModerationCase.findUnique({
          where: { id: command.caseId },
          select: {
            id: true,
            scope: true,
            rootLineageId: true,
            topicId: true,
            openedByUserId: true,
            state: true,
            testRestrictions: {
              where: { liftedAt: null },
              select: { lineageId: true },
            },
            topicRestrictions: {
              where: { liftedAt: null },
              select: { topicId: true },
            },
          },
        });
        if (moderationCase === null)
          throw new NotFoundException('Learning moderation case not found');
        if (moderationCase.state !== 'OPEN') {
          throw new ConflictException('Only open moderation cases can be resolved');
        }
        if (!['TEST', 'TEST_LINEAGE', 'TOPIC'].includes(moderationCase.scope)) {
          throw new ConflictException('Moderation case scope cannot be resolved');
        }
        if (moderationCase.openedByUserId === command.actorUserId) {
          throw new ForbiddenException('Staff cannot resolve a moderation case they opened');
        }

        const lineageIds = [
          ...new Set([
            ...moderationCase.testRestrictions.map(({ lineageId }) => lineageId),
            ...(moderationCase.scope === 'TEST' && moderationCase.rootLineageId !== null
              ? [moderationCase.rootLineageId]
              : []),
          ]),
        ].sort();
        const lineages =
          lineageIds.length === 0
            ? []
            : await Promise.all(
                chunks(lineageIds, lockBatchSize).map((lineageBatch) =>
                  transaction.learningLineage.findMany({
                    where: { id: { in: lineageBatch } },
                    select: { id: true, rootId: true },
                  }),
                ),
              ).then((batches) => batches.flat());
        const rootIds = [...new Set(lineages.map(({ rootId }) => rootId))].sort();
        for (const rootBatch of chunks(rootIds, lockBatchSize)) {
          await transaction.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "learning_test_lineage"
            WHERE "id" IN (${Prisma.join(rootBatch)})
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }

        const scopedTests = await Promise.all(
          chunks(lineageIds, lockBatchSize).map((lineageBatch) =>
            transaction.learningTest.findMany({
              where: { lineageId: { in: lineageBatch } },
              select: { ownerUserId: true, topicId: true },
            }),
          ),
        ).then((batches) => batches.flat());
        const topicIds = [
          ...new Set([
            ...moderationCase.topicRestrictions.map(({ topicId }) => topicId),
            ...(moderationCase.topicId === null ? [] : [moderationCase.topicId]),
            ...scopedTests.flatMap(({ topicId }) => (topicId === null ? [] : [topicId])),
          ]),
        ].sort();
        for (const topicBatch of chunks(topicIds, lockBatchSize)) {
          await transaction.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "learning_topics"
            WHERE "id" IN (${Prisma.join(topicBatch)})
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }

        const topicScopedTests =
          moderationCase.scope !== 'TOPIC' || topicIds.length === 0
            ? []
            : await Promise.all(
                chunks(topicIds, lockBatchSize).map((topicBatch) =>
                  transaction.learningTest.findMany({
                    where: { topicId: { in: topicBatch } },
                    select: { ownerUserId: true },
                  }),
                ),
              ).then((batches) => batches.flat());
        const [topicOwners, directlyTargetedTests] = await Promise.all([
          topicIds.length === 0
            ? Promise.resolve([])
            : Promise.all(
                chunks(topicIds, lockBatchSize).map((topicBatch) =>
                  transaction.learningTopic.findMany({
                    where: { id: { in: topicBatch } },
                    select: { ownerUserId: true },
                  }),
                ),
              ).then((batches) => batches.flat()),
          moderationCase.scope === 'TEST' && moderationCase.rootLineageId !== null
            ? transaction.learningTest.findMany({
                where: { lineageId: moderationCase.rootLineageId },
                select: { ownerUserId: true },
              })
            : Promise.resolve([]),
        ]);
        if (
          topicOwners.some(({ ownerUserId }) => ownerUserId === command.actorUserId) ||
          scopedTests.some(({ ownerUserId }) => ownerUserId === command.actorUserId) ||
          topicScopedTests.some(({ ownerUserId }) => ownerUserId === command.actorUserId) ||
          directlyTargetedTests.some(({ ownerUserId }) => ownerUserId === command.actorUserId)
        ) {
          throw new ForbiddenException('Staff cannot resolve a case concerning their own content');
        }

        const now = new Date();
        const evidenceExpiresAt = addDays(now, retentionDays);
        const testLift = await transaction.learningTestRestriction.updateMany({
          where: { caseId: command.caseId, liftedAt: null },
          data: { liftedAt: now, liftedByUserId: command.actorUserId, liftReason: command.reason },
        });
        const topicLift = await transaction.learningTopicRestriction.updateMany({
          where: { caseId: command.caseId, liftedAt: null },
          data: { liftedAt: now, liftedByUserId: command.actorUserId, liftReason: command.reason },
        });
        await transaction.learningModerationCase.update({
          where: { id: command.caseId },
          data: { state: 'CLOSED', closedAt: now, evidenceExpiresAt },
        });
        const result: ResolvedLearningModerationCase = {
          caseId: command.caseId,
          state: 'CLOSED',
          closedAt: now,
          evidenceExpiresAt,
          liftedTestRestrictionCount: testLift.count,
          liftedTopicRestrictionCount: topicLift.count,
        };
        await transaction.platformAuditEvent.create({
          data: {
            actorUserId: command.actorUserId,
            actorKey: `user:${command.actorUserId}`,
            action: resolveAction,
            targetKind: 'LEARNING_MODERATION_CASE',
            targetId: command.caseId,
            reason: command.reason,
            requestId: command.requestId,
            occurredAt: now,
            expiresAt: addYears(now, 1),
            details: {
              caseId: result.caseId,
              idempotencyKey: command.idempotencyKey,
              closedAt: now.toISOString(),
              evidenceExpiresAt: evidenceExpiresAt.toISOString(),
              liftedTestRestrictionCount: result.liftedTestRestrictionCount,
              liftedTopicRestrictionCount: result.liftedTopicRestrictionCount,
              actorRole: assignment.role,
            } satisfies Prisma.InputJsonObject,
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
