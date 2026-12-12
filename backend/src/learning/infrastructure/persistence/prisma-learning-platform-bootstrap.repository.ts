import { createHash, randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import { ConflictException, NotFoundException } from '../../../common/exceptions/domain.exception';
import type { LearningPlatformBootstrapRepositoryPort } from '../../application/ports/learning-platform-bootstrap.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_PLATFORM_AUDIT } from '../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_BOOTSTRAP,
  LEARNING_PLATFORM_BOOTSTRAP_RESULT,
  type LearningPlatformBootstrapResult,
} from '../../domain/platform/learning-platform-bootstrap';
import {
  LEARNING_PLATFORM_ROLE,
  LEARNING_PLATFORM_ROLE_CHANGE,
} from '../../domain/platform/learning-platform-role';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';

// The bootstrap must target an existing account while no administrator or prior role exists.
async function ensureBootstrapTarget(
  transaction: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const account = await transaction.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!account) {
    throw new NotFoundException(LEARNING_ERRORS.PLATFORM_BOOTSTRAP_ACCOUNT_NOT_FOUND);
  }

  const existingAdministrators = await transaction.platformRoleAssignment.count({
    where: { role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN },
  });
  if (existingAdministrators > 0) {
    throw new ConflictException(LEARNING_ERRORS.PLATFORM_ADMIN_EXISTS_BEFORE_BOOTSTRAP);
  }

  const existingAssignment = await transaction.platformRoleAssignment.findUnique({
    where: { userId },
    select: { userId: true },
  });
  if (existingAssignment) {
    throw new ConflictException(LEARNING_ERRORS.PLATFORM_BOOTSTRAP_ACCOUNT_HAS_ROLE);
  }
}

export class PrismaLearningPlatformBootstrapRepository implements LearningPlatformBootstrapRepositoryPort {
  constructor(private readonly prisma: PrismaClient) {}

  async bootstrapFirstPlatformAdmin(
    userId: string,
    reason: string,
  ): Promise<LearningPlatformBootstrapResult> {
    const selectedAccountKey = createHash('sha256').update(userId).digest('hex');

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;

      const completedBootstrap = await transaction.platformBootstrap.findUnique({
        where: { key: LEARNING_PLATFORM_BOOTSTRAP.KEY },
        select: { selectedAccountKey: true },
      });
      if (completedBootstrap?.selectedAccountKey === selectedAccountKey) {
        return LEARNING_PLATFORM_BOOTSTRAP_RESULT.ALREADY_BOOTSTRAPPED;
      }
      if (completedBootstrap) {
        throw new ConflictException(LEARNING_ERRORS.PLATFORM_BOOTSTRAP_COMPLETE);
      }

      await ensureBootstrapTarget(transaction, userId);

      const occurredAt = new Date();
      await transaction.platformRoleAssignment.create({
        data: {
          userId,
          role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN,
          revision: LEARNING_PLATFORM_ROLE_CHANGE.INITIAL_REVISION,
        },
      });
      await transaction.platformAuditEvent.create({
        data: {
          actorKey: LEARNING_PLATFORM_AUDIT.SYSTEM_ACTOR.BOOTSTRAP,
          action: LEARNING_PLATFORM_AUDIT.ACTION.PLATFORM_ADMIN_BOOTSTRAPPED,
          targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.USER,
          targetId: userId,
          reason,
          requestId: randomUUID(),
          occurredAt,
          expiresAt: addYears(occurredAt, LEARNING_PLATFORM_AUDIT.RETENTION_YEARS),
          details: {
            role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN,
            bootstrapKey: LEARNING_PLATFORM_BOOTSTRAP.KEY,
          } satisfies Prisma.InputJsonObject,
        },
      });
      await transaction.platformBootstrap.create({
        data: {
          key: LEARNING_PLATFORM_BOOTSTRAP.KEY,
          selectedAccountKey,
          completedAt: occurredAt,
        },
      });

      return LEARNING_PLATFORM_BOOTSTRAP_RESULT.BOOTSTRAPPED;
    });
  }
}
