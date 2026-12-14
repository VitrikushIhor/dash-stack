import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  BadRequestException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import { PrismaLearningTopicDraftRepository } from '../../../../infrastructure/persistence/authoring/prisma-learning-topic-draft.repository';

describe('PrismaLearningTopicDraftRepository exercise ordering', () => {
  function setup(currentExerciseIds: readonly string[], activeUser = true) {
    const exerciseUpdateMany = jest.fn().mockResolvedValue({ count: currentExerciseIds.length });
    const exerciseUpdate = jest.fn().mockResolvedValue({});
    const draftUpdate = jest.fn().mockResolvedValue({ revision: 5 });
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue(activeUser ? [{ id: 'owner-1' }] : []),
      learningTopic: {
        findUnique: jest.fn().mockResolvedValue({ ownerUserId: 'owner-1', deletedAt: null }),
        update: jest.fn().mockResolvedValue({}),
      },
      learningTopicRestriction: { findFirst: jest.fn().mockResolvedValue(null) },
      learningTopicDraft: {
        findUnique: jest.fn().mockResolvedValue({ revision: 4 }),
        update: draftUpdate,
      },
      learningTopicDraftExercise: {
        findMany: jest.fn().mockResolvedValue(currentExerciseIds.map((testId) => ({ testId }))),
        updateMany: exerciseUpdateMany,
        update: exerciseUpdate,
      },
      learningMediaUse: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    } as unknown as Prisma.TransactionClient;
    const prisma = {
      $transaction: jest.fn(
        async <T>(operation: (transaction: Prisma.TransactionClient) => Promise<T>) =>
          operation(tx),
      ),
    } as unknown as PrismaService;
    return {
      repository: new PrismaLearningTopicDraftRepository(prisma),
      exerciseUpdateMany,
      exerciseUpdate,
      draftUpdate,
      queryRaw: tx.$queryRaw,
    };
  }

  const input = {
    topicId: 'topic-1',
    actorUserId: 'owner-1',
    expectedRevision: 4,
    content: {
      schemaVersion: 1 as const,
      title: '',
      description: '',
      englishLevel: null,
      materials: { schemaVersion: 1 as const, type: 'doc' as const, content: [] },
    },
    exerciseOrder: ['test-b', 'test-a'],
  };

  it('should_persist_the_requested_permutation_before_advancing_the_revision', async () => {
    const { repository, exerciseUpdateMany, exerciseUpdate } = setup(['test-a', 'test-b']);

    await expect(repository.saveOwnedDraft(input)).resolves.toEqual({
      topicId: 'topic-1',
      revision: 5,
    });

    expect(exerciseUpdateMany).toHaveBeenCalledWith({
      where: { topicId: 'topic-1' },
      data: { position: { increment: 50 } },
    });
    expect(exerciseUpdate).toHaveBeenNthCalledWith(1, {
      where: { topicId_testId: { topicId: 'topic-1', testId: 'test-b' } },
      data: { position: 0 },
    });
    expect(exerciseUpdate).toHaveBeenNthCalledWith(2, {
      where: { topicId_testId: { topicId: 'topic-1', testId: 'test-a' } },
      data: { position: 1 },
    });
  });

  it('should_reject_an_order_that_does_not_match_current_membership', async () => {
    const { repository, exerciseUpdateMany, exerciseUpdate, draftUpdate } = setup([
      'test-a',
      'test-b',
    ]);

    await expect(
      repository.saveOwnedDraft({ ...input, exerciseOrder: ['test-a'] }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(exerciseUpdateMany).not.toHaveBeenCalled();
    expect(exerciseUpdate).not.toHaveBeenCalled();
    expect(draftUpdate).not.toHaveBeenCalled();
  });

  it('should_reject_a_deleted_account_before_locking_its_topic', async () => {
    const { repository, exerciseUpdateMany, queryRaw } = setup(['test-a', 'test-b'], false);

    await expect(repository.saveOwnedDraft(input)).rejects.toBeInstanceOf(NotFoundException);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(exerciseUpdateMany).not.toHaveBeenCalled();
  });
});
