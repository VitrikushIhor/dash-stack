import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { ConflictException, ForbiddenException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { PrismaLearningTestLineageBlocker } from '../../infrastructure/persistence/content-moderation/prisma-learning-test-lineage-blocker.repository';
import { PrismaLearningPlatformRoleManagementRepository } from '../../infrastructure/persistence/platform-administration/prisma-learning-platform-role-management.repository';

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

  function byLineage(lineageIds: string[]): Array<{ lineageId: string }> {
    return [...lineageIds]
      .sort((left, right) => left.localeCompare(right))
      .map((lineageId) => ({ lineageId }));
  }

  async function publishVersion(testId: string): Promise<string> {
    const version = await prisma.learningTestVersion.create({
      data: {
        testId,
        versionNumber: 1,
        title: 'Published test',
        description: '',
        scoringVersion: 1,
        maxPoints: 10,
      },
    });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { currentVersionId: version.id },
    });
    return version.id;
  }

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
    const childTestId = randomUUID();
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
        ...(options.deletedDescendant ? { deletedAt: now } : {}),
      },
    });
    const testVersionId = await publishVersion(testId);
    const childTestVersionId = await publishVersion(childTestId);
    await prisma.learningTest.create({
      data: {
        id: grandchildTestId,
        ownerUserId: grandchildOwnerUserId,
        lineageId: grandchildLineageId,
        visibility: 'PRIVATE',
      },
    });
    await prisma.learningTest.create({
      data: {
        id: siblingTestId,
        ownerUserId: siblingOwnerUserId,
        lineageId: siblingLineageId,
        visibility: 'PRIVATE',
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
    ).resolves.toEqual(
      byLineage([
        fixture.childLineageId,
        fixture.grandchildLineageId,
        fixture.rootLineageId,
        fixture.siblingLineageId,
      ]),
    );
    await expect(
      prisma.learningEvidence.findMany({
        where: { caseId: result.caseId },
        orderBy: { testVersionId: 'asc' },
        select: { testVersionId: true },
      }),
    ).resolves.toEqual(
      [fixture.testVersionId, fixture.childTestVersionId]
        .sort((left, right) => left.localeCompare(right))
        .map((testVersionId) => ({ testVersionId })),
    );
    await expect(
      prisma.platformAuditEvent.count({
        where: { action: 'MODERATION_LINEAGE_BLOCKED', targetId: fixture.rootLineageId },
      }),
    ).resolves.toBe(1);
  });

  it('should_list_the_lineage_block_audit_event_with_the_case_it_opened', async () => {
    const fixture = await createFixture();
    const adminUserId = randomUUID();
    await prisma.user.create({ data: { id: adminUserId, email: `${adminUserId}@example.test` } });
    await prisma.platformRoleAssignment.create({
      data: { userId: adminUserId, role: 'PLATFORM_ADMIN' },
    });

    const result = await blocker.blockTestLineage(fixture.command);
    const page = await new PrismaLearningPlatformRoleManagementRepository(prisma).listAuditEvents({
      actorUserId: adminUserId,
      first: 100,
      afterCursor: null,
    });

    expect(
      page.events.filter(
        ({ action, targetId }) =>
          action === 'MODERATION_LINEAGE_BLOCKED' && targetId === fixture.rootLineageId,
      ),
    ).toEqual([expect.objectContaining({ targetKind: 'TEST_LINEAGE', caseId: result.caseId })]);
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
    ).resolves.toEqual(byLineage([fixture.childLineageId, fixture.grandchildLineageId]));
  });

  it('should_reject_a_second_block_while_part_of_the_lineage_is_already_blocked', async () => {
    const fixture = await createFixture();
    const childBlock = await blocker.blockTestLineage({
      ...fixture.command,
      testId: fixture.childTestId,
    });
    const rootBlock = { ...fixture.command, idempotencyKey: randomUUID() };

    await expect(blocker.blockTestLineage(rootBlock)).rejects.toThrow(
      new ConflictException(LEARNING_ERRORS.LINEAGE_ALREADY_BLOCKED),
    );
    await expect(
      prisma.learningModerationCase.count({ where: { rootLineageId: fixture.rootLineageId } }),
    ).resolves.toBe(1);

    await expect(
      prisma.learningTestRestriction.count({
        where: { caseId: childBlock.caseId, liftedAt: null },
      }),
    ).resolves.toBe(2);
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
      prisma.platformAuditEvent.count({
        where: { action: 'MODERATION_LINEAGE_BLOCKED', targetId: fixture.rootLineageId },
      }),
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
