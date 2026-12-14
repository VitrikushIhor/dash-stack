import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { LEARNING_OPENING_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { AUTHENTICATED_RESULT_LIFETIME_MS } from '../../infrastructure/persistence/player/prisma-learning-test-submission.repository';
import { LearningExpiredOpeningCleanupService } from '../../infrastructure/maintenance/learning-expired-opening-cleanup.service';
import {
  createLearningTestFixture,
  deleteLearningTestFixture,
  type LearningTestFixtureIds,
} from './learning-test-fixture';

const databaseUrl = requireLearningTestDatabaseUrl('Expired opening cleanup');

describe('Learning expired opening cleanup PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let cleanup: LearningExpiredOpeningCleanupService;
  let ownerId: string;
  let learnerId: string;
  let testId: string;
  let versionId: string;

  function fixtureIds(): LearningTestFixtureIds {
    return { ownerId, learnerId, testId, versionId };
  }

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
    await createLearningTestFixture(prisma, fixtureIds());
  });

  afterEach(async () => {
    await deleteLearningTestFixture(prisma, fixtureIds());
  });

  async function createOpening(
    expiresAt: Date,
    withAttempt: boolean,
  ): Promise<{ openingId: string; attemptId: string | null }> {
    const openingId = randomUUID();
    const principalKey = `user:${learnerId}:${openingId}`;
    const createdAt = new Date(expiresAt.getTime() - LEARNING_OPENING_LIFETIME_MS);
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
        expiresAt: new Date(submittedAt.getTime() + AUTHENTICATED_RESULT_LIFETIME_MS),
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

    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(true);
    await expect(cleanup.deleteExpiredBatch(now, 1)).resolves.toBe(1);
    expect(
      await prisma.learningOpening.count({
        where: { id: { in: expiredOpenings.map(({ openingId }) => openingId) } },
      }),
    ).toBe(1);
    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(true);

    await expect(cleanup.run(now)).resolves.toBe(1);
    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(false);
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
    const opening = await createOpening(new Date(Date.now() + LEARNING_OPENING_LIFETIME_MS), false);
    const openingExpiresAt = new Date(Date.now() + 8_000);
    await prisma.learningOpening.update({
      where: { id: opening.openingId },
      data: {
        createdAt: new Date(openingExpiresAt.getTime() - LEARNING_OPENING_LIFETIME_MS),
        expiresAt: openingExpiresAt,
      },
    });
    const submissionStartedAt = new Date();
    const attemptId = randomUUID();
    const attemptExpiresAt = new Date(
      submissionStartedAt.getTime() + AUTHENTICATED_RESULT_LIFETIME_MS,
    );

    await prisma.$transaction(
      async (tx) => {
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
        await expect(cleanup.deleteExpiredBatch(cutoff, 1)).resolves.toBe(0);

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
      },
      { maxWait: 5_000, timeout: 20_000 },
    );

    expect(
      await prisma.learningOpening.findUnique({ where: { id: opening.openingId } }),
    ).not.toBeNull();
    expect(await prisma.learningAttempt.findUnique({ where: { id: attemptId } })).not.toBeNull();
    await expect(cleanup.hasExpiredBacklog(new Date())).resolves.toBe(false);
  }, 25_000);
});
