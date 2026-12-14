import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { ForbiddenException } from '../../../common/exceptions/domain.exception';
import { PrismaLearningModerationCaseResolverRepository } from '../../infrastructure/persistence/content-moderation/prisma-learning-moderation-case-resolver.repository';

const databaseUrl = requireLearningTestDatabaseUrl('Moderation case resolution');

describe('Learning moderation case resolution PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let resolver: PrismaLearningModerationCaseResolverRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    resolver = new PrismaLearningModerationCaseResolverRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  async function createFixture() {
    const actorUserId = randomUUID();
    const openerUserId = randomUUID();
    const ownerUserId = randomUUID();
    const lineageId = randomUUID();
    const testId = randomUUID();
    const firstCaseId = `case-${randomUUID()}`;
    const secondCaseId = `case-${randomUUID()}`;
    for (const userId of [actorUserId, openerUserId, ownerUserId]) {
      await prisma.user.create({ data: { id: userId, email: `${userId}@example.test` } });
    }
    await prisma.platformRoleAssignment.create({
      data: { userId: actorUserId, role: 'SENIOR_MODERATOR' },
    });
    await prisma.learningLineage.create({
      data: { id: lineageId, rootId: lineageId },
    });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId, lineageId, visibility: 'PRIVATE' },
    });
    await prisma.learningModerationCase.createMany({
      data: [firstCaseId, secondCaseId].map((id) => ({
        id,
        scope: 'TEST_LINEAGE',
        rootLineageId: lineageId,
        reason: 'Policy violation confirmed',
        openedByUserId: openerUserId,
      })),
    });
    await prisma.learningTestRestriction.createMany({
      data: [firstCaseId, secondCaseId].map((caseId) => ({ caseId, lineageId })),
    });
    return { actorUserId, lineageId, firstCaseId, secondCaseId };
  }

  it('should_lift_only_the_resolved_case_and_keep_evidence_for_thirty_days', async () => {
    const fixture = await createFixture();
    const result = await resolver.resolveCase({
      actorUserId: fixture.actorUserId,
      caseId: fixture.firstCaseId,
      reason: 'Evidence reviewed and restriction no longer applies',
      idempotencyKey: randomUUID(),
      requestId: randomUUID(),
    });

    expect(result.state).toBe('CLOSED');
    expect(result.evidenceExpiresAt.getTime() - result.closedAt.getTime()).toBe(
      30 * 24 * 60 * 60 * 1000,
    );
    const restrictions = await prisma.learningTestRestriction.findMany({
      where: { lineageId: fixture.lineageId },
      orderBy: { caseId: 'asc' },
      select: { caseId: true, liftedAt: true },
    });
    expect(restrictions).toEqual(
      [
        { caseId: fixture.firstCaseId, liftedAt: result.closedAt },
        { caseId: fixture.secondCaseId, liftedAt: null },
      ].sort((left, right) => left.caseId.localeCompare(right.caseId)),
    );
    await expect(
      prisma.learningTestRestriction.findFirst({
        where: { lineageId: fixture.lineageId, liftedAt: null },
        select: { caseId: true },
      }),
    ).resolves.toEqual({ caseId: fixture.secondCaseId });
    await expect(
      prisma.learningModerationCase.findUniqueOrThrow({ where: { id: fixture.firstCaseId } }),
    ).resolves.toMatchObject({ state: 'CLOSED', evidenceExpiresAt: result.evidenceExpiresAt });
    await expect(
      prisma.platformAuditEvent.count({ where: { action: 'MODERATION_CASE_RESOLVED' } }),
    ).resolves.toBe(1);
  });

  it('should_reject_self_resolution_without_lifting_any_restriction', async () => {
    const fixture = await createFixture();
    await prisma.learningModerationCase.update({
      where: { id: fixture.firstCaseId },
      data: { openedByUserId: fixture.actorUserId },
    });

    await expect(
      resolver.resolveCase({
        actorUserId: fixture.actorUserId,
        caseId: fixture.firstCaseId,
        reason: 'Evidence reviewed and restriction no longer applies',
        idempotencyKey: randomUUID(),
        requestId: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      prisma.learningTestRestriction.count({
        where: { caseId: fixture.firstCaseId, liftedAt: null },
      }),
    ).resolves.toBe(1);
    await expect(
      prisma.learningModerationCase.findUniqueOrThrow({ where: { id: fixture.firstCaseId } }),
    ).resolves.toMatchObject({ state: 'OPEN' });
  });
});
