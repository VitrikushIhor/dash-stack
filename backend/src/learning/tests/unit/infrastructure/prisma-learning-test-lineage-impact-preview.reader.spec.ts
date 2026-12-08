import type { PrismaClient } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import { PrismaLearningTestLineageImpactPreviewReader } from '../../../infrastructure/persistence/prisma-learning-test-lineage-impact-preview.reader';

interface PreviewTestRecord {
  id: string;
  ownerUserId: string | null;
  visibility: string | null;
  publishedAt: Date | null;
  currentVersionId: string | null;
  deletedAt: Date | null;
  topicId: string | null;
  lineageId: string;
  lineage: { rootId: string };
  topic: { id: string; visibility: string; deletedAt: Date | null } | null;
}

interface TransactionDouble {
  $executeRaw: jest.Mock<Promise<number>, []>;
  $queryRaw: jest.Mock<Promise<Array<{ treeRevision: number }>>, [unknown]>;
  platformRoleAssignment: { findUnique: jest.Mock<Promise<{ role: string } | null>, [unknown]> };
  learningTest: {
    findUnique: jest.Mock<Promise<PreviewTestRecord | null>, [unknown]>;
    count: jest.Mock<Promise<number>, [unknown]>;
    findMany: jest.Mock<Promise<PreviewTestRecord[]>, [unknown]>;
  };
  learningLineage: {
    findUnique: jest.Mock<Promise<{ treeRevision: number } | null>, [unknown]>;
    findMany: jest.Mock<Promise<Array<{ id: string; parentId: string | null }>>, [unknown]>;
  };
  learningTestVersion: {
    findMany: jest.Mock<Promise<Array<{ id: string; testId: string; title: string }>>, [unknown]>;
  };
  learningTestRestriction: {
    findMany: jest.Mock<Promise<Array<{ lineageId: string }>>, [unknown]>;
  };
  learningTopicRestriction: {
    findMany: jest.Mock<Promise<Array<{ topicId: string }>>, [unknown]>;
  };
  learningModerationCase: {
    findFirst: jest.Mock<Promise<{ id: string } | null>, [unknown]>;
    findMany: jest.Mock<
      Promise<
        Array<{
          scope: string;
          state: string;
          evidenceExpiresAt: Date | null;
          rootLineageId: string | null;
          topicId: string | null;
          testRestrictions: Array<{ lineageId: string }>;
          topicRestrictions: Array<{ topicId: string }>;
        }>
      >,
      [unknown]
    >;
  };
  platformAuditEvent: { create: jest.Mock<Promise<unknown>, [unknown]> };
}

const publicDate = new Date('2026-12-01T00:00:00.000Z');
const makeTest = (overrides: Partial<PreviewTestRecord> = {}): PreviewTestRecord => ({
  id: 'test-1',
  ownerUserId: 'owner-1',
  visibility: 'PUBLIC',
  publishedAt: publicDate,
  currentVersionId: 'version-1',
  deletedAt: null,
  topicId: null,
  lineageId: 'lineage-1',
  lineage: { rootId: 'lineage-root-1' },
  topic: null,
  ...overrides,
});

describe('PrismaLearningTestLineageImpactPreviewReader', () => {
  let transaction: TransactionDouble;
  let reader: PrismaLearningTestLineageImpactPreviewReader;

  beforeEach(() => {
    const anchor = makeTest();
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([{ treeRevision: 9 }]),
      platformRoleAssignment: {
        findUnique: jest.fn().mockResolvedValue({ role: 'SENIOR_MODERATOR' }),
      },
      learningTest: {
        findUnique: jest.fn().mockResolvedValue(anchor),
        count: jest.fn().mockResolvedValue(4),
        findMany: jest.fn().mockResolvedValue([
          anchor,
          makeTest({
            id: 'test-2',
            ownerUserId: 'owner-2',
            currentVersionId: 'version-2',
            lineageId: 'lineage-2',
          }),
        ]),
      },
      learningLineage: {
        findUnique: jest.fn().mockResolvedValue({ treeRevision: 9 }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'lineage-root-1', parentId: null },
          { id: 'lineage-1', parentId: 'lineage-root-1' },
          { id: 'lineage-2', parentId: 'lineage-1' },
          { id: 'private-lineage', parentId: 'lineage-1' },
          { id: 'draft-lineage', parentId: 'lineage-1' },
          { id: 'own-lineage', parentId: 'lineage-1' },
          { id: 'deleted-lineage', parentId: 'lineage-1' },
          { id: 'lineage-sibling', parentId: 'lineage-root-1' },
        ]),
      },
      learningTestVersion: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'version-1', testId: 'test-1', title: 'Source test' },
          { id: 'version-2', testId: 'test-2', title: 'Public copy' },
        ]),
      },
      learningTestRestriction: {
        findMany: jest.fn().mockResolvedValue([{ lineageId: 'lineage-2' }]),
      },
      learningTopicRestriction: { findMany: jest.fn().mockResolvedValue([]) },
      learningModerationCase: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
      },
      platformAuditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn(async <T>(callback: (tx: TransactionDouble) => Promise<T>) =>
        callback(transaction),
      ),
    } as unknown as PrismaClient;
    reader = new PrismaLearningTestLineageImpactPreviewReader(prisma);
  });

  it('should_list_only_authorized_published_descendants_and_keep_the_total_aggregate', async () => {
    transaction.learningTest.count.mockResolvedValue(4);
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'test-2',
        ownerUserId: 'owner-2',
        currentVersionId: 'version-2',
        lineageId: 'lineage-2',
      }),
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      totalTestCount: 4,
      entries: [
        { testId: 'test-1', title: 'Source test', isRestricted: false },
        { testId: 'test-2', title: 'Public copy', isRestricted: true },
      ],
      hasNextPage: false,
    });
    expect(transaction.learningTest.findUnique).toHaveBeenCalledTimes(2);
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(3);
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'MODERATION_LINEAGE_BLOCK_PREVIEWED',
        targetId: 'lineage-root-1',
      }),
    });
  });

  it('should_preview_only_the_selected_copy_and_its_descendants', async () => {
    transaction.learningLineage.findMany.mockResolvedValue([
      { id: 'lineage-root-1', parentId: null },
      { id: 'lineage-1', parentId: 'lineage-root-1' },
      { id: 'lineage-2', parentId: 'lineage-1' },
      { id: 'lineage-sibling', parentId: 'lineage-root-1' },
    ]);
    transaction.learningTest.findUnique.mockResolvedValue(
      makeTest({ id: 'test-2', lineageId: 'lineage-1' }),
    );
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest({ id: 'test-2', lineageId: 'lineage-1', currentVersionId: 'version-2' }),
      makeTest({ id: 'test-3', lineageId: 'lineage-2', currentVersionId: 'version-3' }),
    ]);
    transaction.learningTest.count.mockResolvedValue(2);
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { id: 'version-2', testId: 'test-2', title: 'Selected copy' },
      { id: 'version-3', testId: 'test-3', title: 'Descendant copy' },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-2',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      totalTestCount: 2,
      entries: [
        { testId: 'test-2', title: 'Selected copy' },
        { testId: 'test-3', title: 'Descendant copy' },
      ],
    });
    expect(transaction.learningTest.count).toHaveBeenCalledWith({
      where: { lineageId: { in: ['lineage-1', 'lineage-2'] } },
    });
  });

  it('should_report_an_active_topic_restriction_on_an_embedded_test', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest({
        topicId: 'topic-1',
        topic: { id: 'topic-1', visibility: 'PUBLIC', deletedAt: null },
      }),
    ]);
    transaction.learningTopicRestriction.findMany.mockResolvedValue([{ topicId: 'topic-1' }]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [{ testId: 'test-1', isRestricted: true }] });
  });

  it('should_recheck_visibility_after_locking_candidate_rows_before_returning_titles', async () => {
    transaction.learningTest.findMany
      .mockResolvedValueOnce([makeTest()])
      .mockResolvedValueOnce([makeTest({ visibility: 'PRIVATE' })]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_recheck_anchor_visibility_after_locking_it_before_authorizing_the_scope', async () => {
    transaction.learningTest.findUnique
      .mockResolvedValueOnce(makeTest())
      .mockResolvedValueOnce(makeTest({ visibility: 'PRIVATE' }));
    transaction.learningTest.findMany
      .mockResolvedValueOnce([
        makeTest(),
        makeTest({ id: 'test-2', lineageId: 'lineage-2', currentVersionId: 'version-2' }),
      ])
      .mockResolvedValueOnce([
        makeTest({ visibility: 'PRIVATE' }),
        makeTest({ id: 'test-2', lineageId: 'lineage-2', currentVersionId: 'version-2' }),
      ]);
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { id: 'version-2', testId: 'test-2', title: 'Public copy' },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [{ testId: 'test-2', title: 'Public copy' }] });
    expect(transaction.learningTestVersion.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['version-2'] } },
      select: { id: true, testId: true, title: true },
    });
  });

  it('should_include_deleted_published_tests_retained_by_an_open_case', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'deleted-test',
        currentVersionId: 'deleted-version',
        deletedAt: publicDate,
        lineageId: 'deleted-lineage',
      }),
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { id: 'version-1', testId: 'test-1', title: 'Source test' },
      { id: 'deleted-version', testId: 'deleted-test', title: 'Retained evidence' },
    ]);
    transaction.learningModerationCase.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        scope: 'TEST',
        state: 'OPEN',
        evidenceExpiresAt: null,
        rootLineageId: 'deleted-lineage',
        topicId: null,
        testRestrictions: [],
        topicRestrictions: [],
      },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      entries: [
        { testId: 'test-1', title: 'Source test' },
        { testId: 'deleted-test', title: 'Retained evidence' },
      ],
    });
  });

  it('should_include_retained_published_tests_from_a_deleted_public_topic', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'deleted-test',
        currentVersionId: 'deleted-version',
        deletedAt: publicDate,
        visibility: null,
        topicId: 'topic-1',
        lineageId: 'deleted-lineage',
        topic: { id: 'topic-1', visibility: 'PUBLIC', deletedAt: publicDate },
      }),
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningTopicRestriction.findMany.mockResolvedValue([{ topicId: 'topic-1' }]);
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { id: 'version-1', testId: 'test-1', title: 'Source test' },
      { id: 'deleted-version', testId: 'deleted-test', title: 'Retained topic evidence' },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      entries: [
        { testId: 'test-1', title: 'Source test' },
        { testId: 'deleted-test', title: 'Retained topic evidence', isRestricted: true },
      ],
    });
  });

  it('should_include_deleted_published_tests_within_closed_case_evidence_retention', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'deleted-test',
        currentVersionId: 'deleted-version',
        deletedAt: publicDate,
        lineageId: 'deleted-lineage',
      }),
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { id: 'version-1', testId: 'test-1', title: 'Source test' },
      { id: 'deleted-version', testId: 'deleted-test', title: 'Retained evidence' },
    ]);
    transaction.learningModerationCase.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        scope: 'TEST',
        state: 'CLOSED',
        evidenceExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        rootLineageId: 'deleted-lineage',
        topicId: null,
        testRestrictions: [],
        topicRestrictions: [],
      },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      entries: [
        { testId: 'test-1', title: 'Source test' },
        { testId: 'deleted-test', title: 'Retained evidence' },
      ],
    });
  });

  it('should_hide_deleted_evidence_after_case_retention_expires', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'deleted-test',
        currentVersionId: 'deleted-version',
        deletedAt: publicDate,
        lineageId: 'deleted-lineage',
      }),
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningModerationCase.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        scope: 'TEST',
        state: 'CLOSED',
        evidenceExpiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        rootLineageId: 'deleted-lineage',
        topicId: null,
        testRestrictions: [],
        topicRestrictions: [],
      },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [{ testId: 'test-1' }] });
  });

  it('should_hide_deleted_published_tests_without_active_retention', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'deleted-test',
        currentVersionId: 'deleted-version',
        deletedAt: publicDate,
        lineageId: 'deleted-lineage',
      }),
    ]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningModerationCase.findMany.mockResolvedValue([]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [{ testId: 'test-1' }] });
  });

  it('should_reject_a_deleted_anchor_even_when_its_evidence_is_retained', async () => {
    const retainedAnchor = makeTest({ deletedAt: publicDate });
    transaction.learningTest.findUnique.mockResolvedValue(retainedAnchor);
    transaction.learningTest.findMany.mockResolvedValue([retainedAnchor]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([{ lineageId: 'lineage-1' }]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_reject_a_deleted_anchor_without_active_retention', async () => {
    transaction.learningTest.findUnique.mockResolvedValue(makeTest({ deletedAt: publicDate }));
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_deny_a_moderator_from_previewing_lineage_scope', async () => {
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'MODERATOR' });

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTest.findMany).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_aggregate_private_unpublished_and_self_owned_descendants_for_a_senior_moderator', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({
        id: 'private-test',
        visibility: 'PRIVATE',
        currentVersionId: 'private-version',
        lineageId: 'private-lineage',
      }),
      makeTest({
        id: 'draft-test',
        publishedAt: null,
        currentVersionId: null,
        lineageId: 'draft-lineage',
      }),
      makeTest({ id: 'own-test', ownerUserId: 'moderator-1', lineageId: 'own-lineage' }),
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({
      totalTestCount: 4,
      entries: [{ testId: 'test-1', title: 'Source test' }],
    });
    expect(transaction.learningTestVersion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['version-1'] } } }),
    );
  });

  it('should_allow_an_unpublished_anchor_with_aggregate_only_impact_for_a_senior_moderator', async () => {
    transaction.learningTest.findUnique.mockResolvedValue(
      makeTest({ publishedAt: null, currentVersionId: null }),
    );
    transaction.learningTest.count.mockResolvedValue(3);
    transaction.learningTest.findMany.mockResolvedValue([]);
    transaction.learningTestVersion.findMany.mockResolvedValue([]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ totalTestCount: 3, entries: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_allow_a_senior_moderator_to_preview_a_private_anchor_as_aggregate_only', async () => {
    transaction.learningTest.findUnique.mockResolvedValue(makeTest({ visibility: 'PRIVATE' }));
    transaction.learningTest.count.mockResolvedValue(2);
    transaction.learningTest.findMany.mockResolvedValue([]);
    transaction.learningTestVersion.findMany.mockResolvedValue([]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ totalTestCount: 2, entries: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_record_the_selected_subtree_in_the_preview_audit', async () => {
    transaction.learningTest.findUnique.mockResolvedValue(
      makeTest({ id: 'child-test', lineageId: 'lineage-2' }),
    );
    transaction.learningTest.findMany.mockResolvedValue([]);

    await reader.previewLineageBlockImpact({
      actorUserId: 'moderator-1',
      testId: 'child-test',
      afterTestId: null,
      first: 20,
      reason: null,
      requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
    });

    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          details: expect.objectContaining({
            anchorTestId: 'child-test',
            anchorLineageId: 'lineage-2',
          }),
        }),
      }),
    );
  });

  it('should_hide_private_anchor_details_from_a_senior_moderator', async () => {
    transaction.learningTest.findUnique.mockResolvedValue(makeTest({ visibility: 'PRIVATE' }));
    transaction.learningTest.count.mockResolvedValue(1);
    transaction.learningTest.findMany.mockResolvedValue([]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'admin-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ totalTestCount: 1, entries: [] });
    expect(transaction.learningTestVersion.findMany).not.toHaveBeenCalled();
  });

  it('should_allow_an_admin_to_preview_private_entries_with_a_valid_reason', async () => {
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'PLATFORM_ADMIN' });
    const privateAnchor = makeTest({ visibility: 'PRIVATE' });
    transaction.learningTest.findUnique.mockResolvedValue(privateAnchor);
    transaction.learningTest.findMany.mockResolvedValue([privateAnchor]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'admin-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: 'Policy review case 42',
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [{ testId: 'test-1', title: 'Source test' }] });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ reason: 'Policy review case 42' }),
    });
  });

  it('should_deny_previewing_content_related_to_a_case_opened_by_the_actor', async () => {
    transaction.learningModerationCase.findFirst.mockResolvedValue({ id: 'own-case' });

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTest.findMany).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_filter_retained_evidence_for_a_case_opened_by_the_actor_during_retention', async () => {
    const deletedTest = makeTest({
      id: 'deleted-test',
      currentVersionId: 'deleted-version',
      deletedAt: publicDate,
      lineageId: 'deleted-lineage',
    });
    transaction.learningTest.findMany.mockResolvedValue([makeTest(), deletedTest]);
    transaction.learningTestRestriction.findMany.mockResolvedValue([]);
    transaction.learningTestVersion.findMany.mockResolvedValue([
      { id: 'version-1', testId: 'test-1', title: 'Source test' },
      { id: 'deleted-version', testId: 'deleted-test', title: 'Retained evidence' },
    ]);
    const actorCase = {
      scope: 'TEST',
      state: 'CLOSED',
      evidenceExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      rootLineageId: 'deleted-lineage',
      topicId: null,
      testRestrictions: [],
      topicRestrictions: [],
    };
    transaction.learningModerationCase.findMany
      .mockResolvedValueOnce([actorCase])
      .mockResolvedValueOnce([actorCase]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [{ testId: 'test-1' }] });
  });

  it('should_reject_a_cursor_from_a_different_lineage', async () => {
    transaction.learningTest.findUnique
      .mockResolvedValueOnce(makeTest())
      .mockResolvedValueOnce(makeTest())
      .mockResolvedValueOnce(makeTest({ id: 'other-test', lineage: { rootId: 'other-root' } }));

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: 'other-test',
        first: 20,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('should_advance_a_cursor_when_self_moderation_filters_a_candidate_page', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      makeTest(),
      makeTest({ id: 'test-2', currentVersionId: 'version-2', lineageId: 'lineage-2' }),
    ]);
    transaction.learningModerationCase.findMany.mockResolvedValue([
      {
        scope: 'TEST',
        state: 'OPEN',
        evidenceExpiresAt: null,
        rootLineageId: 'lineage-1',
        topicId: null,
        testRestrictions: [],
        topicRestrictions: [],
      },
    ]);

    await expect(
      reader.previewLineageBlockImpact({
        actorUserId: 'moderator-1',
        testId: 'test-1',
        afterTestId: null,
        first: 1,
        reason: null,
        requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
      }),
    ).resolves.toMatchObject({ entries: [], hasNextPage: true, endCursor: 'test-1' });
  });
});
