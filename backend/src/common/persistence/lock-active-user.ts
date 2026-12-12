import type { Prisma } from '@prisma/client';
import { UnauthorizedException } from '../exceptions/domain.exception';

export const INACTIVE_ACCOUNT_ERROR = 'Account is no longer active';

// Row-locks an active account so the write cannot interleave with a concurrent account deletion.
export async function lockActiveUser(
  transaction: Prisma.TransactionClient,
  userId: string,
): Promise<boolean> {
  const users = await transaction.$queryRaw<Array<{ readonly id: string }>>`
    SELECT "id" FROM "User"
    WHERE "id" = ${userId} AND "deleted_at" IS NULL
    FOR UPDATE
  `;
  return users.length > 0;
}

export async function ensureActiveUserLocked(
  transaction: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  if (!(await lockActiveUser(transaction, userId))) {
    throw new UnauthorizedException(INACTIVE_ACCOUNT_ERROR);
  }
}

export async function lockActiveUserByEmail(
  transaction: Prisma.TransactionClient,
  email: string,
): Promise<string | null> {
  const users = await transaction.$queryRaw<Array<{ readonly id: string }>>`
    SELECT "id" FROM "User"
    WHERE "email" = ${email} AND "deleted_at" IS NULL
    FOR UPDATE
  `;
  return users[0]?.id ?? null;
}
