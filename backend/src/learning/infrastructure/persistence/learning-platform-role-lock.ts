import type { Prisma } from '@prisma/client';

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
