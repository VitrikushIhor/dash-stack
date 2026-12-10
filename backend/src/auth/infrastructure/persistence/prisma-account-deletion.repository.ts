import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ConflictException,
  UnauthorizedException,
} from '../../../common/exceptions/domain.exception';
import { AUTH_ERRORS } from '../../domain/constants/auth-errors';
import type { AccountDeletionPort } from '../../application/ports/outgoing/account-deletion.port';
import { PrismaService } from 'nestjs-prisma';
import { PLATFORM_ROLE_MANAGEMENT_LOCK_KEY } from '../../../common/constants/platform-role-management-lock';
import { LEARNING_TEST_VISIBILITY } from '../../../learning/domain/enums/learning-test-visibility';

interface LockedUser {
  readonly id: string;
  readonly email: string;
  readonly deletedAt: Date | null;
}

interface LearningDeletionSnapshot {
  readonly topicIds: readonly string[];
  readonly ownedTestIds: readonly string[];
  readonly topicTests: readonly {
    readonly id: string;
    readonly ownerUserId: string | null;
    readonly topicId: string;
    readonly lineageId: string;
  }[];
}

export const ACCOUNT_DELETION_LAST_ADMIN_ERROR =
  'The last platform administrator cannot delete their account';

@Injectable()
export class PrismaAccountDeletionRepository implements AccountDeletionPort {
  constructor(private readonly prisma: PrismaService) {}

  async deleteAccount(userId: string): Promise<void> {
    await this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${PLATFORM_ROLE_MANAGEMENT_LOCK_KEY}, 0))`;

        const users = await transaction.$queryRaw<LockedUser[]>`
          SELECT "id", "email", "deleted_at" AS "deletedAt"
          FROM "User"
          WHERE "id" = ${userId}
          FOR UPDATE
        `;
        const user = users[0];
        if (user === undefined) throw new UnauthorizedException(AUTH_ERRORS.INVALID_ACCESS_TOKEN);
        if (user.deletedAt !== null) return;

        const role = await transaction.platformRoleAssignment.findUnique({
          where: { userId },
          select: { role: true },
        });
        if (role?.role === 'PLATFORM_ADMIN') {
          const otherAdministrators = await transaction.platformRoleAssignment.count({
            where: { role: 'PLATFORM_ADMIN', userId: { not: userId } },
          });
          if (otherAdministrators === 0) {
            throw new ConflictException(ACCOUNT_DELETION_LAST_ADMIN_ERROR);
          }
        }

        const learningContent = await this.lockOwnedLearningContent(transaction, userId);

        const deletedAt = new Date();
        const replacementEmail = `deleted+${userId}@account.invalid`;
        const uploadingAssets = await transaction.learningAsset.findMany({
          where: { uploaderUserId: userId, state: 'UPLOADING' },
          select: { id: true },
        });
        if (uploadingAssets.length > 0) {
          await transaction.learningAsset.updateMany({
            where: { id: { in: uploadingAssets.map(({ id }) => id) }, state: 'UPLOADING' },
            data: { state: 'FAILED', deletionClaimedAt: deletedAt },
          });
        }
        await transaction.learningAsset.updateMany({
          where: { uploaderUserId: userId },
          data: { uploaderUserId: null },
        });
        await transaction.learningReceipt.deleteMany({
          where: { principalKey: `user:${userId}` },
        });
        if (learningContent.topicIds.length > 0) {
          const restrictions = await transaction.learningTopicRestriction.findMany({
            where: { topicId: { in: [...learningContent.topicIds] }, liftedAt: null },
            select: { caseId: true, topicId: true },
          });
          const propagatedRestrictions = learningContent.topicTests.flatMap((test) =>
            restrictions
              .filter(({ topicId }) => topicId === test.topicId)
              .map(({ caseId }) => ({ caseId, lineageId: test.lineageId })),
          );
          if (propagatedRestrictions.length > 0) {
            await transaction.learningTestRestriction.createMany({
              data: propagatedRestrictions,
              skipDuplicates: true,
            });
          }
          await transaction.learningTest.updateMany({
            where: { topicId: { in: [...learningContent.topicIds] } },
            data: {
              topicId: null,
              visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
              accessRevision: { increment: 1 },
              updatedAt: deletedAt,
            },
          });
        }
        await transaction.learningTopic.updateMany({
          where: { ownerUserId: userId, deletedAt: null },
          data: { deletedAt, accessRevision: { increment: 1 } },
        });
        const topicTestIds = learningContent.topicTests.map(({ id }) => id);
        const ownedTestsOutsideDeletedTopics: Prisma.LearningTestWhereInput = {
          ownerUserId: userId,
          deletedAt: null,
          ...(topicTestIds.length === 0 ? {} : { id: { notIn: topicTestIds } }),
        };
        await transaction.learningTest.updateMany({
          where: ownedTestsOutsideDeletedTopics,
          data: { deletedAt, accessRevision: { increment: 1 } },
        });
        if (topicTestIds.length > 0) {
          await transaction.learningTest.updateMany({
            where: {
              ownerUserId: userId,
              id: { in: topicTestIds },
              deletedAt: null,
            },
            data: { deletedAt },
          });
        }
        const tombstonedDraftUses: Prisma.LearningMediaUseWhereInput[] = [];
        if (learningContent.ownedTestIds.length > 0) {
          tombstonedDraftUses.push({ testDraftId: { in: [...learningContent.ownedTestIds] } });
        }
        if (learningContent.topicIds.length > 0) {
          tombstonedDraftUses.push({ topicDraftId: { in: [...learningContent.topicIds] } });
        }
        if (tombstonedDraftUses.length > 0) {
          await transaction.learningMediaUse.deleteMany({ where: { OR: tombstonedDraftUses } });
        }
        await transaction.learningOpening.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: deletedAt },
        });
        await transaction.learningAttempt.updateMany({
          where: { userId, erasedAt: null },
          data: { erasedAt: deletedAt },
        });

        await transaction.authSession.deleteMany({ where: { userId } });
        await transaction.account.deleteMany({ where: { userId } });
        await transaction.verificationToken.deleteMany({ where: { email: user.email } });
        await transaction.membership.deleteMany({ where: { userId } });
        await transaction.platformRoleAssignment.deleteMany({ where: { userId } });
        await transaction.user.update({
          where: { id: userId },
          data: {
            email: replacementEmail,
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
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 30_000,
      },
    );
  }

  private async lockOwnedLearningContent(
    transaction: Prisma.TransactionClient,
    userId: string,
  ): Promise<LearningDeletionSnapshot> {
    const topics = await transaction.learningTopic.findMany({
      where: { ownerUserId: userId },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const topicIds = topics.map(({ id }) => id);
    const initialTests = await transaction.learningTest.findMany({
      where: {
        OR: [
          { ownerUserId: userId },
          ...(topicIds.length === 0 ? [] : [{ topicId: { in: topicIds } }]),
        ],
      },
      select: {
        id: true,
        ownerUserId: true,
        topicId: true,
        lineageId: true,
        lineage: { select: { rootId: true } },
      },
      orderBy: { id: 'asc' },
    });
    const rootIds = [...new Set(initialTests.map(({ lineage }) => lineage.rootId))].sort();
    if (rootIds.length > 0) {
      await transaction.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "learning_test_lineage"
        WHERE "id" IN (${Prisma.join(rootIds)})
        ORDER BY "id"
        FOR UPDATE
      `;
    }

    if (topicIds.length > 0) {
      await transaction.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "learning_topics"
        WHERE "id" IN (${Prisma.join(topicIds)})
        ORDER BY "id"
        FOR UPDATE
      `;
    }
    const testIds = initialTests.map(({ id }) => id);
    if (testIds.length > 0) {
      await transaction.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "learning_tests"
        WHERE "id" IN (${Prisma.join(testIds)})
        ORDER BY "id"
        FOR UPDATE
      `;
    }
    const currentTests = await transaction.learningTest.findMany({
      where: {
        OR: [
          { ownerUserId: userId },
          ...(topicIds.length === 0 ? [] : [{ topicId: { in: topicIds } }]),
        ],
      },
      select: { id: true, ownerUserId: true, topicId: true },
      orderBy: { id: 'asc' },
    });
    const initialBindings = initialTests.map(({ id, ownerUserId, topicId }) => ({
      id,
      ownerUserId,
      topicId,
    }));
    if (JSON.stringify(currentTests) !== JSON.stringify(initialBindings)) {
      throw new ConflictException('Learning content changed; retry account deletion');
    }
    return {
      topicIds,
      ownedTestIds: initialTests
        .filter(({ ownerUserId }) => ownerUserId === userId)
        .map(({ id }) => id),
      topicTests: initialTests.flatMap((test) =>
        test.topicId === null || !topicIds.includes(test.topicId)
          ? []
          : [
              {
                id: test.id,
                ownerUserId: test.ownerUserId,
                topicId: test.topicId,
                lineageId: test.lineageId,
              },
            ],
      ),
    };
  }
}
