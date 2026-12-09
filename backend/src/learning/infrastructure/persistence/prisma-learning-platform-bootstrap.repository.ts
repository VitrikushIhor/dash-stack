import { createHash, randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import { ConflictException, NotFoundException } from '../../../common/exceptions/domain.exception';
import type {
  LearningPlatformBootstrapRepositoryPort,
  LearningPlatformBootstrapResult,
} from '../../application/ports/learning-platform-bootstrap.repository.port';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';

const BOOTSTRAP_KEY = 'FIRST_PLATFORM_ADMIN';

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
        where: { key: BOOTSTRAP_KEY },
        select: { selectedAccountKey: true },
      });

      if (completedBootstrap) {
        if (completedBootstrap.selectedAccountKey !== selectedAccountKey) {
          throw new ConflictException('The first platform administrator bootstrap is complete');
        }
        return 'already_bootstrapped';
      }

      const account = await transaction.user.findUnique({
        where: { id: userId, deletedAt: null },
        select: { id: true },
      });
      if (!account)
        throw new NotFoundException('Selected platform administrator account not found');

      const existingAdministrators = await transaction.platformRoleAssignment.count({
        where: { role: 'PLATFORM_ADMIN' },
      });
      if (existingAdministrators > 0) {
        throw new ConflictException('A platform administrator already exists before bootstrap');
      }

      const existingAssignment = await transaction.platformRoleAssignment.findUnique({
        where: { userId },
        select: { userId: true },
      });
      if (existingAssignment) {
        throw new ConflictException('Selected account already has a platform role assignment');
      }

      const occurredAt = new Date();
      await transaction.platformRoleAssignment.create({
        data: { userId, role: 'PLATFORM_ADMIN', revision: 0 },
      });
      await transaction.platformAuditEvent.create({
        data: {
          actorKey: 'system:learning-platform-bootstrap',
          action: 'PLATFORM_ADMIN_BOOTSTRAPPED',
          targetKind: 'USER',
          targetId: userId,
          reason,
          requestId: randomUUID(),
          occurredAt,
          expiresAt: addYears(occurredAt, 1),
          details: {
            role: 'PLATFORM_ADMIN',
            bootstrapKey: BOOTSTRAP_KEY,
          } satisfies Prisma.InputJsonObject,
        },
      });
      await transaction.platformBootstrap.create({
        data: { key: BOOTSTRAP_KEY, selectedAccountKey, completedAt: occurredAt },
      });

      return 'bootstrapped';
    });
  }
}
