import type { Prisma } from '@prisma/client';
import { ConflictException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_PLATFORM_ROLE } from '../../../domain/platform/learning-platform-role';

export const LEARNING_PLATFORM_ROLE_LOCK_KEY = 'learning-platform-role-management';

// Role changes take the lock exclusively; staff reads share it so they never block each other.
export async function lockLearningPlatformRoles(
  transaction: Prisma.TransactionClient,
): Promise<void> {
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
}

export async function lockLearningPlatformRolesForRead(
  transaction: Prisma.TransactionClient,
): Promise<void> {
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
}

// Callers hold the role lock, so the administrator being removed cannot race another removal.
export async function assertAnotherPlatformAdminExists(
  transaction: Prisma.TransactionClient,
  removedUserId: string,
): Promise<void> {
  const otherAdministrators = await transaction.platformRoleAssignment.count({
    where: { role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN, userId: { not: removedUserId } },
  });
  if (otherAdministrators === 0) {
    throw new ConflictException(LEARNING_ERRORS.LAST_PLATFORM_ADMIN);
  }
}
