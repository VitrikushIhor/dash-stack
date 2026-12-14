import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import type { PurgeLearningContentCommand } from '../../application/commands/content-moderation/purge-learning-content.command';
import { PrismaLearningContentPurgeRepository } from '../../infrastructure/persistence/content-moderation/prisma-learning-content-purge.repository';

const databaseUrl = requireLearningTestDatabaseUrl('Learning content purge');
const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_REASON = 'Illegal content confirmed by legal review';

type ContentFixture = {
  readonly adminUserId: string;
  readonly ownerUserId: string;
  readonly learnerUserId: string;
};

type TestContent = {
  readonly testId: string;
  readonly versionId: string;
};

type TopicContent = {
  readonly topicId: string;
  readonly topicVersionId: string;
  readonly test: TestContent;
};

describe('Learning content purge PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningContentPurgeRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningContentPurgeRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  async function createUsers(): Promise<ContentFixture> {
    const fixture: ContentFixture = {
      adminUserId: randomUUID(),
      ownerUserId: randomUUID(),
      learnerUserId: randomUUID(),
    };
    await prisma.user.createMany({
      data: Object.values(fixture).map((id) => ({ id, email: `${id}@example.test` })),
    });
    await prisma.platformRoleAssignment.create({
      data: { userId: fixture.adminUserId, role: 'PLATFORM_ADMIN' },
    });
    return fixture;
  }

  async function createAsset(): Promise<string> {
    const assetId = randomUUID();
    await prisma.learningAsset.create({
      data: {
        id: assetId,
        storageKey: `learning/${assetId}.webp`,
        mimeType: 'image/webp',
        byteSize: 1,
        width: 1,
        height: 1,
        state: 'READY',
        leaseExpiresAt: new Date(Date.now() + DAY_MS),
      },
    });
    return assetId;
  }

  async function createTest(
    fixture: ContentFixture,
    topicId: string | null = null,
  ): Promise<TestContent> {
    const testId = randomUUID();
    const versionId = randomUUID();
    const group = { groupKey: 'group-1', position: 0, instruction: {}, material: {} };
    const question = {
      questionKey: 'question-1',
      groupKey: 'group-1',
      position: 0,
      kind: 'TEXT',
      prompt: {},
      configuration: {},
      solution: {},
      explanation: {},
    };
    await prisma.learningLineage.create({ data: { id: testId, rootId: testId } });
    await prisma.learningTest.create({
      data: {
        id: testId,
        ownerUserId: fixture.ownerUserId,
        lineageId: testId,
        topicId,
        visibility: topicId === null ? 'PUBLIC' : null,
      },
    });
    await prisma.learningTestDraft.create({ data: { testId } });
    await prisma.learningTestDraftGroup.create({ data: { testId, ...group } });
    await prisma.learningTestDraftQuestion.create({ data: { testId, ...question } });
    await prisma.learningTestVersion.create({
      data: { id: versionId, testId, versionNumber: 1, scoringVersion: 1, maxPoints: 1 },
    });
    await prisma.learningTestVersionGroup.create({ data: { versionId, ...group } });
    await prisma.learningTestVersionQuestion.create({
      data: { versionId, ...question, maxPoints: 1 },
    });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { currentVersionId: versionId, publishedAt: new Date() },
    });
    const assetId = await createAsset();
    await prisma.learningMediaUse.createMany({
      data: [
        { assetId, testDraftId: testId },
        { assetId, testVersionId: versionId },
      ],
    });
    await createAttempt(fixture, { testId, versionId });
    return { testId, versionId };
  }

  async function createAttempt(fixture: ContentFixture, test: TestContent): Promise<void> {
    const openingId = randomUUID();
    const principalKey = `user:${fixture.learnerUserId}`;
    const openedAt = new Date();
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId: test.testId,
        testVersionId: test.versionId,
        userId: fixture.learnerUserId,
        principalKind: 'USER',
        principalKey,
        presentationSeed: randomUUID(),
        createdAt: openedAt,
        expiresAt: new Date(openedAt.getTime() + DAY_MS),
      },
    });
    await prisma.learningAttempt.create({
      data: {
        openingId,
        testId: test.testId,
        testVersionId: test.versionId,
        userId: fixture.learnerUserId,
        principalKind: 'USER',
        principalKey,
        answers: [],
        presentation: {},
        result: { score: 1 },
        submittedAt: openedAt,
        expiresAt: new Date(openedAt.getTime() + 3 * DAY_MS),
      },
    });
  }

  async function createTopic(fixture: ContentFixture): Promise<TopicContent> {
    const topicId = randomUUID();
    const topicVersionId = randomUUID();
    await prisma.learningTopic.create({
      data: { id: topicId, ownerUserId: fixture.ownerUserId, visibility: 'PUBLIC' },
    });
    await prisma.learningTopicDraft.create({ data: { topicId, materials: [] } });
    const test = await createTest(fixture, topicId);
    await prisma.learningTopicDraftExercise.create({
      data: { topicId, testId: test.testId, position: 0 },
    });
    await prisma.learningTopicVersion.create({
      data: { id: topicVersionId, topicId, versionNumber: 1, materials: [] },
    });
    await prisma.learningTopicVersionExercise.create({
      data: { topicVersionId, testId: test.testId, testVersionId: test.versionId, position: 0 },
    });
    await prisma.learningTopic.update({
      where: { id: topicId },
      data: { currentVersionId: topicVersionId, publishedAt: new Date() },
    });
    await prisma.learningMediaUse.create({
      data: { assetId: await createAsset(), topicVersionId },
    });
    return { topicId, topicVersionId, test };
  }

  function purgeCommand(
    fixture: ContentFixture,
    target: Pick<PurgeLearningContentCommand, 'targetKind' | 'targetId'>,
  ): PurgeLearningContentCommand {
    return {
      actorUserId: fixture.adminUserId,
      ...target,
      reason: PURGE_REASON,
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    };
  }

  async function countTestContent(test: TestContent): Promise<number[]> {
    return Promise.all([
      prisma.learningAttempt.count({ where: { testId: test.testId } }),
      prisma.learningOpening.count({ where: { testId: test.testId } }),
      prisma.learningMediaUse.count({
        where: { OR: [{ testDraftId: test.testId }, { testVersionId: test.versionId }] },
      }),
      prisma.learningTestVersion.count({ where: { testId: test.testId } }),
      prisma.learningTestVersionQuestion.count({ where: { versionId: test.versionId } }),
      prisma.learningTestDraft.count({ where: { testId: test.testId } }),
      prisma.learningTestDraftQuestion.count({ where: { testId: test.testId } }),
    ]);
  }

  describe('success', () => {
    it('should_remove_all_test_content_and_keep_a_private_tombstone_with_its_lineage', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);
      const command = purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId });

      const result = await repository.purge(command);

      expect(result).toMatchObject({ purgedTestCount: 1, deletedAttemptCount: 1 });
      await expect(countTestContent(test)).resolves.toEqual([0, 0, 0, 0, 0, 0, 0]);
      await expect(
        prisma.learningTest.findUniqueOrThrow({ where: { id: test.testId } }),
      ).resolves.toMatchObject({
        visibility: 'PRIVATE',
        currentVersionId: null,
        publishedAt: null,
        deletedAt: result.purgedAt,
        accessRevision: 1,
      });
      await expect(prisma.learningLineage.count({ where: { id: test.testId } })).resolves.toBe(1);
      await expect(
        prisma.platformAuditEvent.count({
          where: { action: 'MODERATION_TEST_PURGED', targetId: test.testId },
        }),
      ).resolves.toBe(1);
    });

    it('should_replay_a_repeated_request_without_a_second_audit_event', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);
      const command = purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId });

      const first = await repository.purge(command);
      const replay = await repository.purge({ ...command, requestId: randomUUID() });

      expect(replay).toEqual(first);
      await expect(
        prisma.platformAuditEvent.count({ where: { targetId: test.testId } }),
      ).resolves.toBe(1);
    });

    it('should_purge_a_topic_with_its_embedded_tests_versions_and_media', async () => {
      const fixture = await createUsers();
      const topic = await createTopic(fixture);

      const result = await repository.purge(
        purgeCommand(fixture, { targetKind: 'TOPIC', targetId: topic.topicId }),
      );

      expect(result).toMatchObject({ purgedTestCount: 1, deletedAttemptCount: 1 });
      await expect(countTestContent(topic.test)).resolves.toEqual([0, 0, 0, 0, 0, 0, 0]);
      await expect(
        Promise.all([
          prisma.learningTopicVersion.count({ where: { topicId: topic.topicId } }),
          prisma.learningTopicDraft.count({ where: { topicId: topic.topicId } }),
          prisma.learningTopicDraftExercise.count({ where: { topicId: topic.topicId } }),
          prisma.learningMediaUse.count({ where: { topicVersionId: topic.topicVersionId } }),
        ]),
      ).resolves.toEqual([0, 0, 0, 0]);
      await expect(
        prisma.learningTopic.findUniqueOrThrow({ where: { id: topic.topicId } }),
      ).resolves.toMatchObject({ currentVersionId: null, deletedAt: result.purgedAt });
      await expect(
        prisma.learningTest.findUniqueOrThrow({ where: { id: topic.test.testId } }),
      ).resolves.toMatchObject({ topicId: topic.topicId, visibility: null });
    });

    it('should_detach_a_purged_test_from_its_topic_draft_when_it_is_not_published', async () => {
      const fixture = await createUsers();
      const topic = await createTopic(fixture);
      await prisma.learningTopic.update({
        where: { id: topic.topicId },
        data: { currentVersionId: null },
      });

      await repository.purge(
        purgeCommand(fixture, { targetKind: 'TEST', targetId: topic.test.testId }),
      );

      await expect(
        prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId: topic.topicId } }),
      ).resolves.toMatchObject({ revision: 1 });
      await expect(
        prisma.learningTopicVersionExercise.count({ where: { testId: topic.test.testId } }),
      ).resolves.toBe(0);
    });
  });

  describe('rejection', () => {
    it('should_reject_a_moderator_without_the_platform_admin_role', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);
      await prisma.platformRoleAssignment.update({
        where: { userId: fixture.adminUserId },
        data: { role: 'SENIOR_MODERATOR' },
      });

      await expect(
        repository.purge(purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId })),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(countTestContent(test)).resolves.toEqual([1, 1, 2, 1, 1, 1, 1]);
    });

    it('should_reject_purging_content_the_admin_owns', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);

      await expect(
        repository.purge({
          ...purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId }),
          actorUserId: fixture.ownerUserId,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await prisma.platformRoleAssignment.create({
        data: { userId: fixture.ownerUserId, role: 'PLATFORM_ADMIN' },
      });
      await expect(
        repository.purge({
          ...purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId }),
          actorUserId: fixture.ownerUserId,
        }),
      ).rejects.toThrow('Staff cannot permanently delete their own content');
    });

    it('should_reject_a_test_under_an_active_restriction', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);
      const caseId = randomUUID();
      await prisma.learningModerationCase.create({
        data: {
          id: caseId,
          scope: 'TEST_LINEAGE',
          rootLineageId: test.testId,
          reason: PURGE_REASON,
        },
      });
      await prisma.learningTestRestriction.create({ data: { caseId, lineageId: test.testId } });

      await expect(
        repository.purge(purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId })),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(countTestContent(test)).resolves.toEqual([1, 1, 2, 1, 1, 1, 1]);
    });

    it('should_reject_a_test_retained_as_moderation_evidence', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);
      const caseId = randomUUID();
      await prisma.learningModerationCase.create({
        data: {
          id: caseId,
          scope: 'TEST_LINEAGE',
          rootLineageId: test.testId,
          reason: PURGE_REASON,
          state: 'CLOSED',
          closedAt: new Date(),
          evidenceExpiresAt: new Date(Date.now() + DAY_MS),
        },
      });
      await prisma.learningEvidence.create({ data: { caseId, testVersionId: test.versionId } });

      await expect(
        repository.purge(purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId })),
      ).rejects.toThrow(
        'Content retained as moderation evidence cannot be permanently deleted yet',
      );
    });

    it('should_reject_a_test_pinned_in_the_current_version_of_a_live_topic', async () => {
      const fixture = await createUsers();
      const topic = await createTopic(fixture);

      await expect(
        repository.purge(
          purgeCommand(fixture, { targetKind: 'TEST', targetId: topic.test.testId }),
        ),
      ).rejects.toThrow('Test is part of the current version of a live topic');
      await expect(countTestContent(topic.test)).resolves.toEqual([1, 1, 2, 1, 1, 1, 1]);
    });

    it('should_report_an_already_purged_test_as_not_found', async () => {
      const fixture = await createUsers();
      const test = await createTest(fixture);
      await repository.purge(purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId }));

      await expect(
        repository.purge(purgeCommand(fixture, { targetKind: 'TEST', targetId: test.testId })),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should_reject_an_idempotency_key_reused_for_another_target', async () => {
      const fixture = await createUsers();
      const first = await createTest(fixture);
      const second = await createTest(fixture);
      const command = purgeCommand(fixture, { targetKind: 'TEST', targetId: first.testId });
      await repository.purge(command);

      await expect(
        repository.purge({ ...command, targetId: second.testId }),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(countTestContent(second)).resolves.toEqual([1, 1, 2, 1, 1, 1, 1]);
    });
  });
});
