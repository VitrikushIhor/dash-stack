import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { LearningAttemptRetentionService } from '../../infrastructure/maintenance/learning-attempt-retention.service';
import {
  createLearningTestFixture,
  deleteLearningTestFixture,
  type LearningTestFixtureIds,
} from './learning-test-fixture';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('LEARNING_TEST_DATABASE_URL is required');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error('Learning retention tests require the dedicated loopback test database');
}

describe('Learning attempt retention PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let retention: LearningAttemptRetentionService;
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
    retention = new LearningAttemptRetentionService(prisma);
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

  async function createAttempt(erased: boolean): Promise<string> {
    const openingId = randomUUID();
    const principalKey = `user:${learnerId}`;
    const openedAt = new Date();
    const submittedAt = new Date();
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId,
        testVersionId: versionId,
        userId: erased ? null : learnerId,
        principalKind: 'USER',
        principalKey,
        presentationSeed: randomUUID(),
        createdAt: openedAt,
        expiresAt: new Date(openedAt.getTime() + 24 * 60 * 60 * 1000),
        revokedAt: erased ? new Date() : null,
      },
    });
    const attempt = await prisma.learningAttempt.create({
      data: {
        openingId,
        testId,
        testVersionId: versionId,
        userId: erased ? null : learnerId,
        principalKind: 'USER',
        principalKey,
        answers: [{ questionId: 'question-1', text: 'private answer' }],
        presentation: { private: 'presentation' },
        result: { score: 1, private: 'feedback' },
        submittedAt,
        expiresAt: new Date(submittedAt.getTime() + 3 * 24 * 60 * 60 * 1000),
        erasedAt: erased ? new Date() : null,
      },
    });
    return attempt.id;
  }

  it('should_erase_only_marked_attempt_payloads_in_bounded_batches', async () => {
    const erasedAttemptIds = [await createAttempt(true), await createAttempt(true)];
    const retainedAttemptId = await createAttempt(false);

    await expect(retention.hasErasedPayloadBacklog()).resolves.toBe(true);
    await expect(retention.run(1)).resolves.toBe(1);

    const [partiallyCleanedAttempts, retainedAttempt] = await Promise.all([
      prisma.learningAttempt.findMany({ where: { id: { in: erasedAttemptIds } } }),
      prisma.learningAttempt.findUniqueOrThrow({ where: { id: retainedAttemptId } }),
    ]);
    expect(
      partiallyCleanedAttempts.filter((attempt) => Array.isArray(attempt.answers)),
    ).toHaveLength(1);
    await expect(retention.hasErasedPayloadBacklog()).resolves.toBe(true);

    await expect(retention.run(1)).resolves.toBe(1);
    const erasedAttempts = await prisma.learningAttempt.findMany({
      where: { id: { in: erasedAttemptIds } },
    });
    expect(erasedAttempts).toHaveLength(2);
    for (const attempt of erasedAttempts) {
      expect(attempt).toMatchObject({ answers: {}, presentation: {}, result: {} });
      expect(attempt.erasedAt).not.toBeNull();
    }
    expect(retainedAttempt.answers).toEqual([{ questionId: 'question-1', text: 'private answer' }]);
    expect(retainedAttempt.result).toEqual({ score: 1, private: 'feedback' });
    await expect(retention.hasErasedPayloadBacklog()).resolves.toBe(false);
  });

  it('should_reject_invalid_retention_batch_sizes', async () => {
    await expect(retention.run(0)).rejects.toThrow();
    await expect(retention.run(101)).rejects.toThrow();
  });
});
