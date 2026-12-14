import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { NotFoundException } from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';

const databaseUrl = requireLearningTestDatabaseUrl('Creation');

const emptyDocument = { schemaVersion: 1, type: 'doc', content: [] } as const;

describe('Learning test creation PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningTestCreationRepository;
  let actorUserId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningTestCreationRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    actorUserId = randomUUID();
    await prisma.user.create({ data: { id: actorUserId, email: `${actorUserId}@example.test` } });
  });

  async function counts() {
    return {
      lineages: await prisma.learningLineage.count(),
      tests: await prisma.learningTest.count(),
      drafts: await prisma.learningTestDraft.count(),
      groups: await prisma.learningTestDraftGroup.count(),
    };
  }

  it('should_create_a_private_unpublished_test_with_a_self_rooted_lineage_and_empty_draft', async () => {
    const created = await repository.createOwnedTest({ actorUserId });

    const stored = await prisma.learningTest.findUniqueOrThrow({
      where: { id: created.testId },
      include: {
        lineage: true,
        versions: true,
        draft: { include: { groups: { include: { questions: true } } } },
      },
    });
    expect(created).toEqual({ testId: stored.id, revision: 0 });
    expect(stored).toMatchObject({
      ownerUserId: actorUserId,
      visibility: 'PRIVATE',
      topicId: null,
      currentVersionId: null,
      publishedAt: null,
      versions: [],
    });
    expect(stored.lineage).toMatchObject({
      rootId: stored.lineageId,
      id: stored.lineageId,
      parentId: null,
    });
    expect(stored.draft).toMatchObject({
      revision: 0,
      title: '',
      description: '',
      schemaVersion: 1,
    });
    expect(stored.draft?.groups).toHaveLength(1);
    expect(stored.draft?.groups[0]).toMatchObject({
      position: 0,
      title: '',
      instruction: emptyDocument,
      material: emptyDocument,
      questions: [],
    });
    expect(stored.draft?.groups[0].groupKey).toEqual(expect.any(String));
  });

  it('should_leave_no_resource_records_when_the_author_is_missing', async () => {
    const before = await counts();

    await expect(repository.createOwnedTest({ actorUserId: randomUUID() })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await counts()).toEqual(before);
  });

  it('should_allow_saving_the_initial_draft_at_revision_zero', async () => {
    const created = await repository.createOwnedTest({ actorUserId });
    const saver = new PrismaLearningTestDraftRepository(prisma);

    const saved = await saver.saveOwnedDraft({
      testId: created.testId,
      actorUserId,
      expectedRevision: 0,
      content: { schemaVersion: 1, title: 'Edited', description: '', groups: [] },
    });

    expect(saved).toEqual({ testId: created.testId, revision: 1 });
    expect(
      await prisma.learningTestDraft.findUniqueOrThrow({ where: { testId: created.testId } }),
    ).toMatchObject({ title: 'Edited', revision: 1 });
  });

  it('should_roll_back_lineage_test_and_draft_when_initial_group_creation_fails', async () => {
    const before = await counts();
    await prisma.$executeRaw`CREATE FUNCTION reject_initial_group() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Forced group insertion failure'; END $$`;
    await prisma.$executeRaw`CREATE TRIGGER reject_initial_group BEFORE INSERT ON learning_test_draft_groups FOR EACH ROW EXECUTE FUNCTION reject_initial_group()`;
    try {
      await expect(repository.createOwnedTest({ actorUserId })).rejects.toThrow();
      expect(await counts()).toEqual(before);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER reject_initial_group ON learning_test_draft_groups`;
      await prisma.$executeRaw`DROP FUNCTION reject_initial_group()`;
    }
  });

  it('should_hold_the_author_lock_so_account_deletion_cannot_interleave_with_creation', async () => {
    const before = await counts();
    const control = new Client({
      connectionString: databaseUrl,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 5_000,
    });
    await control.connect();
    await prisma.$executeRaw`CREATE FUNCTION pause_lineage_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_advisory_xact_lock(418571); RETURN NEW; END $$`;
    await prisma.$executeRaw`CREATE TRIGGER pause_lineage_insert BEFORE INSERT ON learning_test_lineage FOR EACH ROW EXECUTE FUNCTION pause_lineage_insert()`;
    await control.query('SELECT pg_advisory_lock(418571)');
    const creating = repository.createOwnedTest({ actorUserId }).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    try {
      const deadline = Date.now() + 4_000;
      let waiting = false;
      while (Date.now() < deadline) {
        const locks = await control.query<{ waiting: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = 418571 AND NOT granted) AS waiting",
        );
        if (locks.rows[0].waiting) {
          waiting = true;
          break;
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 10));
      }
      expect(waiting).toBe(true);
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '200ms'`;
          await tx.user.update({ where: { id: actorUserId }, data: { deletedAt: new Date() } });
        }),
      ).rejects.toThrow();
      await control.query('SELECT pg_advisory_unlock(418571)');
      const outcome = await creating;
      expect(outcome.ok).toBe(true);
      const after = await counts();
      expect(after.lineages).toBe(before.lineages + 1);
      expect(after.tests).toBe(before.tests + 1);
    } finally {
      await control.query('SELECT pg_advisory_unlock_all()');
      await creating;
      await control.end();
      await prisma.$executeRaw`DROP TRIGGER pause_lineage_insert ON learning_test_lineage`;
      await prisma.$executeRaw`DROP FUNCTION pause_lineage_insert()`;
    }
  });

  it('should_reject_creation_for_a_deleted_author', async () => {
    const deletedAuthorId = randomUUID();
    await prisma.user.create({
      data: {
        id: deletedAuthorId,
        email: `${deletedAuthorId}@example.test`,
        deletedAt: new Date(),
      },
    });

    await expect(
      repository.createOwnedTest({ actorUserId: deletedAuthorId }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_support_all_agreed_visibility_values', () => {
    expect(Object.values(LEARNING_TEST_VISIBILITY)).toEqual(
      expect.arrayContaining(['PRIVATE', 'PUBLIC', 'UNLISTED']),
    );
  });
});
