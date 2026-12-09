import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { LearningExpiredOpeningCleanupService } from '../../infrastructure/maintenance/learning-expired-opening-cleanup.service';

const databaseUrl = requireLearningTestDatabaseUrl('Expired opening cleanup');

describe('Learning expired opening cleanup PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let cleanup: LearningExpiredOpeningCleanupService;
  let ownerId: string;
  let learnerId: string;
  let testId: string;
  let versionId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    cleanup = new LearningExpiredOpeningCleanupService(prisma);
  }, 60_000);

  afterAll(async () => database?.close());

  beforeEach(async () => {
    ownerId = randomUUID();
    learnerId = randomUUID();
    testId = randomUUID();
    versionId = randomUUID();

    await prisma.user.createMany({
      data: [
        { id: ownerId, email: `${ownerId}@example.test` },
        { id: learnerId, email: `${learnerId}@example.test` },
      ],
    });
    await prisma.learningLineage.create({ data: { id: testId, rootId: testId } });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId: ownerId, lineageId: testId, visibility: 'PUBLIC' },
    });
    await prisma.learningTestVersion.create({
      data: {
        id: versionId,
        testId,
        versionNumber: 1,
        scoringVersion: 1,
        maxPoints: 1,
      },
    });
  });

  afterEach(async () => {
    await prisma.learningAttempt.deleteMany({ where: { testId } });
    await prisma.learningOpening.deleteMany({ where: { testId } });
    await prisma.learningTestVersion.deleteMany({ where: { testId } });
    await prisma.learningTest.deleteMany({ where: { id: testId } });
    await prisma.learningLineage.deleteMany({ where: { id: testId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, learnerId] } } });
  });

  async function createOpening(
    expiresAt: Date,
    withAttempt: boolean,
  ): Promise<{ openingId: string; attemptId: string | null }> {
    const openingId = randomUUID();
    const principalKey = `user:${learnerId}:${openingId}`;
    const createdAt = new Date(expiresAt.getTime() - 24 * 60 * 60 * 1_000);
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId,
        testVersionId: versionId,
        userId: learnerId,
        principalKind: 'USER',
        principalKey,
        presentationSeed: randomUUID(),
        createdAt,
        expiresAt,
      },
    });

    if (!withAttempt) return { openingId, attemptId: null };

    const attemptId = randomUUID();
    const submittedAt = new Date(expiresAt.getTime() - 1_000);
    await prisma.learningAttempt.create({
      data: {
        id: attemptId,
        openingId,
        testId,
        testVersionId: versionId,
        userId: learnerId,
        principalKind: 'USER',
        principalKey,
        answers: [{ questionId: 'question-1', text: 'answer' }],
        presentation: { order: ['question-1'] },
        result: { score: 1 },
        submittedAt,
        expiresAt: new Date(submittedAt.getTime() + 3 * 24 * 60 * 60 * 1_000),
      },
    });
    return { openingId, attemptId };
  }

  it('should_delete_expired_openings_only_without_attempts', async () => {
    const now = new Date(Date.now() - 1_000);
    const expiredOpenings = [await createOpening(now, false), await createOpening(now, false)];
    const activeOpening = await createOpening(new Date(now.getTime() + 1), false);
    const openingWithRetainedAttempt = await createOpening(now, true);
    const retainedAttemptId = openingWithRetainedAttempt.attemptId;
    if (!retainedAttemptId) throw new Error('Expected retained attempt fixture');

    await expect(cleanup.hasExpiredOpeningBacklog(now)).resolves.toBe(true);
    await expect(cleanup.runExpiredOpeningsBatch(now, 1)).resolves.toBe(1);
    expect(
      await prisma.learningOpening.count({
        where: { id: { in: expiredOpenings.map(({ openingId }) => openingId) } },
      }),
    ).toBe(1);
    await expect(cleanup.hasExpiredOpeningBacklog(now)).resolves.toBe(true);

    await expect(cleanup.run(now)).resolves.toBe(1);
    await expect(cleanup.hasExpiredOpeningBacklog(now)).resolves.toBe(false);
    await expect(cleanup.run(now)).resolves.toBe(0);
    expect(
      await prisma.learningOpening.count({
        where: { id: { in: [activeOpening.openingId, openingWithRetainedAttempt.openingId] } },
      }),
    ).toBe(2);
    expect(
      await prisma.learningAttempt.count({
        where: { id: retainedAttemptId },
      }),
    ).toBe(1);
  });

  it('should_preserve_an_attempt_when_submission_holds_the_opening_lock', async () => {
    const submissionStartedAt = new Date();
    const openingExpiresAt = new Date(submissionStartedAt.getTime() + 2_000);
    const opening = await createOpening(openingExpiresAt, false);
    const attemptId = randomUUID();
    const attemptExpiresAt = new Date(submissionStartedAt.getTime() + 3 * 24 * 60 * 60 * 1_000);

    await prisma.$transaction(async (tx) => {
      const lockedOpenings = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "learning_test_openings"
        WHERE "id" = ${opening.openingId}
        FOR UPDATE
      `;
      expect(lockedOpenings).toHaveLength(1);
      expect(Date.now()).toBeLessThan(openingExpiresAt.getTime());

      const waitForExpiryMs = openingExpiresAt.getTime() - Date.now() + 25;
      await new Promise<void>((resolve) => setTimeout(resolve, waitForExpiryMs));
      const cutoff = new Date();
      await expect(cleanup.runExpiredOpeningsBatch(cutoff, 1)).resolves.toBe(0);

      await tx.learningAttempt.create({
        data: {
          id: attemptId,
          openingId: opening.openingId,
          testId,
          testVersionId: versionId,
          userId: learnerId,
          principalKind: 'USER',
          principalKey: `user:${learnerId}:${opening.openingId}`,
          answers: [{ questionId: 'question-1', text: 'answer' }],
          presentation: { order: ['question-1'] },
          result: { score: 1 },
          submittedAt: submissionStartedAt,
          expiresAt: attemptExpiresAt,
        },
      });
    });

    expect(await prisma.learningOpening.findUnique({ where: { id: opening.openingId } })).not.toBe(
      null,
    );
    expect(await prisma.learningAttempt.findUnique({ where: { id: attemptId } })).not.toBe(null);
    await expect(cleanup.hasExpiredOpeningBacklog(new Date())).resolves.toBe(false);
  }, 10_000);
});
