import type { PrismaClient } from '@prisma/client';
import {
  ConflictException,
  ForbiddenException,
} from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import type { BlockLearningTestLineageCommand } from '../../../../application/commands/content-moderation/block-learning-test-lineage.command';
import { PrismaLearningTestLineageBlocker } from '../../../../infrastructure/persistence/content-moderation/prisma-learning-test-lineage-blocker.repository';

type TestRecord = {
  readonly id: string;
  readonly lineageId: string;
  readonly ownerUserId: string | null;
  readonly topicId: string | null;
  readonly currentVersionId?: string | null;
  readonly publishedAt?: Date | null;
  readonly deletedAt?: Date | null;
};

type AuditRecord = {
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetKind: string;
  readonly targetId: string;
  readonly reason: string;
  readonly details: unknown;
};

type TransactionDouble = {
  $executeRaw: jest.Mock<Promise<number>, []>;
  $queryRaw: jest.Mock<Promise<Array<{ id?: string; treeRevision?: number }>>, [unknown]>;
  learningLineage: {
    findMany: jest.Mock<Promise<Array<{ id: string; parentId: string | null }>>, [unknown]>;
  };
  platformRoleAssignment: {
    findUnique: jest.Mock<Promise<{ role: string } | null>, [unknown]>;
  };
  learningTest: {
    findUnique: jest.Mock<Promise<unknown>, [unknown]>;
    findMany: jest.Mock<Promise<TestRecord[]>, [unknown]>;
  };
  learningModerationCase: {
    findFirst: jest.Mock<Promise<unknown>, [unknown]>;
    create: jest.Mock<Promise<{ id: string }>, [unknown]>;
  };
  learningTestRestriction: {
    findFirst: jest.Mock<Promise<{ caseId: string } | null>, [unknown]>;
    createMany: jest.Mock<
      Promise<{ count: number }>,
      [
        {
          readonly data: Array<{
            readonly caseId: string;
            readonly lineageId: string;
            readonly appliedAt?: Date;
          }>;
        },
      ]
    >;
  };
  learningEvidence: {
    createMany: jest.Mock<Promise<{ count: number }>, [unknown]>;
  };
  platformAuditEvent: {
    findFirst: jest.Mock<Promise<AuditRecord | null>, [unknown]>;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
};

describe('PrismaLearningTestLineageBlocker', () => {
  const command: BlockLearningTestLineageCommand = {
    actorUserId: 'moderator-1',
    testId: 'test-1',
    expectedScopeRevision: 9,
    reason: 'Policy violation confirmed',
    idempotencyKey: 'fa323cf9-c5bb-4386-9887-2b1a9f39381e',
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  const anchor = {
    id: 'test-1',
    publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    currentVersionId: 'version-1',
    visibility: 'PUBLIC',
    ownerUserId: 'owner-1',
    deletedAt: null,
    topicId: null,
    lineageId: 'lineage-root-1',
    lineage: { rootId: 'lineage-root-1' },
    topic: null,
  };
  let transaction: TransactionDouble;
  let blocker: PrismaLearningTestLineageBlocker;

  beforeEach(() => {
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ treeRevision: 9 }])
        .mockResolvedValueOnce([{ id: 'test-1' }, { id: 'test-2' }]),
      learningLineage: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'lineage-root-1', parentId: null },
          { id: 'lineage-2', parentId: 'lineage-root-1' },
        ]),
      },
      platformRoleAssignment: {
        findUnique: jest.fn().mockResolvedValue({ role: 'SENIOR_MODERATOR' }),
      },
      learningTest: {
        findUnique: jest.fn().mockResolvedValue(anchor),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'test-1',
            lineageId: 'lineage-root-1',
            ownerUserId: 'owner-1',
            topicId: null,
            currentVersionId: 'version-1',
            publishedAt: new Date('2026-12-01T00:00:00.000Z'),
            deletedAt: null,
          },
          {
            id: 'test-2',
            lineageId: 'lineage-2',
            ownerUserId: 'owner-2',
            topicId: null,
            currentVersionId: 'version-2',
            publishedAt: new Date('2026-12-02T00:00:00.000Z'),
            deletedAt: new Date('2026-12-03T00:00:00.000Z'),
          },
        ]),
      },
      learningModerationCase: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'case-1' }),
      },
      learningTestRestriction: {
        findFirst: jest.fn().mockResolvedValue(null),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      learningEvidence: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      platformAuditEvent: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const prisma = {
      $transaction: jest.fn(async <T>(callback: (tx: TransactionDouble) => Promise<T>) =>
        callback(transaction),
      ),
    } as unknown as PrismaClient;
    blocker = new PrismaLearningTestLineageBlocker(prisma);
  });

  it('should_create_one_case_and_restrictions_for_every_lineage_member_atomically', async () => {
    await expect(blocker.blockTestLineage(command)).resolves.toEqual({
      caseId: 'case-1',
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      affectedTestCount: 2,
    });

    expect(transaction.learningModerationCase.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        scope: 'TEST_LINEAGE',
        rootLineageId: 'lineage-root-1',
        openedByUserId: command.actorUserId,
        scopeRevision: 9,
        state: 'OPEN',
      }),
      select: { id: true },
    });
    expect(transaction.learningTestRestriction.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ caseId: 'case-1', lineageId: 'lineage-root-1' }),
        expect.objectContaining({ caseId: 'case-1', lineageId: 'lineage-2' }),
      ]),
    });
    expect(transaction.learningEvidence.createMany).toHaveBeenCalledWith({
      data: [
        { caseId: 'case-1', testVersionId: 'version-1' },
        { caseId: 'case-1', testVersionId: 'version-2' },
      ],
    });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledTimes(1);
  });

  it('should_not_create_version_evidence_for_unpublished_lineage_members', async () => {
    transaction.$queryRaw.mockReset();
    transaction.$queryRaw
      .mockResolvedValueOnce([{ treeRevision: 9 }])
      .mockResolvedValueOnce([{ id: 'test-1' }]);
    transaction.learningLineage.findMany.mockResolvedValue([
      { id: 'lineage-root-1', parentId: null },
    ]);
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-root-1',
        ownerUserId: 'owner-1',
        topicId: null,
        currentVersionId: null,
        publishedAt: null,
      },
    ]);

    await blocker.blockTestLineage(command);

    expect(transaction.learningEvidence.createMany).not.toHaveBeenCalled();
  });

  it('should_reject_a_lineage_already_blocked_by_an_open_case_without_writing', async () => {
    transaction.learningTestRestriction.findFirst.mockResolvedValue({ caseId: 'case-0' });

    await expect(blocker.blockTestLineage(command)).rejects.toThrow(
      new ConflictException(LEARNING_ERRORS.LINEAGE_ALREADY_BLOCKED),
    );
    expect(transaction.learningTestRestriction.findFirst).toHaveBeenCalledWith({
      where: { lineageId: { in: ['lineage-2', 'lineage-root-1'] }, liftedAt: null },
      select: { caseId: true },
    });
    expect(transaction.learningModerationCase.create).not.toHaveBeenCalled();
    expect(transaction.learningTestRestriction.createMany).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_reject_a_preview_whose_lineage_revision_is_stale_without_writing', async () => {
    transaction.$queryRaw.mockReset();
    transaction.$queryRaw.mockResolvedValueOnce([{ treeRevision: 10 }]);

    await expect(blocker.blockTestLineage(command)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.learningModerationCase.create).not.toHaveBeenCalled();
    expect(transaction.learningTestRestriction.createMany).not.toHaveBeenCalled();
    expect(transaction.learningEvidence.createMany).not.toHaveBeenCalled();
  });

  it('should_reject_a_lineage_that_contains_the_actor_own_test_without_writing', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      {
        id: 'test-1',
        lineageId: 'lineage-root-1',
        ownerUserId: 'moderator-1',
        topicId: null,
      },
      { id: 'test-2', lineageId: 'lineage-2', ownerUserId: 'owner-2', topicId: null },
    ]);

    await expect(blocker.blockTestLineage(command)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningModerationCase.create).not.toHaveBeenCalled();
    expect(transaction.learningTestRestriction.createMany).not.toHaveBeenCalled();
  });

  it('should_replay_the_original_result_for_the_same_idempotency_key_and_arguments', async () => {
    transaction.platformAuditEvent.findFirst.mockResolvedValue({
      actorUserId: command.actorUserId,
      action: 'MODERATION_LINEAGE_BLOCKED',
      targetKind: 'TEST_LINEAGE',
      targetId: 'lineage-root-1',
      reason: command.reason,
      details: {
        idempotencyKey: command.idempotencyKey,
        testId: command.testId,
        expectedScopeRevision: command.expectedScopeRevision,
        caseId: 'case-1',
        rootLineageId: 'lineage-root-1',
        scopeRevision: 9,
        affectedTestCount: 2,
      },
    });

    await expect(blocker.blockTestLineage(command)).resolves.toEqual({
      caseId: 'case-1',
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      affectedTestCount: 2,
    });
    expect(transaction.learningModerationCase.create).not.toHaveBeenCalled();
    expect(transaction.learningTestRestriction.createMany).not.toHaveBeenCalled();
  });

  it('should_reject_reusing_an_idempotency_key_for_a_different_test', async () => {
    transaction.platformAuditEvent.findFirst.mockResolvedValue({
      actorUserId: command.actorUserId,
      action: 'MODERATION_LINEAGE_BLOCKED',
      targetKind: 'TEST_LINEAGE',
      targetId: 'lineage-root-1',
      reason: command.reason,
      details: {
        idempotencyKey: command.idempotencyKey,
        testId: 'another-test',
        expectedScopeRevision: command.expectedScopeRevision,
        caseId: 'case-1',
        rootLineageId: 'lineage-root-1',
        scopeRevision: 9,
        affectedTestCount: 2,
      },
    });

    await expect(blocker.blockTestLineage(command)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.learningModerationCase.create).not.toHaveBeenCalled();
  });

  it('should_allow_a_senior_moderator_to_block_a_private_anchor_without_reading_its_content', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      ...anchor,
      visibility: 'PRIVATE',
    });

    await expect(blocker.blockTestLineage(command)).resolves.toMatchObject({
      affectedTestCount: 2,
    });
    expect(transaction.learningModerationCase.create).toHaveBeenCalledTimes(1);
    expect(transaction.learningTestRestriction.createMany).toHaveBeenCalledTimes(1);
  });

  it('should_allow_a_senior_moderator_to_block_an_unpublished_anchor_without_reading_its_content', async () => {
    transaction.learningTest.findUnique.mockResolvedValue({
      ...anchor,
      publishedAt: null,
      currentVersionId: null,
    });

    await expect(blocker.blockTestLineage(command)).resolves.toMatchObject({
      affectedTestCount: 2,
    });
    expect(transaction.learningModerationCase.create).toHaveBeenCalledTimes(1);
    expect(transaction.learningTestRestriction.createMany).toHaveBeenCalledTimes(1);
  });

  it('should_block_only_the_selected_copy_and_its_descendants', async () => {
    transaction.learningLineage.findMany.mockResolvedValue([
      { id: 'lineage-root-1', parentId: null },
      { id: 'lineage-1', parentId: 'lineage-root-1' },
      { id: 'lineage-2', parentId: 'lineage-1' },
      { id: 'lineage-3', parentId: 'lineage-2' },
      { id: 'lineage-sibling', parentId: 'lineage-root-1' },
    ]);
    transaction.learningTest.findUnique.mockResolvedValue({
      ...anchor,
      id: 'test-2',
      lineageId: 'lineage-2',
    });
    const scopedTests = [
      { id: 'test-2', lineageId: 'lineage-2', ownerUserId: 'owner-2', topicId: null },
      { id: 'test-3', lineageId: 'lineage-3', ownerUserId: 'owner-3', topicId: null },
    ];
    transaction.learningTest.findMany
      .mockResolvedValueOnce(scopedTests)
      .mockResolvedValueOnce(scopedTests);

    await expect(blocker.blockTestLineage({ ...command, testId: 'test-2' })).resolves.toEqual({
      caseId: 'case-1',
      rootLineageId: 'lineage-root-1',
      scopeRevision: 9,
      affectedTestCount: 2,
    });

    const write = transaction.learningTestRestriction.createMany.mock.calls[0]?.[0];
    expect(write?.data.map(({ lineageId }) => lineageId)).toEqual(['lineage-2', 'lineage-3']);
  });
});
