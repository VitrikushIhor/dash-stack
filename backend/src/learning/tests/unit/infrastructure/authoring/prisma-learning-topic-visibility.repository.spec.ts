import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../../domain/enums/learning-test-visibility';
import { PrismaLearningTopicVisibilityRepository } from '../../../../infrastructure/persistence/authoring/prisma-learning-topic-visibility.repository';
import { createAuthoringClaims } from '../../../fixtures/learning-operation-tickets';

const input = {
  topicId: 'topic-1',
  actorUserId: 'owner-1',
  expectedAccessRevision: 0,
  visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
  claims: createAuthoringClaims(
    {
      operationName: 'CHANGE_TOPIC_VISIBILITY',
      topicId: 'topic-1',
      revision: 0,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
    },
    'owner-1',
  ),
};

function setup(
  overrides: {
    readonly topic?: Record<string, unknown> | null;
    readonly receipt?: Record<string, unknown> | null;
  } = {},
) {
  const tx = {
    $queryRaw: jest.fn(),
    learningTopic: {
      findUnique: jest.fn().mockResolvedValue(
        overrides.topic === undefined
          ? {
              ownerUserId: 'owner-1',
              deletedAt: null,
              accessRevision: 0,
              visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
              restrictions: [],
            }
          : overrides.topic,
      ),
      update: jest.fn().mockResolvedValue({ id: 'topic-1', accessRevision: 1 }),
    },
    learningReceipt: {
      findUnique: jest.fn().mockResolvedValue(overrides.receipt ?? null),
      create: jest.fn().mockResolvedValue({ id: 'receipt-1' }),
    },
  } as unknown as Prisma.TransactionClient;
  const prisma = {
    $transaction: jest.fn(async <T>(operation: (client: Prisma.TransactionClient) => Promise<T>) =>
      operation(tx),
    ),
  } as unknown as PrismaService;
  return { repository: new PrismaLearningTopicVisibilityRepository(prisma), tx };
}

describe('PrismaLearningTopicVisibilityRepository', () => {
  it('should_change_owner_visibility_and_increment_access_revision_atomically', async () => {
    const { repository, tx } = setup();

    await expect(repository.changeOwnedTopicVisibility(input)).resolves.toEqual({
      topicId: 'topic-1',
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    });
    expect(tx.learningTopic.update).toHaveBeenCalledWith({
      where: { id: 'topic-1' },
      data: { visibility: 'PUBLIC', accessRevision: { increment: 1 } },
      select: { id: true, accessRevision: true },
    });
    expect(tx.learningReceipt.create).toHaveBeenCalledTimes(1);
  });

  it('should_return_not_found_for_non_owner_or_deleted_topics', async () => {
    const { repository, tx } = setup({
      topic: {
        ownerUserId: 'someone-else',
        deletedAt: null,
        accessRevision: 0,
        visibility: 'PRIVATE',
        restrictions: [],
      },
    });

    await expect(repository.changeOwnedTopicVisibility(input)).rejects.toEqual(
      new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND),
    );
    expect(tx.learningTopic.update).not.toHaveBeenCalled();
  });

  it('should_deny_visibility_changes_for_restricted_topics', async () => {
    const { repository, tx } = setup({
      topic: {
        ownerUserId: 'owner-1',
        deletedAt: null,
        accessRevision: 0,
        visibility: 'PRIVATE',
        restrictions: [{ caseId: 'case-1' }],
      },
    });

    await expect(repository.changeOwnedTopicVisibility(input)).rejects.toEqual(
      new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED),
    );
    expect(tx.learningTopic.update).not.toHaveBeenCalled();
  });

  it('should_reject_a_stale_access_revision_without_changing_visibility', async () => {
    const { repository, tx } = setup({
      topic: {
        ownerUserId: 'owner-1',
        deletedAt: null,
        accessRevision: 1,
        visibility: 'PRIVATE',
        restrictions: [],
      },
    });

    await expect(repository.changeOwnedTopicVisibility(input)).rejects.toEqual(
      new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_ACCESS_REVISION_CONFLICT),
    );
    expect(tx.learningTopic.update).not.toHaveBeenCalled();
  });

  it('should_replay_the_receipt_for_a_retried_visibility_change', async () => {
    const outcome = {
      topicId: 'topic-1',
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    };
    const { repository, tx } = setup({
      topic: {
        ownerUserId: 'owner-1',
        deletedAt: null,
        accessRevision: 1,
        visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
        restrictions: [],
      },
      receipt: {
        payloadHash: input.claims.payloadHash,
        outcome,
        expiresAt: new Date(Date.now() + 10_000),
      },
    });

    await expect(repository.changeOwnedTopicVisibility(input)).resolves.toEqual(outcome);
    expect(tx.learningTopic.update).not.toHaveBeenCalled();
    expect(tx.learningReceipt.create).not.toHaveBeenCalled();
  });
});
