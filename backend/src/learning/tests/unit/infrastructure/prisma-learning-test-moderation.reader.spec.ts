import type { PrismaClient } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
} from '../../../../common/exceptions/domain.exception';
import { PrismaLearningTestModerationReader } from '../../../infrastructure/persistence/prisma-learning-test-moderation.reader';

interface TransactionDouble {
  $executeRaw: jest.Mock<Promise<number>, []>;
  platformRoleAssignment: {
    findUnique: jest.Mock<Promise<{ role: string } | null>, [unknown]>;
  };
  learningTest: {
    findUnique: jest.Mock<
      Promise<{
        visibility: string | null;
        currentVersionId: string | null;
        deletedAt: Date | null;
        lineageId: string;
        topicId: string | null;
        ownerUserId: string | null;
      } | null>,
      [unknown]
    >;
  };
  learningTestVersion: {
    findFirst: jest.Mock<Promise<unknown>, [unknown]>;
  };
  learningTestRestriction: {
    findFirst: jest.Mock<Promise<{ caseId: string } | null>, [unknown]>;
  };
  learningModerationCase: {
    findFirst: jest.Mock<Promise<{ id: string; openedByUserId: string | null } | null>, [unknown]>;
  };
  platformAuditEvent: { create: jest.Mock<Promise<unknown>, [unknown]> };
}

const document = (text: string) => ({
  schemaVersion: 1,
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const publishedVersion = {
  id: 'version-1',
  versionNumber: 1,
  schemaVersion: 1,
  title: 'Published test',
  description: 'Reviewable content',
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
          prompt: document('Which option?'),
          configuration: {
            options: [
              { optionId: 'a', label: document('A') },
              { optionId: 'b', label: document('B') },
            ],
          },
          solution: { correctOptionId: 'a' },
          explanation: document('A is correct'),
        },
      ],
    },
  ],
};

describe('PrismaLearningTestModerationReader', () => {
  let transaction: TransactionDouble;
  let reader: PrismaLearningTestModerationReader;
  let transactionOptions: unknown;

  beforeEach(() => {
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      platformRoleAssignment: { findUnique: jest.fn().mockResolvedValue({ role: 'MODERATOR' }) },
      learningTest: {
        findUnique: jest.fn().mockResolvedValue({
          visibility: 'PUBLIC',
          currentVersionId: 'version-1',
          deletedAt: null,
          lineageId: 'lineage-1',
          topicId: null,
          ownerUserId: 'owner-1',
        }),
      },
      learningTestVersion: { findFirst: jest.fn().mockResolvedValue(publishedVersion) },
      learningTestRestriction: { findFirst: jest.fn().mockResolvedValue({ caseId: 'case-1' }) },
      learningModerationCase: { findFirst: jest.fn().mockResolvedValue(null) },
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
    reader = new PrismaLearningTestModerationReader(prisma);
  });

  it('should_audit_a_published_public_test_review_and_include_its_blocked_state', async () => {
    const input = {
      actorUserId: 'moderator-1',
      testId: 'test-1',
      reason: null,
      requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
    };

    await expect(reader.reviewPublishedTest(input)).resolves.toMatchObject({
      testId: 'test-1',
      versionNumber: 1,
      visibility: 'PUBLIC',
      isRestricted: true,
      content: { title: 'Published test' },
    });
    expect(transactionOptions).toEqual({ isolationLevel: 'ReadCommitted' });
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
    expect(transaction.learningTestVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'version-1', testId: 'test-1' } }),
    );
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'MODERATION_TEST_REVIEWED',
        targetKind: 'TEST',
        targetId: 'test-1',
        reason: 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW',
        details: expect.objectContaining({ versionId: 'version-1', visibility: 'PUBLIC' }),
      }),
    });
  });

  it('should_require_platform_admin_and_a_reason_for_private_published_content', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      currentVersionId: 'version-1',
      deletedAt: null,
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'SENIOR_MODERATOR' });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: 'Approved private review',
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_require_a_valid_reason_for_an_admin_private_review', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      currentVersionId: 'version-1',
      deletedAt: null,
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'PLATFORM_ADMIN' });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'admin-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_audit_private_content_only_after_an_admin_reason_is_validated', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      currentVersionId: 'version-1',
      deletedAt: null,
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'PLATFORM_ADMIN' });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'admin-1',
        testId: 'test-1',
        reason: 'Policy investigation',
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ visibility: 'PRIVATE', content: { title: 'Published test' } });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        reason: 'Policy investigation',
        action: 'MODERATION_TEST_REVIEWED',
      }),
    });
  });

  it('should_hide_a_deleted_or_unpublished_test_without_audit', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: null,
      deletedAt: null,
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_allow_review_of_deleted_published_content_while_a_case_is_open', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.learningTestRestriction.findFirst.mockResolvedValue(null);
    transaction.learningModerationCase.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      openedByUserId: 'another-moderator',
    });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ testId: 'test-1', content: { title: 'Published test' } });
  });

  it('should_hide_deleted_published_content_without_an_open_case_or_active_restriction', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.learningTestRestriction.findFirst.mockResolvedValue(null);

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_not_expose_topic_embedded_tests_through_the_standalone_review_route', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: null,
      currentVersionId: 'version-1',
      deletedAt: null,
      lineageId: 'lineage-1',
      topicId: 'topic-1',
      ownerUserId: 'owner-1',
    });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_deny_the_owner_of_deleted_content_even_when_a_case_is_open', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'moderator-1',
    });
    transaction.learningModerationCase.findFirst.mockResolvedValue({
      id: 'case-1',
      openedByUserId: 'another-moderator',
    });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_deny_the_case_opener_from_reviewing_retained_deleted_content', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.learningModerationCase.findFirst
      .mockResolvedValueOnce({ id: 'case-2', openedByUserId: 'another-moderator' })
      .mockResolvedValueOnce({ id: 'case-1', openedByUserId: 'moderator-1' });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
  });

  it('should_check_every_active_restriction_case_for_self_moderation', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      currentVersionId: 'version-1',
      deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      lineageId: 'lineage-1',
      topicId: null,
      ownerUserId: 'owner-1',
    });
    transaction.learningModerationCase.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'case-1', openedByUserId: 'moderator-1' });

    await expect(
      reader.reviewPublishedTest({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningModerationCase.findFirst).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          openedByUserId: 'moderator-1',
          OR: expect.arrayContaining([
            expect.objectContaining({
              testRestrictions: { some: { lineageId: 'lineage-1', liftedAt: null } },
            }),
          ]),
        }),
      }),
    );
    expect(transaction.learningTestVersion.findFirst).not.toHaveBeenCalled();
  });
});
