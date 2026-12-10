import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { ConflictException, ForbiddenException } from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestLineageBlocker } from '../../infrastructure/persistence/prisma-learning-test-lineage-blocker.repository';

const databaseUrl = requireLearningTestDatabaseUrl('Lineage block');

describe('Learning test lineage blocking PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let blocker: PrismaLearningTestLineageBlocker;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    blocker = new PrismaLearningTestLineageBlocker(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  async function createFixture(
    options: { readonly actorOwnsDescendant?: boolean; readonly deletedDescendant?: boolean } = {},
  ) {
    const actorUserId = randomUUID();
    const ownerUserId = randomUUID();
    const childOwnerUserId = options.actorOwnsDescendant ? actorUserId : randomUUID();
    const grandchildOwnerUserId = randomUUID();
    const siblingOwnerUserId = randomUUID();
    const rootLineageId = randomUUID();
    const childLineageId = randomUUID();
    const grandchildLineageId = randomUUID();
    const siblingLineageId = randomUUID();
    const testId = randomUUID();
    const testVersionId = randomUUID();
    const childTestId = randomUUID();
    const childTestVersionId = randomUUID();
    const grandchildTestId = randomUUID();
    const siblingTestId = randomUUID();
    const now = new Date();

    for (const userId of new Set([
      actorUserId,
      ownerUserId,
      childOwnerUserId,
      grandchildOwnerUserId,
      siblingOwnerUserId,
    ])) {
      await prisma.user.create({ data: { id: userId, email: `${userId}@example.test` } });
    }
    await prisma.platformRoleAssignment.create({
      data: { userId: actorUserId, role: 'SENIOR_MODERATOR' },
    });
    await prisma.learningLineage.create({
      data: { id: rootLineageId, rootId: rootLineageId, treeRevision: 4 },
    });
    await prisma.learningLineage.create({
      data: { id: childLineageId, rootId: rootLineageId, parentId: rootLineageId },
    });
    await prisma.learningLineage.create({
      data: { id: grandchildLineageId, rootId: rootLineageId, parentId: childLineageId },
    });
    await prisma.learningLineage.create({
      data: { id: siblingLineageId, rootId: rootLineageId, parentId: rootLineageId },
    });
    await prisma.learningTest.create({
      data: {
        id: testId,
        ownerUserId,
        lineageId: rootLineageId,
        visibility: 'PUBLIC',
        publishedAt: now,
      },
    });
    await prisma.learningTest.create({
      data: {
        id: childTestId,
        ownerUserId: childOwnerUserId,
        lineageId: childLineageId,
        visibility: 'PUBLIC',
        publishedAt: new Date(now.getTime() + 1),
        ...(options.deletedDescendant
          ? { deletedAt: new Date(now.getTime() - 31 * 24 * 60 * 60 * 1_000) }
          : {}),
      },
    });
    await prisma.learningTest.create({
      data: {
        id: grandchildTestId,
        ownerUserId: grandchildOwnerUserId,
        lineageId: grandchildLineageId,
      },
    });
    await prisma.learningTestVersion.createMany({
      data: [
        { id: testVersionId, testId, versionNumber: 1, scoringVersion: 1, maxPoints: 1 },
        {
          id: childTestVersionId,
          testId: childTestId,
          versionNumber: 1,
          scoringVersion: 1,
          maxPoints: 1,
        },
      ],
    });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { currentVersionId: testVersionId },
    });
    await prisma.learningTest.update({
      where: { id: childTestId },
      data: { currentVersionId: childTestVersionId },
    });
    await prisma.learningTest.create({
      data: {
        id: siblingTestId,
        ownerUserId: siblingOwnerUserId,
        lineageId: siblingLineageId,
      },
    });

    return {
      actorUserId,
      rootLineageId,
      testId,
      testVersionId,
      childLineageId,
      grandchildLineageId,
      siblingLineageId,
      childTestId,
      childTestVersionId,
      command: {
        actorUserId,
        testId,
        expectedScopeRevision: 4,
        reason: 'Policy violation confirmed',
        idempotencyKey: randomUUID(),
        requestId: randomUUID(),
      },
    };
  }

  it('should_block_published_and_unpublished_descendants_with_one_audited_case', async () => {
    const fixture = await createFixture({ deletedDescendant: true });

    const result = await blocker.blockTestLineage(fixture.command);
    await expect(
      blocker.blockTestLineage({ ...fixture.command, requestId: randomUUID() }),
    ).resolves.toEqual(result);

    await expect(
      prisma.learningModerationCase.findUniqueOrThrow({ where: { id: result.caseId } }),
    ).resolves.toMatchObject({
      scope: 'TEST_LINEAGE',
      rootLineageId: fixture.rootLineageId,
      openedByUserId: fixture.actorUserId,
      scopeRevision: 4,
      state: 'OPEN',
    });
    await expect(
      prisma.learningTestRestriction.findMany({
        where: { caseId: result.caseId },
        orderBy: { lineageId: 'asc' },
        select: { lineageId: true },
      }),
    ).resolves.toEqual([
      { lineageId: fixture.childLineageId },
      { lineageId: fixture.grandchildLineageId },
      { lineageId: fixture.rootLineageId },
      { lineageId: fixture.siblingLineageId },
    ]);
    await expect(
      prisma.learningEvidence.findMany({
        where: { caseId: result.caseId },
        orderBy: { testVersionId: 'asc' },
        select: { testVersionId: true },
      }),
    ).resolves.toEqual(
      [fixture.testVersionId, fixture.childTestVersionId]
        .sort()
        .map((testVersionId) => ({ testVersionId })),
    );
    await expect(
      prisma.platformAuditEvent.count({ where: { action: 'LEARNING_TEST_LINEAGE_BLOCKED' } }),
    ).resolves.toBe(1);
  });

  it('should_block_only_the_selected_descendant_and_its_own_copies', async () => {
    const fixture = await createFixture();

    const result = await blocker.blockTestLineage({
      ...fixture.command,
      testId: fixture.childTestId,
    });

    expect(result).toMatchObject({
      rootLineageId: fixture.rootLineageId,
      affectedTestCount: 2,
    });
    await expect(
      prisma.learningTestRestriction.findMany({
        where: { caseId: result.caseId },
        orderBy: { lineageId: 'asc' },
        select: { lineageId: true },
      }),
    ).resolves.toEqual([
      { lineageId: fixture.childLineageId },
      { lineageId: fixture.grandchildLineageId },
    ]);
  });

  it('should_reject_stale_scope_revisions_without_creating_a_case_or_restrictions', async () => {
    const fixture = await createFixture();
    await prisma.learningLineage.update({
      where: { id: fixture.rootLineageId },
      data: { treeRevision: { increment: 1 } },
    });

    await expect(blocker.blockTestLineage(fixture.command)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      prisma.learningModerationCase.count({ where: { rootLineageId: fixture.rootLineageId } }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningTestRestriction.count({
        where: { lineageId: { in: [fixture.rootLineageId, fixture.childLineageId] } },
      }),
    ).resolves.toBe(0);
    await expect(
      prisma.platformAuditEvent.count({ where: { action: 'LEARNING_TEST_LINEAGE_BLOCKED' } }),
    ).resolves.toBe(0);
  });

  it('should_reject_a_lineage_containing_the_moderators_own_test_atomically', async () => {
    const fixture = await createFixture({ actorOwnsDescendant: true });

    await expect(blocker.blockTestLineage(fixture.command)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      prisma.learningModerationCase.count({ where: { rootLineageId: fixture.rootLineageId } }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningTestRestriction.count({
        where: { lineageId: { in: [fixture.rootLineageId, fixture.childLineageId] } },
      }),
    ).resolves.toBe(0);
  });
});
