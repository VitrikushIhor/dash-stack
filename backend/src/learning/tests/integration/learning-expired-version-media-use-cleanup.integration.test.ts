import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { LearningExpiredModerationEvidenceCleanupService } from '../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import { LearningExpiredVersionMediaUseCleanupService } from '../../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('LEARNING_TEST_DATABASE_URL is required');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error('Learning version media-use tests require the dedicated loopback test database');
}

describe('Learning expired version media-use cleanup PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let evidenceCleanup: LearningExpiredModerationEvidenceCleanupService;
  let mediaUseCleanup: LearningExpiredVersionMediaUseCleanupService;
  const lineageIds: string[] = [];
  const testIds: string[] = [];
  const testVersionIds: string[] = [];
  const topicIds: string[] = [];
  const topicVersionIds: string[] = [];
  const assetIds: string[] = [];
  const caseIds: string[] = [];
  const openingIds: string[] = [];
  const userIds: string[] = [];

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    evidenceCleanup = new LearningExpiredModerationEvidenceCleanupService(prisma);
    mediaUseCleanup = new LearningExpiredVersionMediaUseCleanupService(prisma);
  }, 60_000);

  afterAll(async () => database?.close());

  async function createOwner(): Promise<string> {
    const ownerId = randomUUID();
    userIds.push(ownerId);
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
    return ownerId;
  }

  async function createTest(deletedAt: Date | null = null) {
    const testId = randomUUID();
    const lineageId = randomUUID();
    const ownerUserId = await createOwner();
    lineageIds.push(lineageId);
    testIds.push(testId);
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    await prisma.learningTest.create({
      data: {
        id: testId,
        ownerUserId,
        lineageId,
        visibility: 'PUBLIC',
        publishedAt: new Date(),
        deletedAt,
      },
    });
    return { testId, lineageId };
  }

  async function createTestVersion(testId: string, versionNumber: number) {
    const id = randomUUID();
    testVersionIds.push(id);
    await prisma.learningTestVersion.create({
      data: { id, testId, versionNumber, scoringVersion: 1, maxPoints: 1 },
    });
    return id;
  }

  async function createTopic() {
    const topicId = randomUUID();
    const ownerUserId = await createOwner();
    topicIds.push(topicId);
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId } });
    return topicId;
  }

  async function createTopicVersion(topicId: string, versionNumber: number) {
    const id = randomUUID();
    topicVersionIds.push(id);
    await prisma.learningTopicVersion.create({
      data: {
        id,
        topicId,
        versionNumber,
        materials: { type: 'doc', content: [] },
      },
    });
    return id;
  }

  async function createUse(input: { testVersionId?: string; topicVersionId?: string }) {
    const assetId = randomUUID();
    assetIds.push(assetId);
    await prisma.learningAsset.create({
      data: {
        id: assetId,
        storageKey: `learning/${assetId}.webp`,
        mimeType: 'image/webp',
        byteSize: 1,
        width: 1,
        height: 1,
        state: 'READY',
        leaseExpiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    await prisma.learningMediaUse.create({
      data: { assetId, ...input },
    });
    return assetId;
  }

  beforeEach(() => {
    lineageIds.length = 0;
    testIds.length = 0;
    testVersionIds.length = 0;
    topicIds.length = 0;
    topicVersionIds.length = 0;
    assetIds.length = 0;
    caseIds.length = 0;
    openingIds.length = 0;
    userIds.length = 0;
  });

  afterEach(async () => {
    await prisma.learningMediaUse.deleteMany({ where: { assetId: { in: assetIds } } });
    await prisma.learningAttempt.deleteMany({ where: { testId: { in: testIds } } });
    await prisma.learningOpening.deleteMany({ where: { testId: { in: testIds } } });
    await prisma.learningEvidence.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningTestRestriction.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningTopicRestriction.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningModerationCase.deleteMany({ where: { id: { in: caseIds } } });
    await prisma.learningTopicVersionExercise.deleteMany({
      where: { topicVersionId: { in: topicVersionIds } },
    });
    await prisma.learningTopic.updateMany({
      where: { id: { in: topicIds } },
      data: { currentVersionId: null },
    });
    await prisma.learningTest.updateMany({
      where: { id: { in: testIds } },
      data: { currentVersionId: null },
    });
    await prisma.learningTopicVersion.deleteMany({ where: { id: { in: topicVersionIds } } });
    await prisma.learningTestVersion.deleteMany({ where: { id: { in: testVersionIds } } });
    await prisma.learningTopic.deleteMany({ where: { id: { in: topicIds } } });
    await prisma.learningTest.deleteMany({ where: { id: { in: testIds } } });
    await prisma.learningLineage.deleteMany({ where: { id: { in: lineageIds } } });
    await prisma.learningAsset.deleteMany({ where: { id: { in: assetIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it('should_keep_current_and_retained_versions_but_remove_superseded_media_uses', async () => {
    const now = new Date();
    const test = await createTest();
    const oldVersionId = await createTestVersion(test.testId, 1);
    const oldUse = await createUse({ testVersionId: oldVersionId });

    const openingVersionId = await createTestVersion(test.testId, 2);
    const openingUse = await createUse({ testVersionId: openingVersionId });
    const openingId = randomUUID();
    openingIds.push(openingId);
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId: test.testId,
        testVersionId: openingVersionId,
        principalKind: 'GUEST',
        principalKey: `guest:${openingId}`,
        guestSecretHash: randomUUID(),
        presentationSeed: randomUUID(),
        createdAt: new Date(now.getTime() - 60_000),
        expiresAt: new Date(now.getTime() + 23 * 60 * 60 * 1_000),
      },
    });

    const attemptVersionId = await createTestVersion(test.testId, 3);
    const attemptUse = await createUse({ testVersionId: attemptVersionId });
    const attemptOpeningId = randomUUID();
    openingIds.push(attemptOpeningId);
    await prisma.learningOpening.create({
      data: {
        id: attemptOpeningId,
        testId: test.testId,
        testVersionId: attemptVersionId,
        principalKind: 'GUEST',
        principalKey: `guest:${attemptOpeningId}`,
        guestSecretHash: randomUUID(),
        presentationSeed: randomUUID(),
        createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1_000 - 1_000),
        expiresAt: new Date(now.getTime() - 1_000),
      },
    });
    await prisma.learningAttempt.create({
      data: {
        openingId: attemptOpeningId,
        testId: test.testId,
        testVersionId: attemptVersionId,
        principalKind: 'GUEST',
        principalKey: `guest:${attemptOpeningId}`,
        guestResultSecretHash: randomUUID(),
        answers: {},
        presentation: {},
        result: { retained: true },
        submittedAt: new Date(now.getTime() - 2 * 60 * 60 * 1_000),
        expiresAt: new Date(now.getTime() + 22 * 60 * 60 * 1_000),
      },
    });

    const topicId = await createTopic();
    const topicVersionId = await createTopicVersion(topicId, 1);
    await prisma.learningTopic.update({
      where: { id: topicId },
      data: { currentVersionId: topicVersionId },
    });
    const pinnedVersionId = await createTestVersion(test.testId, 4);
    const pinnedUse = await createUse({ testVersionId: pinnedVersionId });
    await prisma.learningTopicVersionExercise.create({
      data: { topicVersionId, testId: test.testId, testVersionId: pinnedVersionId, position: 0 },
    });
    const topicUse = await createUse({ topicVersionId });

    const evidenceVersionId = await createTestVersion(test.testId, 5);
    const evidenceUse = await createUse({ testVersionId: evidenceVersionId });
    const caseId = randomUUID();
    caseIds.push(caseId);
    await prisma.learningModerationCase.create({
      data: {
        id: caseId,
        scope: 'TEST',
        rootLineageId: test.lineageId,
        reason: 'integration test',
        state: 'OPEN',
      },
    });
    await prisma.learningEvidence.create({
      data: { caseId, testVersionId: evidenceVersionId },
    });

    const currentVersionId = await createTestVersion(test.testId, 6);
    await prisma.learningTest.update({
      where: { id: test.testId },
      data: { currentVersionId },
    });
    const currentUse = await createUse({ testVersionId: currentVersionId });

    await expect(mediaUseCleanup.run(now)).resolves.toBe(1);

    const remaining = await prisma.learningMediaUse.findMany({
      where: {
        assetId: {
          in: [oldUse, currentUse, openingUse, attemptUse, pinnedUse, topicUse, evidenceUse],
        },
      },
      select: { assetId: true },
    });
    expect(remaining.map(({ assetId }) => assetId).sort()).toEqual(
      [currentUse, openingUse, attemptUse, pinnedUse, topicUse, evidenceUse].sort(),
    );
  });

  it('should_keep_detached_content_media_until_lifted_case_retention_expires', async () => {
    const now = new Date();
    const test = await createTest(new Date(now.getTime() - 31 * 24 * 60 * 60 * 1_000));
    const topicId = await createTopic();
    const currentVersionId = await createTestVersion(test.testId, 1);
    await prisma.learningTest.update({
      where: { id: test.testId },
      data: { currentVersionId },
    });
    const assetId = await createUse({ testVersionId: currentVersionId });
    const caseId = randomUUID();
    caseIds.push(caseId);
    await prisma.learningModerationCase.create({
      data: {
        id: caseId,
        scope: 'TOPIC',
        topicId,
        reason: 'integration test',
        state: 'CLOSED',
        closedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1_000),
        evidenceExpiresAt: new Date(now.getTime() + 28 * 24 * 60 * 60 * 1_000),
      },
    });
    await prisma.learningTestRestriction.create({
      data: {
        caseId,
        lineageId: test.lineageId,
        liftedAt: new Date(now.getTime() - 1_000),
        liftReason: 'case resolved',
      },
    });
    await prisma.learningEvidence.create({ data: { caseId, testVersionId: currentVersionId } });

    await expect(mediaUseCleanup.run(now)).resolves.toBe(0);
    await prisma.learningModerationCase.update({
      where: { id: caseId },
      data: { evidenceExpiresAt: new Date(now.getTime() - 1_000) },
    });
    await expect(evidenceCleanup.run(now)).resolves.toBe(1);
    await expect(mediaUseCleanup.run(now)).resolves.toBe(1);

    await expect(prisma.learningMediaUse.findMany({ where: { assetId } })).resolves.toHaveLength(0);
    await expect(
      prisma.learningTestVersion.findUnique({ where: { id: currentVersionId } }),
    ).resolves.not.toBeNull();
  });

  async function createDeletedDescendant(input: {
    parentLineageId: string;
    rootLineageId: string;
    topicId?: string;
    now: Date;
  }) {
    const testId = randomUUID();
    const lineageId = randomUUID();
    const deletedAt = new Date(input.now.getTime() - 31 * 24 * 60 * 60 * 1_000);
    testIds.push(testId);
    lineageIds.push(lineageId);
    await prisma.learningLineage.create({
      data: { id: lineageId, rootId: input.rootLineageId, parentId: input.parentLineageId },
    });
    await prisma.learningTest.create({
      data: {
        id: testId,
        ownerUserId: await createOwner(),
        lineageId,
        topicId: input.topicId ?? null,
        visibility: input.topicId ? null : 'PUBLIC',
        publishedAt: deletedAt,
        deletedAt,
      },
    });
    const versionId = await createTestVersion(testId, 1);
    await prisma.learningTest.update({
      where: { id: testId },
      data: { currentVersionId: versionId },
    });
    const assetId = await createUse({ testVersionId: versionId });
    return { testId, lineageId, assetId };
  }

  async function expectMediaUses(assetId: string, count: number) {
    await expect(prisma.learningMediaUse.findMany({ where: { assetId } })).resolves.toHaveLength(
      count,
    );
  }

  it.each([
    ['published', true],
    ['unpublished', false],
  ])('should_keep_deleted_descendant_media_while_a_%s_ancestor_lives', async (_, published) => {
    const now = new Date();
    const ancestor = await createTest();
    if (published) {
      const ancestorVersionId = await createTestVersion(ancestor.testId, 1);
      await prisma.learningTest.update({
        where: { id: ancestor.testId },
        data: { currentVersionId: ancestorVersionId },
      });
    } else {
      await prisma.learningTest.update({
        where: { id: ancestor.testId },
        data: { publishedAt: null, visibility: 'PRIVATE' },
      });
    }
    const { assetId } = await createDeletedDescendant({
      parentLineageId: ancestor.lineageId,
      rootLineageId: ancestor.lineageId,
      now,
    });

    await expect(mediaUseCleanup.run(now)).resolves.toBe(0);

    await prisma.learningTest.update({ where: { id: ancestor.testId }, data: { deletedAt: now } });
    await expect(mediaUseCleanup.run(now)).resolves.toBe(1);
    await expectMediaUses(assetId, 0);
  });

  it('should_keep_deleted_descendant_media_while_a_grandparent_lives_behind_a_deleted_parent', async () => {
    const now = new Date();
    const grandparent = await createTest();
    const parent = await createDeletedDescendant({
      parentLineageId: grandparent.lineageId,
      rootLineageId: grandparent.lineageId,
      now,
    });
    const child = await createDeletedDescendant({
      parentLineageId: parent.lineageId,
      rootLineageId: grandparent.lineageId,
      now,
    });

    await expect(mediaUseCleanup.run(now)).resolves.toBe(0);
    await expectMediaUses(child.assetId, 1);
  });

  it('should_remove_deleted_test_media_when_only_a_sibling_or_child_lives', async () => {
    const now = new Date();
    const deletedRoot = await createTest(new Date(now.getTime() - 31 * 24 * 60 * 60 * 1_000));
    const deleted = await createDeletedDescendant({
      parentLineageId: deletedRoot.lineageId,
      rootLineageId: deletedRoot.lineageId,
      now,
    });
    for (const parentLineageId of [deletedRoot.lineageId, deleted.lineageId]) {
      const liveLineageId = randomUUID();
      const liveTestId = randomUUID();
      lineageIds.push(liveLineageId);
      testIds.push(liveTestId);
      await prisma.learningLineage.create({
        data: { id: liveLineageId, rootId: deletedRoot.lineageId, parentId: parentLineageId },
      });
      await prisma.learningTest.create({
        data: {
          id: liveTestId,
          ownerUserId: await createOwner(),
          lineageId: liveLineageId,
          visibility: 'PUBLIC',
          publishedAt: now,
        },
      });
    }

    await expect(mediaUseCleanup.run(now)).resolves.toBe(1);
    await expectMediaUses(deleted.assetId, 0);
  });

  it('should_keep_deleted_embedded_test_media_while_its_topic_lives', async () => {
    const now = new Date();
    const root = await createTest(new Date(now.getTime() - 31 * 24 * 60 * 60 * 1_000));
    const topicId = await createTopic();
    const embedded = await createDeletedDescendant({
      parentLineageId: root.lineageId,
      rootLineageId: root.lineageId,
      topicId,
      now,
    });

    await expect(mediaUseCleanup.run(now)).resolves.toBe(0);

    await prisma.learningTopic.update({ where: { id: topicId }, data: { deletedAt: now } });
    await expect(mediaUseCleanup.run(now)).resolves.toBe(1);
    await expectMediaUses(embedded.assetId, 0);
  });
});
