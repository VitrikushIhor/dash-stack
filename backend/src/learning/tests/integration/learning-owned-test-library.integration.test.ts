import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import type { LearningOwnedTestLibrarySearch } from '../../application/ports/catalog/learning-owned-test-library.reader.port';
import { PrismaLearningOwnedTestLibraryReader } from '../../infrastructure/persistence/catalog/prisma-learning-owned-test-library.reader';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';

const databaseUrl = requireLearningTestDatabaseUrl('Owned test library');

describe('Learning owned test library PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let reader: PrismaLearningOwnedTestLibraryReader;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    reader = new PrismaLearningOwnedTestLibraryReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  async function createTest(input: {
    readonly title: string;
    readonly ownerUserId?: string;
    readonly published?: boolean;
    readonly deleted?: boolean;
    readonly embedded?: boolean;
    readonly restricted?: boolean;
  }): Promise<string> {
    const testId = randomUUID();
    const lineageId = randomUUID();
    const ownerUserId = input.ownerUserId ?? ownerId;
    const updatedAt = new Date('2026-12-03T12:00:00.000Z');
    if (ownerUserId !== ownerId) {
      await prisma.user.create({
        data: { id: ownerUserId, email: `${ownerUserId}@example.test` },
      });
    }
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    const test = await prisma.learningTest.create({
      data: {
        id: testId,
        lineageId,
        ownerUserId,
        visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        updatedAt,
        publishedAt: input.published ? new Date('2026-12-01T00:00:00.000Z') : null,
        deletedAt: input.deleted ? new Date('2026-12-02T00:00:00.000Z') : null,
      },
      select: { id: true },
    });

    if (input.published) {
      const version = await prisma.learningTestVersion.create({
        data: {
          testId: test.id,
          versionNumber: 1,
          title: `${input.title} published`,
          description: 'Published metadata',
          scoringVersion: 1,
          maxPoints: 1,
        },
      });
      await prisma.learningTest.update({
        where: { id: test.id },
        data: { currentVersionId: version.id },
      });
    }

    await prisma.learningTestDraft.create({
      data: {
        testId: test.id,
        title: `${input.title} draft`,
        description: 'Draft metadata',
        updatedAt,
      },
    });

    if (input.embedded) {
      const topic = await prisma.learningTopic.create({
        data: { ownerUserId, visibility: LEARNING_TEST_VISIBILITY.PRIVATE },
        select: { id: true },
      });
      await prisma.learningTest.update({
        where: { id: test.id },
        data: { topicId: topic.id, visibility: null },
      });
    }

    if (input.restricted) {
      const moderationCase = await prisma.learningModerationCase.create({
        data: {
          scope: 'TEST',
          rootLineageId: lineageId,
          reason: 'Owned test library integration fixture',
        },
      });
      await prisma.learningTestRestriction.create({
        data: { caseId: moderationCase.id, lineageId },
      });
    }

    return test.id;
  }

  function query(
    overrides: Partial<LearningOwnedTestLibrarySearch> = {},
  ): LearningOwnedTestLibrarySearch {
    return { actorUserId: ownerId, page: 1, pageSize: 20, ...overrides };
  }

  it('should_return_only_active_unembedded_tests_owned_by_the_actor', async () => {
    const draftId = await createTest({ title: 'owner draft' });
    const publishedId = await createTest({ title: 'owner published', published: true });
    const otherOwnerId = await createTest({ title: 'other owner', ownerUserId: randomUUID() });
    const deletedId = await createTest({ title: 'deleted owner', deleted: true });
    const embeddedId = await createTest({ title: 'embedded owner', embedded: true });
    const restrictedId = await createTest({ title: 'restricted owner', restricted: true });

    const result = await reader.searchOwnedTests(query());

    expect(result.totalCount).toBe(2);
    expect(result.items.map((item) => item.testId)).toContain(draftId);
    expect(result.items.find((item) => item.testId === draftId)).toMatchObject({
      title: 'owner draft draft',
      description: 'Draft metadata',
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      publishedAt: null,
    });
    expect(result.items.find((item) => item.testId === publishedId)).toMatchObject({
      title: 'owner published draft',
      description: 'Draft metadata',
      publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    });
    const resultIds = result.items.map((item) => item.testId);
    expect(resultIds).not.toContain(otherOwnerId);
    expect(resultIds).not.toContain(deletedId);
    expect(resultIds).not.toContain(embeddedId);
    expect(resultIds).not.toContain(restrictedId);
  });

  it('should_apply_stable_bounded_pagination_and_keep_the_full_count', async () => {
    const firstId = await createTest({ title: 'first' });
    const secondId = await createTest({ title: 'second' });
    const thirdId = await createTest({ title: 'third' });

    const expectedIds = [firstId, secondId, thirdId].sort();
    const result = await reader.searchOwnedTests(query({ page: 2, pageSize: 2 }));

    expect(result).toMatchObject({ totalCount: 3, page: 2, pageSize: 2 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.testId).toBe(expectedIds[2]);
  });
});
