import type { PrismaClient } from '@prisma/client';
import {
  ConflictException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import { PrismaLearningPlatformBootstrapRepository } from '../../../infrastructure/persistence/prisma-learning-platform-bootstrap.repository';

interface TransactionDouble {
  $executeRaw: jest.Mock<Promise<number>, []>;
  platformBootstrap: {
    findUnique: jest.Mock<Promise<{ selectedAccountKey: string } | null>, [unknown]>;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
  user: { findFirst: jest.Mock<Promise<{ id: string } | null>, [unknown]> };
  platformRoleAssignment: {
    count: jest.Mock<Promise<number>, [unknown]>;
    findUnique: jest.Mock<Promise<{ userId: string } | null>, [unknown]>;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
  platformAuditEvent: { create: jest.Mock<Promise<unknown>, [unknown]> };
}

describe('PrismaLearningPlatformBootstrapRepository', () => {
  let transaction: TransactionDouble;
  let repository: PrismaLearningPlatformBootstrapRepository;

  beforeEach(() => {
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      platformBootstrap: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'selected-user-id' }) },
      platformRoleAssignment: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      platformAuditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn(
        async <T>(callback: (tx: TransactionDouble) => Promise<T>): Promise<T> =>
          callback(transaction),
      ),
    } as unknown as PrismaClient;
    repository = new PrismaLearningPlatformBootstrapRepository(prisma);
  });

  it('should_write_the_role_audit_and_bootstrap_record_under_one_advisory_lock', async () => {
    const reason = 'Approved initial moderation access';
    await expect(repository.bootstrapFirstPlatformAdmin('selected-user-id', reason)).resolves.toBe(
      'bootstrapped',
    );

    expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
    expect(transaction.platformRoleAssignment.create).toHaveBeenCalledWith({
      data: { userId: 'selected-user-id', role: 'PLATFORM_ADMIN', revision: 0 },
    });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'PLATFORM_ADMIN_BOOTSTRAPPED',
        targetKind: 'USER',
        targetId: 'selected-user-id',
        reason,
        details: { role: 'PLATFORM_ADMIN', bootstrapKey: 'FIRST_PLATFORM_ADMIN' },
      }),
    });
    expect(transaction.platformBootstrap.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ key: 'FIRST_PLATFORM_ADMIN' }),
    });
  });

  it('should_not_reassign_a_role_after_the_bootstrap_was_completed', async () => {
    transaction.platformBootstrap.findUnique.mockResolvedValue({
      selectedAccountKey: '1550bbb868dd19bfaf2bbd5586032a1182544f6951115d2a466077e536c3fab7',
    });

    await expect(
      repository.bootstrapFirstPlatformAdmin('selected-user-id', 'Retry operation'),
    ).resolves.toBe('already_bootstrapped');

    expect(transaction.user.findFirst).not.toHaveBeenCalled();
    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_reject_a_different_account_when_bootstrap_is_already_complete', async () => {
    transaction.platformBootstrap.findUnique.mockResolvedValue({ selectedAccountKey: 'other-key' });

    await expect(
      repository.bootstrapFirstPlatformAdmin('selected-user-id', 'Retry with wrong account'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_reject_a_nonexistent_account_before_any_write', async () => {
    transaction.user.findFirst.mockResolvedValue(null);

    await expect(
      repository.bootstrapFirstPlatformAdmin('missing-user', 'Initial admin selection'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
    expect(transaction.platformBootstrap.create).not.toHaveBeenCalled();
  });

  it('should_reject_a_deleted_account_before_bootstrapping', async () => {
    transaction.user.findFirst.mockResolvedValue(null);

    await expect(
      repository.bootstrapFirstPlatformAdmin('deleted-user-id', 'Initial admin selection'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(transaction.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'deleted-user-id', deletedAt: null },
      select: { id: true },
    });
    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
    expect(transaction.platformBootstrap.create).not.toHaveBeenCalled();
  });

  it('should_reject_when_a_platform_administrator_already_exists', async () => {
    transaction.platformRoleAssignment.count.mockResolvedValue(1);

    await expect(
      repository.bootstrapFirstPlatformAdmin('selected-user-id', 'Initial admin selection'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformBootstrap.create).not.toHaveBeenCalled();
  });

  it('should_reject_a_selected_account_that_already_has_a_platform_role', async () => {
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ userId: 'selected-user-id' });

    await expect(
      repository.bootstrapFirstPlatformAdmin('selected-user-id', 'Initial admin selection'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction.platformRoleAssignment.create).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
    expect(transaction.platformBootstrap.create).not.toHaveBeenCalled();
  });
});
