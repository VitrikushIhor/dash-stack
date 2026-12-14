import { Prisma, PrismaClient } from '@prisma/client';
import { addDays } from 'date-fns';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import type { ResolveLearningModerationCaseCommand } from '../../../application/commands/content-moderation/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../../../application/dto/content-moderation/resolved-learning-moderation-case';
import type { LearningModerationCaseResolverPort } from '../../../application/ports/content-moderation/learning-moderation-case-resolver.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  isLearningModerationCaseScope,
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
  LEARNING_MODERATION_REVIEW,
} from '../../../domain/moderation/learning-moderation';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import type { LearningPlatformRole } from '../../../domain/platform/learning-platform-role';
import { orderIdsForLocking } from '../learning-lock-order';
import { readSeniorModerationRole, writeModerationReviewAudit } from './learning-moderation-review';
import {
  findIdempotentAuditEvent,
  findInBatches,
  isCountAtLeast,
  isJsonObject,
  isSameAuditedOperation,
  lockLineageRootsForUpdate,
  lockTopicsForUpdate,
  parseRecordedDate,
  type IdempotentAuditEvent,
} from './learning-moderation-write';
import { lockLearningPlatformRoles } from '../platform-administration/learning-platform-role-lock';

type Transaction = Prisma.TransactionClient;

const OPEN_CASE_SELECT = {
  id: true,
  scope: true,
  rootLineageId: true,
  topicId: true,
  openedByUserId: true,
  state: true,
  testRestrictions: { where: { liftedAt: null }, select: { lineageId: true } },
  topicRestrictions: { where: { liftedAt: null }, select: { topicId: true } },
} satisfies Prisma.LearningModerationCaseSelect;

type OpenCase = Prisma.LearningModerationCaseGetPayload<{ select: typeof OPEN_CASE_SELECT }>;

type ContentOwner = { readonly ownerUserId: string | null };

function readRecordedResolution(
  details: Prisma.JsonObject,
  command: ResolveLearningModerationCaseCommand,
): ResolvedLearningModerationCase | null {
  const { liftedTestRestrictionCount, liftedTopicRestrictionCount } = details;
  const closedAt = parseRecordedDate(details.closedAt);
  const evidenceExpiresAt = parseRecordedDate(details.evidenceExpiresAt);
  const matchesRequest = [
    details.caseId === command.caseId,
    details.idempotencyKey === command.idempotencyKey,
  ].every(Boolean);
  if (!matchesRequest || closedAt === null || evidenceExpiresAt === null) return null;
  if (!isCountAtLeast(liftedTestRestrictionCount, 0)) return null;
  if (!isCountAtLeast(liftedTopicRestrictionCount, 0)) return null;
  return {
    caseId: command.caseId,
    state: LEARNING_MODERATION_CASE_STATE.CLOSED,
    closedAt,
    evidenceExpiresAt,
    liftedTestRestrictionCount,
    liftedTopicRestrictionCount,
  };
}

// A reused idempotency key replays the recorded result only for the identical resolution.
function replayedResolution(
  event: IdempotentAuditEvent,
  command: ResolveLearningModerationCaseCommand,
): ResolvedLearningModerationCase {
  const isSameOperation =
    event.targetId === command.caseId &&
    isSameAuditedOperation(event, {
      action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_CASE_RESOLVED,
      actorUserId: command.actorUserId,
      targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.MODERATION_CASE,
      reason: command.reason,
    });
  const recorded =
    isSameOperation && isJsonObject(event.details)
      ? readRecordedResolution(event.details, command)
      : null;
  if (recorded === null) {
    throw new ConflictException(LEARNING_ERRORS.MODERATION_CASE_IDEMPOTENCY_KEY_REUSED);
  }
  return recorded;
}

export class PrismaLearningModerationCaseResolverRepository implements LearningModerationCaseResolverPort {
  constructor(private readonly prisma: PrismaClient) {}

  async resolveCase(
    command: ResolveLearningModerationCaseCommand,
  ): Promise<ResolvedLearningModerationCase> {
    return this.prisma.$transaction(
      async (transaction) => {
        // Exclusive, so concurrent requests with one idempotency key replay instead of racing.
        await lockLearningPlatformRoles(transaction);
        const role = await readSeniorModerationRole(
          transaction,
          command.actorUserId,
          LEARNING_ERRORS.SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION,
        );
        const previousEvent = await findIdempotentAuditEvent(
          transaction,
          LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_CASE_RESOLVED,
          command.idempotencyKey,
        );
        if (previousEvent !== null) return replayedResolution(previousEvent, command);

        const moderationCase = await lockOpenCase(transaction, command);
        const owners = await lockCaseContent(transaction, moderationCase);
        if (owners.some(({ ownerUserId }) => ownerUserId === command.actorUserId)) {
          throw new ForbiddenException(LEARNING_ERRORS.SELF_OWNED_CASE_RESOLUTION);
        }
        return closeCase(transaction, command, role);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}

async function lockOpenCase(
  transaction: Transaction,
  command: ResolveLearningModerationCaseCommand,
): Promise<OpenCase> {
  const lockedCases = await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "learning_moderation_cases"
    WHERE "id" = ${command.caseId}
    FOR UPDATE
  `;
  const moderationCase =
    lockedCases.length === 0
      ? null
      : await transaction.learningModerationCase.findUnique({
          where: { id: command.caseId },
          select: OPEN_CASE_SELECT,
        });
  if (moderationCase === null) {
    throw new NotFoundException(LEARNING_ERRORS.MODERATION_CASE_NOT_FOUND);
  }
  if (moderationCase.state !== LEARNING_MODERATION_CASE_STATE.OPEN) {
    throw new ConflictException(LEARNING_ERRORS.MODERATION_CASE_NOT_OPEN);
  }
  if (!isLearningModerationCaseScope(moderationCase.scope)) {
    throw new ConflictException(LEARNING_ERRORS.MODERATION_CASE_SCOPE_UNRESOLVABLE);
  }
  if (moderationCase.openedByUserId === command.actorUserId) {
    throw new ForbiddenException(LEARNING_ERRORS.SELF_OPENED_CASE_RESOLUTION);
  }
  return moderationCase;
}

function caseLineageIds(moderationCase: OpenCase): string[] {
  const restricted = moderationCase.testRestrictions.map(({ lineageId }) => lineageId);
  const isTestCase = moderationCase.scope === LEARNING_MODERATION_CASE_SCOPE.TEST;
  const target = isTestCase ? (moderationCase.rootLineageId ?? []) : [];
  return orderIdsForLocking(restricted.concat(target));
}

// Lock order: lineage tree roots, then topics; returns the owners of everything the case covers.
async function lockCaseContent(
  transaction: Transaction,
  moderationCase: OpenCase,
): Promise<ContentOwner[]> {
  const lineageIds = caseLineageIds(moderationCase);
  const lineages = await findInBatches(lineageIds, (batch) =>
    transaction.learningLineage.findMany({
      where: { id: { in: batch } },
      select: { rootId: true },
    }),
  );
  await lockLineageRootsForUpdate(
    transaction,
    orderIdsForLocking(lineages.map(({ rootId }) => rootId)),
  );
  const lineageTests = await findInBatches(lineageIds, (batch) =>
    transaction.learningTest.findMany({
      where: { lineageId: { in: batch } },
      select: { ownerUserId: true, topicId: true },
    }),
  );
  const topicIds = orderIdsForLocking([
    ...moderationCase.topicRestrictions.map(({ topicId }) => topicId),
    ...(moderationCase.topicId ?? []),
    ...lineageTests.flatMap(({ topicId }) => topicId ?? []),
  ]);
  await lockTopicsForUpdate(transaction, topicIds);
  const [topics, topicTests] = await Promise.all([
    findInBatches(topicIds, (batch) =>
      transaction.learningTopic.findMany({
        where: { id: { in: batch } },
        select: { ownerUserId: true },
      }),
    ),
    moderationCase.scope === LEARNING_MODERATION_CASE_SCOPE.TOPIC
      ? findInBatches(topicIds, (batch) =>
          transaction.learningTest.findMany({
            where: { topicId: { in: batch } },
            select: { ownerUserId: true },
          }),
        )
      : Promise.resolve([]),
  ]);
  return [...lineageTests, ...topics, ...topicTests];
}

async function closeCase(
  transaction: Transaction,
  command: ResolveLearningModerationCaseCommand,
  role: LearningPlatformRole,
): Promise<ResolvedLearningModerationCase> {
  const closedAt = new Date();
  const evidenceExpiresAt = addDays(closedAt, LEARNING_MODERATION_REVIEW.EVIDENCE_RETENTION_DAYS);
  const lift = {
    where: { caseId: command.caseId, liftedAt: null },
    data: { liftedAt: closedAt, liftedByUserId: command.actorUserId, liftReason: command.reason },
  };
  const testLift = await transaction.learningTestRestriction.updateMany(lift);
  const topicLift = await transaction.learningTopicRestriction.updateMany(lift);
  await transaction.learningModerationCase.update({
    where: { id: command.caseId },
    data: { state: LEARNING_MODERATION_CASE_STATE.CLOSED, closedAt, evidenceExpiresAt },
  });
  const result: ResolvedLearningModerationCase = {
    caseId: command.caseId,
    state: LEARNING_MODERATION_CASE_STATE.CLOSED,
    closedAt,
    evidenceExpiresAt,
    liftedTestRestrictionCount: testLift.count,
    liftedTopicRestrictionCount: topicLift.count,
  };
  await writeModerationReviewAudit(transaction, {
    actorUserId: command.actorUserId,
    requestId: command.requestId,
    action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_CASE_RESOLVED,
    targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.MODERATION_CASE,
    targetId: command.caseId,
    reason: command.reason,
    details: {
      caseId: result.caseId,
      idempotencyKey: command.idempotencyKey,
      closedAt: closedAt.toISOString(),
      evidenceExpiresAt: evidenceExpiresAt.toISOString(),
      liftedTestRestrictionCount: result.liftedTestRestrictionCount,
      liftedTopicRestrictionCount: result.liftedTopicRestrictionCount,
      actorRole: role,
    },
  });
  return result;
}
