import type { Prisma } from '@prisma/client';
import type { PrismaService } from 'nestjs-prisma';
import { PrismaAccountDeletionRepository } from '../../../infrastructure/persistence/prisma-account-deletion.repository';

describe('PrismaAccountDeletionRepository', () => {
  it('should_remove_only_owned_draft_media_uses_and_keep_other_content_references', async () => {
    const user = { id: 'user-1', email: 'user@example.test', deletedAt: null };
    const ownedTest = {
      id: 'test-1',
      ownerUserId: user.id,
      topicId: 'topic-1',
      lineageId: 'test-lineage-1',
      lineage: { rootId: 'test-lineage-1' },
    };
    const independentTest = {
      id: 'test-2',
      ownerUserId: 'user-2',
      topicId: 'topic-1',
      lineageId: 'test-lineage-2',
      lineage: { rootId: 'test-lineage-2' },
    };
    const queryRaw = jest
      .fn()
      .mockImplementation((strings: TemplateStringsArray) =>
        strings.join('').includes('FROM "User"') ? [user] : [],
      );
    const mediaUseDeleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const transaction = {
      $executeRaw: jest.fn().mockResolvedValue(0),
      $queryRaw: queryRaw,
      platformRoleAssignment: {
        findUnique: jest.fn().mockResolvedValue(null),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      learningTopic: {
        findMany: jest.fn().mockResolvedValue([{ id: 'topic-1' }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      learningTest: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([ownedTest, independentTest])
          .mockResolvedValueOnce([
            { id: ownedTest.id, ownerUserId: ownedTest.ownerUserId, topicId: ownedTest.topicId },
            {
              id: independentTest.id,
              ownerUserId: independentTest.ownerUserId,
              topicId: independentTest.topicId,
            },
          ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      learningTopicRestriction: { findMany: jest.fn().mockResolvedValue([]) },
      learningTestRestriction: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
      learningAsset: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      learningReceipt: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      learningMediaUse: { deleteMany: mediaUseDeleteMany },
      learningOpening: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      learningAttempt: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      authSession: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      account: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      verificationToken: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      membership: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      user: { update: jest.fn().mockResolvedValue(user) },
    };
    const prisma = {
      $transaction: jest
        .fn()
        .mockImplementation((callback: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
          callback(transaction as unknown as Prisma.TransactionClient),
        ),
    } as unknown as PrismaService;
    const repository = new PrismaAccountDeletionRepository(prisma);

    await repository.deleteAccount(user.id);

    expect(mediaUseDeleteMany).toHaveBeenCalledWith({
      where: {
        OR: [{ testDraftId: { in: ['test-1'] } }, { topicDraftId: { in: ['topic-1'] } }],
      },
    });
  });
});
