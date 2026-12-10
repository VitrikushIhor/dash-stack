import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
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
    await prisma.learningTopic.create({ data: { id: topicId } });
    caseIds.length = 0;
  });

  afterEach(async () => {
    await prisma.learningEvidence.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningTestRestriction.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningTopicRestriction.deleteMany({ where: { caseId: { in: caseIds } } });
    await prisma.learningModerationCase.deleteMany({ where: { id: { in: caseIds } } });
    await prisma.learningTopic.delete({ where: { id: topicId } });
    await prisma.learningLineage.delete({ where: { id: lineageId } });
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
        scope: restriction === 'topic' ? 'TOPIC' : 'TEST',
        rootLineageId: restriction === 'topic' ? null : lineageId,
        topicId: restriction === 'topic' ? topicId : null,
        reason: 'integration test',
        state,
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
    await prisma.learningEvidence.create({ data: { caseId } });
    return caseId;
  }

  it('should_delete_only_expired_closed_evidence_without_active_restrictions', async () => {
    const cutoff = new Date(Date.now() - 1_000);
    const deletableId = await createEvidenceCase('CLOSED', cutoff);
    const openId = await createEvidenceCase('OPEN', cutoff);
    const futureId = await createEvidenceCase('CLOSED', new Date(Date.now() + 60_000));
    const testRestrictedId = await createEvidenceCase('CLOSED', cutoff, 'test');
    const topicRestrictedId = await createEvidenceCase('CLOSED', cutoff, 'topic');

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
