import type { Prisma } from '@prisma/client';
import { addYears } from 'date-fns';
import { ForbiddenException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  LEARNING_PLATFORM_AUDIT,
  learningPlatformUserActorKey,
  type LearningPlatformAuditAction,
} from '../../../domain/platform/learning-platform-audit';
import {
  isLearningPlatformRole,
  isSeniorModerationRole,
  type LearningPlatformRole,
} from '../../../domain/platform/learning-platform-role';

type LearningPlatformAuditTargetKind =
  (typeof LEARNING_PLATFORM_AUDIT.TARGET_KIND)[keyof typeof LEARNING_PLATFORM_AUDIT.TARGET_KIND];

export async function readModerationRole(
  transaction: Prisma.TransactionClient,
  actorUserId: string,
): Promise<LearningPlatformRole> {
  const assignment = await transaction.platformRoleAssignment.findUnique({
    where: { userId: actorUserId },
    select: { role: true },
  });
  if (!isLearningPlatformRole(assignment?.role)) {
    throw new ForbiddenException(LEARNING_ERRORS.MODERATION_ROLE_REQUIRED);
  }
  return assignment.role;
}

export async function readSeniorModerationRole(
  transaction: Prisma.TransactionClient,
  actorUserId: string,
  deniedMessage: string,
): Promise<LearningPlatformRole> {
  const assignment = await transaction.platformRoleAssignment.findUnique({
    where: { userId: actorUserId },
    select: { role: true },
  });
  if (!isSeniorModerationRole(assignment?.role)) throw new ForbiddenException(deniedMessage);
  return assignment.role;
}

export async function writeModerationReviewAudit(
  transaction: Prisma.TransactionClient,
  input: {
    readonly actorUserId: string;
    readonly requestId: string;
    readonly action: LearningPlatformAuditAction;
    readonly targetKind: LearningPlatformAuditTargetKind;
    readonly targetId: string;
    readonly reason: string;
    readonly details: Prisma.InputJsonObject;
  },
): Promise<void> {
  const occurredAt = new Date();
  await transaction.platformAuditEvent.create({
    data: {
      actorUserId: input.actorUserId,
      actorKey: learningPlatformUserActorKey(input.actorUserId),
      action: input.action,
      targetKind: input.targetKind,
      targetId: input.targetId,
      reason: input.reason,
      requestId: input.requestId,
      occurredAt,
      expiresAt: addYears(occurredAt, LEARNING_PLATFORM_AUDIT.RETENTION_YEARS),
      details: input.details,
    },
  });
}
