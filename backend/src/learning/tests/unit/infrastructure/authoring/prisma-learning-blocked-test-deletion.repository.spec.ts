import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import { PrismaLearningBlockedTestDeletionRepository } from '../../../../infrastructure/persistence/authoring/prisma-learning-blocked-test-deletion.repository';

type TransactionDouble = {
  $queryRaw: jest.Mock<Promise<unknown>, [unknown]>;
  learningReceipt: {
    findUnique: jest.Mock<Promise<unknown>, [unknown]>;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
  learningTest: {
    findUnique: jest.Mock<Promise<unknown>, [unknown]>;
    update: jest.Mock<Promise<unknown>, [unknown]>;
  };
  learningTestRestriction: { findFirst: jest.Mock<Promise<unknown>, [unknown]> };
  learningTopic: { findUnique: jest.Mock<Promise<unknown>, [unknown]> };
  learningTopicRestriction: { findFirst: jest.Mock<Promise<unknown>, [unknown]> };
  learningTopicVersionExercise: { findUnique: jest.Mock<Promise<unknown>, [unknown]> };
  learningTopicDraftExercise: {
    findUnique: jest.Mock<Promise<unknown>, [unknown]>;
    findMany: jest.Mock<Promise<Array<{ testId: string; position: number }>>, [unknown]>;
    delete: jest.Mock<Promise<unknown>, [unknown]>;
    updateMany: jest.Mock<Promise<{ count: number }>, [unknown]>;
    update: jest.Mock<Promise<unknown>, [unknown]>;
  };
  learningTopicDraft: { update: jest.Mock<Promise<unknown>, [unknown]> };
};

describe('PrismaLearningBlockedTestDeletionRepository', () => {
  const command = {
    actorUserId: 'owner-1',
    testId: 'test-1',
    operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
  };
  const test = {
    id: 'test-1',
    ownerUserId: 'owner-1',
    deletedAt: null,
    topicId: null,
    lineageId: 'lineage-1',
    lineage: { rootId: 'lineage-root-1' },
  };
  let transaction: TransactionDouble;
  let repository: PrismaLearningBlockedTestDeletionRepository;

  beforeEach(() => {
    transaction = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      learningReceipt: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      learningTest: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            topicId: null,
            lineage: { rootId: 'lineage-root-1' },
          })
          .mockResolvedValueOnce(test),
        update: jest.fn().mockResolvedValue({}),
      },
      learningTestRestriction: {
        findFirst: jest.fn().mockResolvedValue({ caseId: 'case-1' }),
      },
      learningTopic: { findUnique: jest.fn().mockResolvedValue(null) },
      learningTopicRestriction: { findFirst: jest.fn().mockResolvedValue(null) },
      learningTopicVersionExercise: { findUnique: jest.fn().mockResolvedValue(null) },
      learningTopicDraftExercise: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn().mockResolvedValue({}),
      },
      learningTopicDraft: { update: jest.fn().mockResolvedValue({ revision: 3 }) },
    };
    const prisma = {
      $transaction: jest
        .fn()
        .mockImplementation(async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
          callback(transaction as unknown as Prisma.TransactionClient),
        ),
      learningReceipt: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as import('nestjs-prisma').PrismaService;
    repository = new PrismaLearningBlockedTestDeletionRepository(prisma);
  });

  it('should_soft_delete_only_owned_blocked_test_metadata_and_preserve_case_records', async () => {
    const result = await repository.deleteOwnedBlockedTest(command);

    expect(result.testId).toBe('test-1');
    expect(result.deletedAt).toBeInstanceOf(Date);
    expect(transaction.learningTest.update).toHaveBeenCalledWith({
      where: { id: 'test-1' },
      data: expect.objectContaining({
        deletedAt: result.deletedAt,
        updatedAt: result.deletedAt,
        accessRevision: { increment: 1 },
      }),
    });
    expect(transaction.learningTestRestriction.findFirst).toHaveBeenCalledWith({
      where: { lineageId: 'lineage-1', liftedAt: null },
      select: { caseId: true },
    });
    expect(transaction.learningReceipt.create).toHaveBeenCalledTimes(1);
  });

  it('should_allow_deletion_when_the_topic_itself_is_actively_restricted', async () => {
    transaction.learningTest.findUnique
      .mockReset()
      .mockResolvedValueOnce({ topicId: 'topic-1', lineage: { rootId: 'lineage-root-1' } })
      .mockResolvedValueOnce({ ...test, topicId: 'topic-1' });
    transaction.learningTestRestriction.findFirst.mockResolvedValue(null);
    transaction.learningTopic.findUnique.mockResolvedValue({
      ownerUserId: 'owner-1',
      currentVersionId: null,
      deletedAt: null,
    });
    transaction.learningTopicRestriction.findFirst.mockResolvedValue({ caseId: 'topic-case' });
    transaction.learningTopicDraftExercise.findUnique.mockResolvedValue({ position: 1 });
    transaction.learningTopicDraftExercise.findMany.mockResolvedValue([
      { testId: 'test-2', position: 2 },
    ]);

    await expect(repository.deleteOwnedBlockedTest(command)).resolves.toMatchObject({
      testId: 'test-1',
    });
    expect(transaction.learningTopicDraftExercise.delete).toHaveBeenCalledWith({
      where: { topicId_testId: { topicId: 'topic-1', testId: 'test-1' } },
    });
    expect(transaction.learningTopicDraftExercise.updateMany).toHaveBeenCalledWith({
      where: { topicId: 'topic-1' },
      data: { position: { increment: 50 } },
    });
    expect(transaction.learningTopicDraftExercise.update).toHaveBeenCalledWith({
      where: { topicId_testId: { topicId: 'topic-1', testId: 'test-2' } },
      data: { position: 0 },
    });
    expect(transaction.learningTopicDraft.update).toHaveBeenCalledWith({
      where: { topicId: 'topic-1' },
      data: { revision: { increment: 1 } },
    });
    expect(transaction.learningTest.update).toHaveBeenCalledTimes(1);
  });

  it('should_reject_deletion_when_no_active_test_or_topic_restriction_exists', async () => {
    transaction.learningTestRestriction.findFirst.mockResolvedValue(null);

    await expect(repository.deleteOwnedBlockedTest(command)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(transaction.learningTest.update).not.toHaveBeenCalled();
  });

  it('should_hide_a_blocked_test_from_non_owners', async () => {
    transaction.learningTest.findUnique
      .mockReset()
      .mockResolvedValueOnce({ topicId: null, lineage: { rootId: 'lineage-root-1' } })
      .mockResolvedValueOnce({ ...test, ownerUserId: 'another-owner' });

    await expect(repository.deleteOwnedBlockedTest(command)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(transaction.learningTest.update).not.toHaveBeenCalled();
  });

  it('should_replay_the_metadata_receipt_without_loading_test_content', async () => {
    const deletedAt = new Date('2026-12-08T10:00:00.000Z');
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ testId: 'test-1' }))
      .digest('hex');
    transaction.learningReceipt.findUnique.mockResolvedValueOnce({
      payloadHash,
      expiresAt: new Date(Date.now() + 60_000),
      outcome: { testId: 'test-1', deletedAt: deletedAt.toISOString() },
    });

    await expect(repository.deleteOwnedBlockedTest(command)).resolves.toEqual({
      testId: 'test-1',
      deletedAt,
    });
    expect(transaction.learningTest.findUnique).not.toHaveBeenCalled();
  });

  it('should_reject_reusing_an_operation_id_with_another_test', async () => {
    transaction.learningReceipt.findUnique.mockResolvedValueOnce({
      payloadHash: 'different-payload',
      expiresAt: new Date(Date.now() + 60_000),
      outcome: { testId: 'test-2', deletedAt: new Date().toISOString() },
    });

    await expect(repository.deleteOwnedBlockedTest(command)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(transaction.learningTest.findUnique).not.toHaveBeenCalled();
  });

  it('should_preserve_the_published_exercise_deletion_guard', async () => {
    transaction.learningTest.findUnique
      .mockReset()
      .mockResolvedValueOnce({ topicId: 'topic-1', lineage: { rootId: 'lineage-root-1' } })
      .mockResolvedValueOnce({ ...test, topicId: 'topic-1' });
    transaction.learningTopic.findUnique.mockResolvedValue({
      ownerUserId: 'owner-1',
      currentVersionId: 'topic-version-1',
      deletedAt: null,
    });
    transaction.learningTopicVersionExercise.findUnique.mockResolvedValue({ testId: 'test-1' });

    await expect(repository.deleteOwnedBlockedTest(command)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(transaction.learningTest.update).not.toHaveBeenCalled();
  });
});
