import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { OrgRole, Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  UnauthorizedException,
} from '../../../common/exceptions/domain.exception';
import {
  ensureAccountIsNotLastPlatformAdmin,
  eraseLearningAccountData,
} from '../../../learning/infrastructure/persistence/learning-account-erasure';
import { lockLearningPlatformRoles } from '../../../learning/infrastructure/persistence/platform-administration/learning-platform-role-lock';
import { queueAccountFilesForDeletion } from '../../../storage/infrastructure/persistence/stored-file-account-erasure';
import { eraseVocabAccountData } from '../../../vocab/infrastructure/persistence/vocab-account-erasure';
import type { AccountDeletionPort } from '../../application/ports/outgoing/account-deletion.port';
import { ACCOUNT_DELETION } from '../../domain/constants/auth.constants';
import { AUTH_ERRORS } from '../../domain/constants/auth-errors';

type TransactionClient = Prisma.TransactionClient;

type LockedAccount = {
  readonly email: string;
  readonly deletedAt: Date | null;
};

@Injectable()
export class PrismaAccountDeletionRepository implements AccountDeletionPort {
  constructor(private readonly prisma: PrismaService) {}

  async deleteAccount(userId: string): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        // Role lock first, matching role management, then the account row before any content lock.
        await lockLearningPlatformRoles(tx);
        const account = await lockAccount(tx, userId);
        if (account === undefined) {
          throw new UnauthorizedException(AUTH_ERRORS.INVALID_ACCESS_TOKEN);
        }
        if (account.deletedAt !== null) return;

        await ensureAccountIsNotLastPlatformAdmin(tx, userId);
        await ensureNoSolelyOwnedOrganization(tx, userId);

        const deletedAt = new Date();
        await eraseLearningAccountData(tx, userId, deletedAt);
        await eraseVocabAccountData(tx, userId);
        await queueAccountFilesForDeletion(tx, userId, deletedAt);
        await eraseAuthIdentity(tx, userId, account.email, deletedAt);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: ACCOUNT_DELETION.TRANSACTION_TIMEOUT_MS,
      },
    );
  }
}

// Unpredictable, so nobody can pre-register the address and make deletion hit the unique email.
function toTombstoneEmail(): string {
  const { TOMBSTONE_EMAIL_PREFIX, TOMBSTONE_EMAIL_DOMAIN } = ACCOUNT_DELETION;
  return `${TOMBSTONE_EMAIL_PREFIX}${randomUUID()}@${TOMBSTONE_EMAIL_DOMAIN}`;
}

// Unlike lockActiveUser it also returns tombstoned rows, so a repeated deletion is a no-op.
async function lockAccount(
  tx: TransactionClient,
  userId: string,
): Promise<LockedAccount | undefined> {
  const accounts = await tx.$queryRaw<LockedAccount[]>`
    SELECT "email", "deleted_at" AS "deletedAt"
    FROM "User"
    WHERE "id" = ${userId}
    FOR UPDATE
  `;
  return accounts[0];
}

// Locks the owned organizations so two co-owners deleting their accounts cannot both leave;
// NO KEY UPDATE still lets concurrent membership inserts take their foreign-key share lock.
async function ensureNoSolelyOwnedOrganization(
  tx: TransactionClient,
  userId: string,
): Promise<void> {
  const ownerships = await tx.membership.findMany({
    where: { userId, role: OrgRole.OWNER },
    orderBy: { orgId: 'asc' },
    select: { orgId: true },
  });
  if (ownerships.length === 0) return;
  const orgIds = ownerships.map(({ orgId }) => orgId);
  await tx.$queryRaw<Array<{ readonly id: string }>>`
    SELECT "id" FROM "Organization"
    WHERE "id" IN (${Prisma.join(orgIds)})
    ORDER BY "id" ASC
    FOR NO KEY UPDATE
  `;
  const solelyOwned = await tx.membership.findFirst({
    where: {
      userId,
      role: OrgRole.OWNER,
      organization: {
        memberships: { none: { role: OrgRole.OWNER, userId: { not: userId } } },
      },
    },
    select: { orgId: true },
  });
  if (solelyOwned !== null) {
    throw new ConflictException(AUTH_ERRORS.ACCOUNT_DELETION_SOLE_ORGANIZATION_OWNER);
  }
}

// Keeps an opaque tombstone row for retained references; credentials and profile fields go.
async function eraseAuthIdentity(
  tx: TransactionClient,
  userId: string,
  email: string,
  deletedAt: Date,
): Promise<void> {
  await tx.authSession.deleteMany({ where: { userId } });
  await tx.account.deleteMany({ where: { userId } });
  await tx.verificationToken.deleteMany({ where: { email } });
  await tx.membership.deleteMany({ where: { userId } });
  await tx.platformRoleAssignment.deleteMany({ where: { userId } });
  await tx.user.update({
    where: { id: userId },
    data: {
      email: toTombstoneEmail(),
      password: null,
      avatar: null,
      emailVerified: null,
      firstName: null,
      lastName: null,
      dob: null,
      bio: null,
      urls: [],
      deletedAt,
    },
  });
}
