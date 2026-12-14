import { PrismaClient } from '@prisma/client';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import type { ResolveLearningModerationCaseCommand } from '../../../../application/commands/content-moderation/resolve-learning-moderation-case.command';
import { PrismaLearningModerationCaseResolverRepository } from '../../../../infrastructure/persistence/content-moderation/prisma-learning-moderation-case-resolver.repository';

type TransactionDouble = {
  $executeRaw: jest.Mock<Promise<number>, [TemplateStringsArray, ...unknown[]]>;
  $queryRaw: jest.Mock<Promise<Array<{ id: string }>>, [TemplateStringsArray, ...unknown[]]>;
  platformRoleAssignment: {
    findUnique: jest.Mock<Promise<{ role: string } | null>, [unknown]>;
  };
  learningModerationCase: {
    findUnique: jest.Mock<
      Promise<{
        id: string;
        scope: string;
        rootLineageId: string | null;
        topicId: string | null;
        openedByUserId: string | null;
        state: string;
        testRestrictions: Array<{ lineageId: string }>;
        topicRestrictions: Array<{ topicId: string }>;
      } | null>,
      [unknown]
    >;
    update: jest.Mock<Promise<unknown>, [unknown]>;
  };
  learningLineage: {
    findMany: jest.Mock<Promise<Array<{ id: string; rootId: string }>>, [unknown]>;
  };
  learningTest: {
    findMany: jest.Mock<
      Promise<Array<{ ownerUserId: string; topicId?: string | null }>>,
      [unknown]
    >;
  };
  learningTopic: {
    findMany: jest.Mock<Promise<Array<{ ownerUserId: string }>>, [unknown]>;
  };
  learningTestRestriction: {
    updateMany: jest.Mock<Promise<{ count: number }>, [unknown]>;
  };
  learningTopicRestriction: {
    updateMany: jest.Mock<Promise<{ count: number }>, [unknown]>;
  };
  platformAuditEvent: {
    findFirst: jest.Mock<
      Promise<{
        actorUserId: string | null;
        action: string;
        targetKind: string;
        targetId: string;
        reason: string;
        details: unknown;
      } | null>,
      [unknown]
    >;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
};

describe('PrismaLearningModerationCaseResolverRepository', () => {
  const command: ResolveLearningModerationCaseCommand = {
    actorUserId: 'moderator-2',
    caseId: 'case-1',
    reason: 'Evidence reviewed and restriction no longer applies',
    idempotencyKey: 'f9bd4ccf-f33c-46dc-b9b0-143224d9d4d5',
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  let transaction: TransactionDouble;
  let repository: PrismaLearningModerationCaseResolverRepository;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
    transaction = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'case-1' }]),
      platformRoleAssignment: {
        findUnique: jest.fn().mockResolvedValue({ role: 'SENIOR_MODERATOR' }),
      },
      learningModerationCase: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'case-1',
          scope: 'TEST_LINEAGE',
          rootLineageId: 'lineage-root',
          topicId: null,
          openedByUserId: 'moderator-1',
          state: 'OPEN',
          testRestrictions: [{ lineageId: 'lineage-root' }, { lineageId: 'lineage-child' }],
          topicRestrictions: [],
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      learningLineage: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'lineage-root', rootId: 'lineage-root' },
          { id: 'lineage-child', rootId: 'lineage-root' },
        ]),
      },
      learningTest: {
        findMany: jest.fn().mockResolvedValue([
          { ownerUserId: 'owner-1', topicId: 'topic-1' },
          { ownerUserId: 'owner-2', topicId: null },
        ]),
      },
      learningTopic: { findMany: jest.fn().mockResolvedValue([{ ownerUserId: 'topic-owner' }]) },
      learningTestRestriction: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
      learningTopicRestriction: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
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
    repository = new PrismaLearningModerationCaseResolverRepository(prisma);
  });

  afterEach(() => jest.useRealTimers());

  it('should_close_one_case_and_lift_only_its_restrictions_with_evidence_retention', async () => {
    await expect(repository.resolveCase(command)).resolves.toEqual({
      caseId: 'case-1',
      state: 'CLOSED',
      closedAt: new Date('2026-12-08T12:00:00.000Z'),
      evidenceExpiresAt: new Date('2027-01-07T12:00:00.000Z'),
      liftedTestRestrictionCount: 2,
      liftedTopicRestrictionCount: 0,
    });
    expect(transaction.learningTestRestriction.updateMany).toHaveBeenCalledWith({
      where: { caseId: 'case-1', liftedAt: null },
      data: {
        liftedAt: new Date('2026-12-08T12:00:00.000Z'),
        liftedByUserId: 'moderator-2',
        liftReason: command.reason,
      },
    });
    expect(transaction.learningTopicRestriction.updateMany).toHaveBeenCalledWith({
      where: { caseId: 'case-1', liftedAt: null },
      data: expect.objectContaining({ liftedByUserId: 'moderator-2' }),
    });
    expect(transaction.learningModerationCase.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: {
        state: 'CLOSED',
        closedAt: new Date('2026-12-08T12:00:00.000Z'),
        evidenceExpiresAt: new Date('2027-01-07T12:00:00.000Z'),
      },
    });
    expect(transaction.platformAuditEvent.create).toHaveBeenCalledTimes(1);
  });

  it('should_replay_the_original_resolution_for_the_same_idempotency_key', async () => {
    transaction.platformAuditEvent.findFirst.mockResolvedValue({
      actorUserId: command.actorUserId,
      action: 'MODERATION_CASE_RESOLVED',
      targetKind: 'MODERATION_CASE',
      targetId: command.caseId,
      reason: command.reason,
      details: {
        caseId: command.caseId,
        idempotencyKey: command.idempotencyKey,
        closedAt: '2026-12-08T12:00:00.000Z',
        evidenceExpiresAt: '2027-01-07T12:00:00.000Z',
        liftedTestRestrictionCount: 2,
        liftedTopicRestrictionCount: 0,
      },
    });

    await expect(repository.resolveCase(command)).resolves.toMatchObject({
      state: 'CLOSED',
      liftedTestRestrictionCount: 2,
    });
    expect(transaction.learningModerationCase.update).not.toHaveBeenCalled();
    expect(transaction.platformAuditEvent.create).not.toHaveBeenCalled();
  });

  it('should_reject_reusing_an_idempotency_key_for_another_actor_or_reason', async () => {
    transaction.platformAuditEvent.findFirst.mockResolvedValue({
      actorUserId: 'another-actor',
      action: 'MODERATION_CASE_RESOLVED',
      targetKind: 'MODERATION_CASE',
      targetId: command.caseId,
      reason: command.reason,
      details: {},
    });

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.learningModerationCase.update).not.toHaveBeenCalled();
  });

  it('should_reject_a_role_without_case_resolution_permission', async () => {
    transaction.platformRoleAssignment.findUnique.mockResolvedValue({ role: 'MODERATOR' });

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningModerationCase.update).not.toHaveBeenCalled();
  });

  it('should_reject_a_case_the_actor_opened', async () => {
    transaction.learningModerationCase.findUnique.mockResolvedValue({
      id: 'case-1',
      scope: 'TEST_LINEAGE',
      rootLineageId: 'lineage-root',
      topicId: null,
      openedByUserId: command.actorUserId,
      state: 'OPEN',
      testRestrictions: [],
      topicRestrictions: [],
    });

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTestRestriction.updateMany).not.toHaveBeenCalled();
  });

  it('should_reject_a_case_when_the_actor_owns_any_targeted_test', async () => {
    transaction.learningTest.findMany.mockResolvedValue([
      { ownerUserId: command.actorUserId, topicId: null },
    ]);

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTestRestriction.updateMany).not.toHaveBeenCalled();
  });

  it('should_allow_a_moderator_who_owns_an_unrelated_test_in_a_target_test_topic', async () => {
    transaction.learningTest.findMany
      .mockResolvedValueOnce([
        { ownerUserId: 'owner-1', topicId: 'topic-1' },
        { ownerUserId: 'owner-2', topicId: null },
      ])
      .mockResolvedValueOnce([{ ownerUserId: command.actorUserId }]);

    await expect(repository.resolveCase(command)).resolves.toMatchObject({
      state: 'CLOSED',
      liftedTestRestrictionCount: 2,
    });
    expect(transaction.learningTest.findMany).toHaveBeenCalledTimes(1);
  });

  it('should_lift_topic_restrictions_for_an_independent_topic_case', async () => {
    transaction.learningModerationCase.findUnique.mockResolvedValue({
      id: 'case-1',
      scope: 'TOPIC',
      rootLineageId: null,
      topicId: 'topic-1',
      openedByUserId: 'moderator-1',
      state: 'OPEN',
      testRestrictions: [],
      topicRestrictions: [{ topicId: 'topic-1' }],
    });
    transaction.learningTest.findMany.mockResolvedValue([]);
    transaction.learningTopic.findMany.mockResolvedValue([{ ownerUserId: 'topic-owner' }]);
    transaction.learningTestRestriction.updateMany.mockResolvedValue({ count: 0 });
    transaction.learningTopicRestriction.updateMany.mockResolvedValue({ count: 1 });

    await expect(repository.resolveCase(command)).resolves.toMatchObject({
      liftedTestRestrictionCount: 0,
      liftedTopicRestrictionCount: 1,
    });
    expect(transaction.learningTopicRestriction.updateMany).toHaveBeenCalledWith({
      where: { caseId: 'case-1', liftedAt: null },
      data: expect.objectContaining({ liftedByUserId: command.actorUserId }),
    });
  });

  it('should_reject_a_case_when_the_actor_owns_the_restricted_topic', async () => {
    transaction.learningModerationCase.findUnique.mockResolvedValue({
      id: 'case-1',
      scope: 'TOPIC',
      rootLineageId: null,
      topicId: 'topic-1',
      openedByUserId: 'moderator-1',
      state: 'OPEN',
      testRestrictions: [],
      topicRestrictions: [{ topicId: 'topic-1' }],
    });
    transaction.learningTest.findMany.mockResolvedValue([]);
    transaction.learningTopic.findMany.mockResolvedValue([{ ownerUserId: command.actorUserId }]);

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTopicRestriction.updateMany).not.toHaveBeenCalled();
  });

  it('should_reject_a_topic_case_when_the_actor_owns_an_embedded_test', async () => {
    transaction.learningModerationCase.findUnique.mockResolvedValue({
      id: 'case-1',
      scope: 'TOPIC',
      rootLineageId: null,
      topicId: 'topic-1',
      openedByUserId: 'moderator-1',
      state: 'OPEN',
      testRestrictions: [],
      topicRestrictions: [{ topicId: 'topic-1' }],
    });
    transaction.learningTest.findMany.mockResolvedValue([
      { ownerUserId: command.actorUserId, topicId: 'topic-1' },
    ]);
    transaction.learningTopic.findMany.mockResolvedValue([{ ownerUserId: 'topic-owner' }]);

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.learningTopicRestriction.updateMany).not.toHaveBeenCalled();
  });

  it('should_reject_a_case_that_is_already_closed_without_replaying_an_operation', async () => {
    transaction.learningModerationCase.findUnique.mockResolvedValue({
      id: 'case-1',
      scope: 'TEST_LINEAGE',
      rootLineageId: 'lineage-root',
      topicId: null,
      openedByUserId: 'moderator-1',
      state: 'CLOSED',
      testRestrictions: [],
      topicRestrictions: [],
    });

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.learningModerationCase.update).not.toHaveBeenCalled();
  });

  it('should_return_not_found_when_the_case_does_not_exist', async () => {
    transaction.$queryRaw.mockResolvedValue([]);

    await expect(repository.resolveCase(command)).rejects.toBeInstanceOf(NotFoundException);
  });
});
