import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ForbiddenException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../../domain/enums/learning-test-visibility';
import { PrismaLearningTopicOpeningRepository } from '../../../../infrastructure/persistence/player/prisma-learning-topic-opening.repository';
import { createTestTicketService } from '../../../fixtures/learning-operation-tickets';

const topicId = 'topic-1';
const ticketService = createTestTicketService();
const issued = ticketService.issueTopicOpeningTicket(topicId);
const claims = ticketService.verifyTopicOpeningTicket(issued.ticket, topicId);

const version = {
  id: 'topic-version-1',
  schemaVersion: 1,
  versionNumber: 1,
  title: 'Future forms',
  description: 'Learn future forms',
  englishLevel: 'B1',
  materials: { schemaVersion: 1, type: 'doc', content: [] },
  exercises: [
    {
      testId: 'test-1',
      position: 0,
      testVersion: {
        versionNumber: 2,
        title: 'Predictions',
        description: 'Practise predictions',
        englishLevel: 'B1',
        test: { deletedAt: null, topicId, lineage: { restrictions: [] } },
      },
    },
  ],
} as const;

function setup(
  options: {
    readonly topic?: Record<string, unknown> | null;
    readonly receipt?: Record<string, unknown> | null;
    readonly version?: Record<string, unknown> | null;
  } = {},
) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'owner-1' }]),
    $executeRaw: jest.fn(),
    learningTopic: {
      findUnique: jest.fn().mockResolvedValue(
        options.topic === undefined
          ? {
              ownerUserId: 'owner-1',
              visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
              deletedAt: null,
              publishedAt: new Date('2026-12-01T00:00:00.000Z'),
              currentVersionId: 'topic-version-1',
              restrictions: [],
            }
          : options.topic,
      ),
    },
    learningTopicVersion: {
      findFirst: jest
        .fn()
        .mockResolvedValue(options.version === undefined ? version : options.version),
    },
    learningReceipt: {
      findUnique: jest.fn().mockResolvedValue(options.receipt ?? null),
      create: jest.fn().mockResolvedValue({ id: 'receipt-1' }),
    },
  } as unknown as Prisma.TransactionClient;
  const prisma = {
    $transaction: jest.fn(async <T>(operation: (client: Prisma.TransactionClient) => Promise<T>) =>
      operation(tx),
    ),
  } as unknown as PrismaService;
  return {
    repository: new PrismaLearningTopicOpeningRepository(prisma),
    tx,
  };
}

describe('PrismaLearningTopicOpeningRepository', () => {
  it('should_return_the_published_version_and_count_an_ordinary_opening', async () => {
    const { repository, tx } = setup();

    await expect(
      repository.openPublishedTopic({
        topicId,
        excludeFromViewCount: false,
        claims,
      }),
    ).resolves.toEqual({
      topicId,
      versionNumber: 1,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        description: 'Learn future forms',
        englishLevel: 'B1',
        materials: { schemaVersion: 1, type: 'doc', content: [] },
        exercises: [
          {
            testId: 'test-1',
            position: 0,
            title: 'Predictions',
            description: 'Practise predictions',
            englishLevel: 'B1',
            versionNumber: 2,
            status: 'AVAILABLE',
          },
        ],
      },
      viewerCanEdit: false,
    });
    expect(tx.learningReceipt.create).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('should_not_count_author_preview_or_prefetch_openings', async () => {
    const { repository, tx } = setup();

    const opened = await repository.openPublishedTopic({
      topicId,
      actorUserId: 'owner-1',
      excludeFromViewCount: false,
      claims: ticketService.verifyTopicOpeningTicket(
        ticketService.issueTopicOpeningTicket(topicId, 'owner-1').ticket,
        topicId,
        'owner-1',
      ),
    });

    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(opened.viewerCanEdit).toBe(true);
  });

  it('should_not_let_a_signed_in_non_owner_edit_the_topic', async () => {
    const { repository } = setup();

    const opened = await repository.openPublishedTopic({
      topicId,
      actorUserId: 'reader-1',
      excludeFromViewCount: false,
      claims: ticketService.verifyTopicOpeningTicket(
        ticketService.issueTopicOpeningTicket(topicId, 'reader-1').ticket,
        topicId,
        'reader-1',
      ),
    });

    expect(opened.viewerCanEdit).toBe(false);
  });

  it('should_redact_an_exercise_detached_from_the_current_topic', async () => {
    const detachedVersion = {
      ...version,
      exercises: [
        {
          ...version.exercises[0],
          testVersion: {
            ...version.exercises[0].testVersion,
            test: { deletedAt: null, topicId: null, lineage: { restrictions: [] } },
          },
        },
      ],
    };
    const { repository } = setup({ version: detachedVersion });

    const opened = await repository.openPublishedTopic({
      topicId,
      excludeFromViewCount: true,
      claims,
    });

    expect(opened.content.exercises).toEqual([
      {
        testId: 'test-1',
        position: 0,
        title: null,
        description: null,
        englishLevel: null,
        versionNumber: null,
        status: 'RESTRICTED',
      },
    ]);
  });

  it('should_return_restricted_exercise_placeholders_without_metadata', async () => {
    const restrictedVersion = {
      ...version,
      exercises: [
        {
          ...version.exercises[0],
          testVersion: {
            ...version.exercises[0].testVersion,
            test: {
              deletedAt: null,
              topicId,
              lineage: { restrictions: [{ caseId: 'case-1' }] },
            },
          },
        },
      ],
    };
    const { repository } = setup({ version: restrictedVersion });

    const opened = await repository.openPublishedTopic({
      topicId,
      excludeFromViewCount: true,
      claims,
    });

    expect(opened.content.exercises).toEqual([
      {
        testId: 'test-1',
        position: 0,
        title: null,
        description: null,
        englishLevel: null,
        versionNumber: null,
        status: 'RESTRICTED',
      },
    ]);
  });

  it('should_deny_unpublished_topics_without_a_receipt_or_view_count', async () => {
    const { repository, tx } = setup({
      topic: {
        ownerUserId: 'owner-1',
        visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
        deletedAt: null,
        publishedAt: null,
        currentVersionId: null,
        restrictions: [],
      },
    });

    await expect(
      repository.openPublishedTopic({ topicId, excludeFromViewCount: false, claims }),
    ).rejects.toEqual(new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_OPENABLE));
    expect(tx.learningReceipt.create).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('should_deny_restricted_topics_without_returning_content', async () => {
    const { repository, tx } = setup({
      topic: {
        ownerUserId: 'owner-1',
        visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
        deletedAt: null,
        publishedAt: new Date(),
        currentVersionId: 'topic-version-1',
        restrictions: [{ caseId: 'case-1' }],
      },
    });

    await expect(
      repository.openPublishedTopic({ topicId, excludeFromViewCount: false, claims }),
    ).rejects.toEqual(new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED));
    expect(tx.learningTopicVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_replay_the_same_topic_version_without_incrementing_the_counter_twice', async () => {
    const { repository, tx } = setup({
      receipt: {
        payloadHash: claims.payloadHash,
        outcome: { topicVersionId: 'topic-version-1' },
        expiresAt: new Date(Date.now() + 10_000),
      },
    });

    await repository.openPublishedTopic({ topicId, excludeFromViewCount: false, claims });

    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.learningReceipt.create).not.toHaveBeenCalled();
    expect(tx.learningTopicVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'topic-version-1', topicId } }),
    );
  });
});
