import type { PrismaClient } from '@prisma/client';
import {
  ForbiddenException,
  BadRequestException,
  InternalErrorException,
} from '../../../../common/exceptions/domain.exception';
import { PrismaLearningTopicModerationReader } from '../../../infrastructure/persistence/prisma-learning-topic-moderation.reader';

interface TransactionDouble {
  $executeRaw: jest.Mock<Promise<number>, []>;
  platformRoleAssignment: { findUnique: jest.Mock<Promise<{ role: string } | null>, [unknown]> };
  learningTopic: {
    findUnique: jest.Mock<
      Promise<{
        visibility: string;
        currentVersionId: string | null;
        deletedAt: Date | null;
        ownerUserId: string | null;
      } | null>,
      [unknown]
    >;
  };
  learningTopicRestriction: { findFirst: jest.Mock<Promise<{ caseId: string } | null>, [unknown]> };
  learningModerationCase: {
    findFirst: jest.Mock<Promise<{ id: string; openedByUserId?: string } | null>, [unknown]>;
    findMany: jest.Mock<Promise<unknown[]>, [unknown]>;
  };
  learningTopicVersion: { findFirst: jest.Mock<Promise<unknown>, [unknown]> };
  learningTestVersion: { findMany: jest.Mock<Promise<unknown[]>, [unknown]> };
  learningTest: { findMany: jest.Mock<Promise<unknown[]>, [unknown]> };
  learningTestRestriction: { findMany: jest.Mock<Promise<unknown[]>, [unknown]> };
  platformAuditEvent: { create: jest.Mock<Promise<unknown>, [unknown]> };
}

const document = (text: string) => ({
  schemaVersion: 1,
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const testVersion = {
  id: 'test-version-1',
  testId: 'test-1',
  versionNumber: 2,
  schemaVersion: 1,
  title: 'Published exercise',
  description: '',
  groups: [
    {
      groupKey: 'group-1',
      title: 'Group',
      instruction: document('Choose one'),
      material: document(''),
      questions: [
        {
          questionKey: 'question-1',
          kind: 'SINGLE_CHOICE',
          prompt: document('Question'),
          configuration: {
            options: [
              { optionId: 'a', label: document('A') },
              { optionId: 'b', label: document('B') },
            ],
          },
          solution: { correctOptionId: 'a' },
          explanation: document('A'),
        },
      ],
    },
  ],
};

const topicVersion = {
  id: 'topic-version-1',
  versionNumber: 4,
  schemaVersion: 1,
  title: 'Published topic',
  description: 'Reviewable topic',
  englishLevel: 'A2',
  materials: {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Read this.' }] }],
  },
  exercises: [{ testId: 'test-1', testVersionId: 'test-version-1', position: 0 }],
};

describe('PrismaLearningTopicModerationReader', () => {
  let transaction: TransactionDouble;
  let reader: PrismaLearningTopicModerationReader;
  let transactionOptions: unknown;

  beforeEach(() => {
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      platformRoleAssignment: { findUnique: jest.fn().mockResolvedValue({ role: 'MODERATOR' }) },
      learningTopic: {
        findUnique: jest.fn().mockResolvedValue({
          visibility: 'PUBLIC',
          currentVersionId: 'topic-version-1',
          deletedAt: null,
          ownerUserId: 'owner-1',
        }),
      },
      learningTopicRestriction: { findFirst: jest.fn().mockResolvedValue(null) },
      learningModerationCase: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
      },
      learningTopicVersion: { findFirst: jest.fn().mockResolvedValue(topicVersion) },
      learningTestVersion: { findMany: jest.fn().mockResolvedValue([testVersion]) },
      learningTest: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'test-1',
            lineageId: 'lineage-1',
            deletedAt: null,
            ownerUserId: 'owner-1',
            lineage: { rootId: 'lineage-1' },
          },
        ]),
      },
      learningTestRestriction: {
        findMany: jest.fn().mockResolvedValue([{ lineageId: 'lineage-1' }]),
      },
      platformAuditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn(
        async <T>(callback: (tx: TransactionDouble) => Promise<T>, options?: unknown) => {
          transactionOptions = options;
          return callback(transaction);
        },
      ),
    } as unknown as PrismaClient;
    reader = new PrismaLearningTopicModerationReader(prisma);
  });

  it('should_review_the_published_topic_snapshot_and_its_pinned_exercise_versions', async () => {
    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      topicId: 'topic-1',
      versionNumber: 4,
      visibility: 'PUBLIC',
      isRestricted: false,
      exercises: [
        {
          testId: 'test-1',
          versionNumber: 2,
          isRestricted: true,
          content: { title: 'Published exercise' },
        },
      ],
    });
    expect(transactionOptions).toEqual({ isolationLevel: 'ReadCommitted' });
    expect(transaction.learningTopicVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'topic-version-1', topicId: 'topic-1' } }),
    );
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'MODERATION_TOPIC_REVIEWED', targetId: 'topic-1' }),
    });
  });

  it('should_deny_moderators_from_private_topics_before_loading_the_topic_version', async () => {
    transaction.learningTopic.findUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      currentVersionId: 'topic-version-1',
      deletedAt: null,
      ownerUserId: 'owner-1',
    });

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: 'Policy investigation',
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTopicVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_require_a_reason_for_private_topic_review_by_an_admin', async () => {
    transaction.learningTopic.findUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      currentVersionId: 'topic-version-1',
      deletedAt: null,
      ownerUserId: 'owner-1',
    });
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'PLATFORM_ADMIN' });

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'admin-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.learningTopicVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_audit_private_topic_review_by_an_admin_with_the_reason', async () => {
    transaction.learningTopic.findUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      currentVersionId: 'topic-version-1',
      deletedAt: null,
      ownerUserId: 'owner-1',
    });
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'PLATFORM_ADMIN' });

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'admin-1',
        topicId: 'topic-1',
        reason: 'Policy investigation',
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ visibility: 'PRIVATE', content: { title: 'Published topic' } });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'MODERATION_TOPIC_REVIEWED',
        reason: 'Policy investigation',
      }),
    });
  });

  it('should_report_parent_topic_restrictions_without_hiding_published_content', async () => {
    transaction.learningTopicRestriction.findFirst.mockResolvedValue({ caseId: 'topic-case-1' });

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ isRestricted: true, exercises: [{ isRestricted: true }] });
    expect(transaction.learningTopicVersion.findFirst).toHaveBeenCalledTimes(1);
  });

  it('should_review_deleted_topic_versions_only_while_another_case_is_open', async () => {
    transaction.learningTopic.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'topic-version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      ownerUserId: 'owner-1',
    });
    transaction.learningModerationCase.findFirst
      .mockResolvedValueOnce({ id: 'case-1' })
      .mockResolvedValueOnce(null);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ topicId: 'topic-1', versionNumber: 4 });
  });

  it('should_deny_the_owner_from_reviewing_retained_deleted_topic_content', async () => {
    transaction.learningTopic.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'topic-version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      ownerUserId: 'moderator-1',
    });
    transaction.learningModerationCase.findFirst
      .mockResolvedValueOnce({ id: 'case-1' })
      .mockResolvedValueOnce(null);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTopicVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_review_a_deleted_embedded_test_only_while_a_related_restriction_is_active', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-1',
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
        ownerUserId: 'owner-1',
        lineage: { rootId: 'lineage-1' },
      },
    ]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      exercises: [{ testId: 'test-1', content: { title: 'Published exercise' } }],
    });
    expect(transaction.learningTestVersion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ id: 'test-version-1', testId: 'test-1' }] },
      }),
    );
  });

  it('should_not_retain_a_deleted_embedded_test_for_a_block_on_a_sibling_branch', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'sibling-lineage',
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
        ownerUserId: 'owner-1',
        lineage: { rootId: 'physical-tree-root' },
      },
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningModerationCase.findMany.mockResolvedValue([
      {
        scope: 'TEST_LINEAGE',
        state: 'OPEN',
        rootLineageId: 'physical-tree-root',
        openedByUserId: 'another-moderator',
        testRestrictions: [],
      },
    ]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ exercises: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_retain_a_deleted_embedded_test_for_an_active_parent_topic_restriction', async () => {
    transaction.learningTopicRestriction.findFirst.mockResolvedValue({ caseId: 'topic-case-1' });
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-1',
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
        ownerUserId: 'owner-1',
        lineage: { rootId: 'lineage-1' },
      },
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      isRestricted: true,
      exercises: [{ testId: 'test-1', content: { title: 'Published exercise' } }],
    });
  });

  it('should_deny_a_parent_topic_case_opener_from_reviewing_a_retained_deleted_embedded_test', async () => {
    transaction.learningTopicRestriction.findFirst.mockResolvedValue({ caseId: 'topic-case-1' });
    transaction.learningModerationCase.findFirst.mockResolvedValue({
      id: 'topic-case-1',
      openedByUserId: 'moderator-1',
    });
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-1',
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
        ownerUserId: 'owner-1',
        lineage: { rootId: 'lineage-1' },
      },
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ exercises: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_deny_an_opener_when_another_open_parent_topic_case_is_returned_first', async () => {
    transaction.learningModerationCase.findFirst
      .mockResolvedValueOnce({ id: 'other-topic-case' })
      .mockResolvedValueOnce({ id: 'actor-topic-case' });
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-1',
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
        ownerUserId: 'owner-1',
        lineage: { rootId: 'lineage-1' },
      },
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ exercises: [] });
    expect(transaction.learningModerationCase.findFirst).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({ openedByUserId: 'moderator-1' }),
      }),
    );
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_deny_an_opener_from_reviewing_a_retained_deleted_embedded_test', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-1',
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
        ownerUserId: 'owner-1',
        lineage: { rootId: 'lineage-1' },
      },
    ]);
    transaction.learningModerationCase.findMany.mockResolvedValue([
      {
        state: 'CLOSED',
        rootLineageId: null,
        openedByUserId: 'moderator-1',
        testRestrictions: [{ lineageId: 'lineage-1' }],
      },
    ]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ exercises: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_reject_a_published_topic_snapshot_that_pairs_a_test_with_another_tests_version', async () => {
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { ...testVersion, testId: 'different-test' },
    ]);

    await expect(
      reader.reviewPublishedTopic({
        actorUserId: 'moderator-1',
        topicId: 'topic-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(InternalErrorException);
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });
});
