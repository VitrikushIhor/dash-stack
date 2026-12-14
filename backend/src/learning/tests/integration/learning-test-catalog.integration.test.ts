import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import type { LearningTestCatalogSearch } from '../../application/ports/catalog/learning-test-catalog.reader.port';
import { PrismaLearningTestCatalogReader } from '../../infrastructure/persistence/catalog/prisma-learning-test-catalog.reader';
import {
  LEARNING_TEST_CATALOG_LEVEL_FILTER,
  LEARNING_TEST_CATALOG_SORT,
} from '../../domain/tests/learning-test-catalog-search';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';

const databaseUrl = requireLearningTestDatabaseUrl('Test catalog');

describe('Learning test catalog PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let reader: PrismaLearningTestCatalogReader;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    reader = new PrismaLearningTestCatalogReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  async function createTest(input: {
    readonly testId?: string;
    readonly title: string;
    readonly description?: string;
    readonly englishLevel?: string | null;
    readonly visibility?: string | null;
    readonly publishedAt?: Date | null;
    readonly deletedAt?: Date | null;
    readonly pageOpenCount?: bigint;
    readonly ownerUserId?: string | null;
    readonly embedded?: boolean;
    readonly restricted?: boolean;
  }) {
    const testId = input.testId ?? randomUUID();
    const lineageId = randomUUID();
    const ownerUserId = input.ownerUserId === undefined ? ownerId : input.ownerUserId;
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    await prisma.learningTest.create({
      data: {
        id: testId,
        lineageId,
        ownerUserId,
        visibility: input.visibility ?? LEARNING_TEST_VISIBILITY.PUBLIC,
        publishedAt:
          input.publishedAt === undefined
            ? new Date('2026-12-01T00:00:00.000Z')
            : input.publishedAt,
        deletedAt: input.deletedAt ?? null,
        pageOpenCount: input.pageOpenCount ?? 0n,
      },
    });
    const version = await prisma.learningTestVersion.create({
      data: {
        testId,
        versionNumber: 1,
        title: input.title,
        description: input.description ?? '',
        englishLevel: input.englishLevel ?? null,
        scoringVersion: 1,
        maxPoints: 10,
      },
    });
    if (input.publishedAt !== null) {
      await prisma.learningTest.update({
        where: { id: testId },
        data: { currentVersionId: version.id },
      });
    }
    if (input.embedded) {
      const topic = await prisma.learningTopic.create({
        data: { ownerUserId, visibility: LEARNING_TEST_VISIBILITY.PUBLIC, publishedAt: new Date() },
      });
      await prisma.learningTest.update({
        where: { id: testId },
        data: { topicId: topic.id, visibility: null },
      });
    }
    if (input.restricted) {
      const moderationCase = await prisma.learningModerationCase.create({
        data: {
          scope: 'TEST',
          rootLineageId: lineageId,
          reason: 'Test catalog integration fixture',
        },
      });
      await prisma.learningTestRestriction.create({
        data: { caseId: moderationCase.id, lineageId },
      });
    }
    return testId;
  }

  function query(overrides: Partial<LearningTestCatalogSearch> = {}): LearningTestCatalogSearch {
    return {
      search: '',
      englishLevel: null,
      sort: LEARNING_TEST_CATALOG_SORT.NEWEST,
      page: 1,
      pageSize: 20,
      ...overrides,
    };
  }

  it('should_exclude_private_unlisted_unpublished_deleted_restricted_embedded_and_ownerless_tests_from_items_and_count', async () => {
    const eligibleId = await createTest({ title: 'eligibility-case-public' });
    await createTest({
      title: 'eligibility-case-private',
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
    });
    await createTest({
      title: 'eligibility-case-unlisted',
      visibility: LEARNING_TEST_VISIBILITY.UNLISTED,
    });
    await createTest({ title: 'eligibility-case-unpublished', publishedAt: null });
    await createTest({ title: 'eligibility-case-deleted', deletedAt: new Date() });
    await createTest({ title: 'eligibility-case-restricted', restricted: true });
    await createTest({ title: 'eligibility-case-embedded', embedded: true });
    await createTest({
      title: 'eligibility-case-ownerless',
      ownerUserId: null,
      deletedAt: new Date(),
    });

    await expect(reader.searchTests(query({ search: 'ELIGIBILITY-CASE-' }))).resolves.toMatchObject(
      {
        items: [{ testId: eligibleId, title: 'eligibility-case-public' }],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      },
    );
  });

  it('should_match_literal_case_insensitive_search_in_title_or_description', async () => {
    const literalId = await createTest({
      title: 'literal-case-100%_ complete',
      description: 'Plans',
    });
    await createTest({ title: 'literal-case-100xx complete', description: 'literal-case-plans' });
    const byTitle = await reader.searchTests(query({ search: '%_' }));
    const byDescription = await reader.searchTests(query({ search: 'pLaNs' }));

    expect(byTitle.items.map((item) => item.testId)).toEqual([literalId]);
    expect(byDescription.items).toHaveLength(2);
  });

  it('should_filter_level_and_sort_pages_by_first_publication_views_and_title_stably', async () => {
    const alphaId = await createTest({
      testId: 'catalog-sort-alpha',
      title: 'sort-case Alpha',
      englishLevel: null,
      publishedAt: new Date('2026-11-30T00:00:00.000Z'),
      pageOpenCount: 10n,
    });
    const alphaDuplicateId = await createTest({
      testId: 'catalog-sort-alpha-2',
      title: 'sort-case Alpha',
      englishLevel: null,
      publishedAt: new Date('2026-11-30T00:00:00.000Z'),
      pageOpenCount: 10n,
    });
    const betaId = await createTest({
      testId: 'catalog-sort-beta',
      title: 'sort-case Beta',
      englishLevel: LEARNING_TEST_CATALOG_LEVEL_FILTER.B1,
      publishedAt: new Date('2026-12-01T00:00:00.000Z'),
      pageOpenCount: 30n,
    });

    const firstPage = await reader.searchTests(
      query({
        search: 'sort-case',
        englishLevel: LEARNING_TEST_CATALOG_LEVEL_FILTER.NONE,
        sort: LEARNING_TEST_CATALOG_SORT.TITLE,
        pageSize: 1,
      }),
    );
    const secondPage = await reader.searchTests(
      query({
        search: 'sort-case',
        englishLevel: LEARNING_TEST_CATALOG_LEVEL_FILTER.NONE,
        sort: LEARNING_TEST_CATALOG_SORT.TITLE,
        page: 2,
        pageSize: 1,
      }),
    );
    const beyondLastPage = await reader.searchTests(
      query({
        search: 'sort-case',
        englishLevel: LEARNING_TEST_CATALOG_LEVEL_FILTER.NONE,
        sort: LEARNING_TEST_CATALOG_SORT.TITLE,
        page: 3,
        pageSize: 1,
      }),
    );
    const levelFiltered = await reader.searchTests(
      query({ search: 'sort-case', englishLevel: LEARNING_TEST_CATALOG_LEVEL_FILTER.B1 }),
    );
    const newest = await reader.searchTests(query({ search: 'sort-case' }));
    const mostViewed = await reader.searchTests(
      query({ search: 'sort-case', sort: LEARNING_TEST_CATALOG_SORT.MOST_VIEWED }),
    );

    expect(firstPage).toMatchObject({ totalCount: 2, page: 1, pageSize: 1 });
    expect(firstPage.items.map((item) => item.testId)).toEqual([alphaId]);
    expect(secondPage.items.map((item) => item.testId)).toEqual([alphaDuplicateId]);
    expect(beyondLastPage).toMatchObject({ items: [], totalCount: 2, page: 3, pageSize: 1 });
    expect(levelFiltered.items.map((item) => item.testId)).toEqual([betaId]);
    expect(newest.items.map((item) => item.testId)).toEqual([betaId, alphaId, alphaDuplicateId]);
    expect(mostViewed.items.map((item) => item.testId)).toEqual([
      betaId,
      alphaId,
      alphaDuplicateId,
    ]);
  });
});
