import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import {
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
} from '../../domain/moderation/learning-moderation';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LearningExpiredModerationEvidenceCleanupService } from '../../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('LEARNING_TEST_DATABASE_URL is required');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error(
    'Learning moderation evidence tests require the dedicated loopback test database',
  );
}

describe('Learning expired moderation evidence cleanup PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let cleanup: LearningExpiredModerationEvidenceCleanupService;
  let lineageId: string;
  let topicId: string;
  let ownerId: string;
  let testVersionId: string;
  const caseIds: string[] = [];

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    cleanup = new LearningExpiredModerationEvidenceCleanupService(prisma);
  }, 60_000);

  afterAll(async () => database?.close());

  beforeEach(async () => {
    lineageId = randomUUID();
    topicId = randomUUID();
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId: ownerId } });
    testVersionId = randomUUID();
    await prisma.learningTest.create({
      data: {
        id: lineageId,
        ownerUserId: ownerId,
        lineageId,
        visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      },
    });
    await prisma.learningTestVersion.create({
      data: {
        id: testVersionId,
        testId: lineageId,
        versionNumber: 1,
        scoringVersion: 1,
        maxPoints: 1,
      },
    });
    caseIds.length = 0;
  });

  afterEach(async () => {
    await prisma.learningEvidence.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningTestRestriction.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningTopicRestriction.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningModerationCase.deleteMany({ where: { id: { in: caseIds } } });
    await prisma.learningTopic.delete({ where: { id: topicId } });
    await prisma.learningTestVersion.delete({ where: { id: testVersionId } });
    await prisma.learningTest.delete({ where: { id: lineageId } });
    await prisma.learningLineage.delete({ where: { id: lineageId } });
    await prisma.user.delete({ where: { id: ownerId } });
  });

  async function createEvidenceCase(
    state: string,
    evidenceExpiresAt: Date,
    restriction?: 'test' | 'topic',
  ): Promise<string> {
    const caseId = randomUUID();
    caseIds.push(caseId);
    await prisma.learningModerationCase.create({
      data: {
        id: caseId,
        scope:
          restriction === 'topic'
            ? LEARNING_MODERATION_CASE_SCOPE.TOPIC
            : LEARNING_MODERATION_CASE_SCOPE.TEST,
        rootLineageId: restriction === 'topic' ? null : lineageId,
        topicId: restriction === 'topic' ? topicId : null,
        reason: 'integration test',
        state,
        closedAt: state === LEARNING_MODERATION_CASE_STATE.CLOSED ? new Date() : null,
        evidenceExpiresAt,
      },
    });
    if (restriction === 'test') {
      await prisma.learningTestRestriction.create({
        data: { caseId, lineageId },
      });
    }
    if (restriction === 'topic') {
      await prisma.learningTopicRestriction.create({
        data: { caseId, topicId },
      });
    }
    await prisma.learningEvidence.create({ data: { caseId, testVersionId } });
    return caseId;
  }

  it('should_delete_only_expired_closed_evidence_without_active_restrictions', async () => {
    const cutoff = new Date(Date.now() - 1_000);
    const deletableId = await createEvidenceCase(LEARNING_MODERATION_CASE_STATE.CLOSED, cutoff);
    const openId = await createEvidenceCase(LEARNING_MODERATION_CASE_STATE.OPEN, cutoff);
    const futureId = await createEvidenceCase(
      LEARNING_MODERATION_CASE_STATE.CLOSED,
      new Date(Date.now() + 60_000),
    );
    const testRestrictedId = await createEvidenceCase(
      LEARNING_MODERATION_CASE_STATE.CLOSED,
      cutoff,
      'test',
    );
    const topicRestrictedId = await createEvidenceCase(
      LEARNING_MODERATION_CASE_STATE.CLOSED,
      cutoff,
      'topic',
    );

    await expect(cleanup.run(cutoff)).resolves.toBe(1);

    const remaining = await prisma.learningEvidence.findMany({
      where: {
        caseId: { in: [deletableId, openId, futureId, testRestrictedId, topicRestrictedId] },
      },
      select: { caseId: true },
    });
    expect(remaining.map(({ caseId }) => caseId).sort()).toEqual(
      [openId, futureId, testRestrictedId, topicRestrictedId].sort(),
    );
  });
});
