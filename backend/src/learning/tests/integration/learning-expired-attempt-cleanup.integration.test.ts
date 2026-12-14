import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { LEARNING_OPENING_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { AUTHENTICATED_RESULT_LIFETIME_MS } from '../../infrastructure/persistence/player/prisma-learning-test-submission.repository';
import { LearningExpiredAttemptCleanupService } from '../../infrastructure/maintenance/learning-expired-attempt-cleanup.service';
import {
  createLearningTestFixture,
  deleteLearningTestFixture,
  type LearningTestFixtureIds,
} from './learning-test-fixture';

const databaseUrl = requireLearningTestDatabaseUrl('Expired attempt cleanup');

describe('Learning expired attempt cleanup PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let cleanup: LearningExpiredAttemptCleanupService;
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
    cleanup = new LearningExpiredAttemptCleanupService(prisma);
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

  async function createAttempt(attemptExpiresAt: Date, openingExpiresAt: Date): Promise<string> {
    const openingId = randomUUID();
    const attemptId = randomUUID();
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId,
        testVersionId: versionId,
        userId: learnerId,
        principalKind: 'USER',
        principalKey: `user:${learnerId}:${openingId}`,
        presentationSeed: randomUUID(),
        createdAt: new Date(openingExpiresAt.getTime() - LEARNING_OPENING_LIFETIME_MS),
        expiresAt: openingExpiresAt,
      },
    });
    await prisma.learningAttempt.create({
      data: {
        id: attemptId,
        openingId,
        testId,
        testVersionId: versionId,
        userId: learnerId,
        principalKind: 'USER',
        principalKey: `user:${learnerId}:${openingId}`,
        answers: [{ questionId: 'question-1', text: 'answer' }],
        presentation: { order: ['question-1'] },
        result: { score: 1 },
        submittedAt: new Date(attemptExpiresAt.getTime() - AUTHENTICATED_RESULT_LIFETIME_MS),
        expiresAt: attemptExpiresAt,
      },
    });
    return attemptId;
  }

  it('should_delete_expired_results_only_after_both_attempt_and_opening_expiry', async () => {
    const now = new Date(Date.now() - 1_000);
    const expiredIds = [await createAttempt(now, now), await createAttempt(now, now)];
    const activeResultId = await createAttempt(
      new Date(now.getTime() + 1),
      new Date(now.getTime() + 1),
    );
    const activeOpeningId = await createAttempt(now, new Date(now.getTime() + 1));

    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(true);
    await expect(cleanup.deleteExpiredBatch(now, 1)).resolves.toBe(1);
    expect(await prisma.learningAttempt.count({ where: { id: { in: expiredIds } } })).toBe(1);
    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(true);

    await expect(cleanup.run(now)).resolves.toBe(1);
    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(false);
    await expect(cleanup.run(now)).resolves.toBe(0);
    const retained = await prisma.learningAttempt.findMany({
      where: { id: { in: [activeResultId, activeOpeningId] } },
    });
    expect(retained).toHaveLength(2);
  });
});
