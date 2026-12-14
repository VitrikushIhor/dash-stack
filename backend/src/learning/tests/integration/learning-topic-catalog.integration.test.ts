import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import type { LearningTopicCatalogSearch } from '../../application/ports/catalog/learning-topic-catalog.reader.port';
import { PrismaLearningTopicCatalogReader } from '../../infrastructure/persistence/catalog/prisma-learning-topic-catalog.reader';
import {
  LEARNING_TOPIC_CATALOG_LEVEL_FILTER,
  LEARNING_TOPIC_CATALOG_SORT,
} from '../../domain/topics/learning-topic-catalog-search';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';

const databaseUrl = requireLearningTestDatabaseUrl('Topic catalog');

describe('Learning topic catalog PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let reader: PrismaLearningTopicCatalogReader;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    reader = new PrismaLearningTopicCatalogReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  async function createTopic(input: {
    readonly topicId?: string;
    readonly title: string;
    readonly description?: string;
    readonly englishLevel?: string | null;
    readonly visibility?: string;
    readonly publishedAt?: Date | null;
    readonly deletedAt?: Date | null;
    readonly pageOpenCount?: bigint;
    readonly ownerUserId?: string | null;
    readonly restricted?: boolean;
  }) {
    const topicId = input.topicId ?? randomUUID();
    const ownerUserId = input.ownerUserId === undefined ? ownerId : input.ownerUserId;
    await prisma.learningTopic.create({
      data: {
        id: topicId,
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

    const version = await prisma.learningTopicVersion.create({
      data: {
        topicId,
        versionNumber: 1,
        title: input.title,
        description: input.description ?? '',
        englishLevel: input.englishLevel ?? null,
        materials: { schemaVersion: 1, type: 'doc', content: [] },
      },
    });

    if (input.publishedAt !== null) {
      await prisma.learningTopic.update({
        where: { id: topicId },
        data: { currentVersionId: version.id },
      });
    }

    if (input.restricted) {
      const moderationCase = await prisma.learningModerationCase.create({
        data: { scope: 'TOPIC', topicId, reason: 'Topic catalog integration fixture' },
      });
      await prisma.learningTopicRestriction.create({
        data: { caseId: moderationCase.id, topicId },
      });
    }

    return topicId;
  }

  function query(overrides: Partial<LearningTopicCatalogSearch> = {}): LearningTopicCatalogSearch {
    return {
      search: '',
      englishLevel: null,
      sort: LEARNING_TOPIC_CATALOG_SORT.NEWEST,
      page: 1,
      pageSize: 20,
      ...overrides,
    };
  }

  it('should_exclude_nonpublic_unpublished_deleted_restricted_and_ownerless_topics_from_items_and_count', async () => {
    const eligibleId = await createTopic({ title: 'eligibility-case-public' });
    await createTopic({ title: 'eligibility-case-private', visibility: 'PRIVATE' });
    await createTopic({ title: 'eligibility-case-unlisted', visibility: 'UNLISTED' });
    await createTopic({ title: 'eligibility-case-unpublished', publishedAt: null });
    await createTopic({ title: 'eligibility-case-deleted', deletedAt: new Date() });
    await createTopic({ title: 'eligibility-case-restricted', restricted: true });
    await createTopic({
      title: 'eligibility-case-ownerless',
      ownerUserId: null,
      deletedAt: new Date(),
    });

    await expect(
      reader.searchTopics(query({ search: 'ELIGIBILITY-CASE-' })),
    ).resolves.toMatchObject({
      items: [{ topicId: eligibleId, title: 'eligibility-case-public' }],
      totalCount: 1,
      page: 1,
      pageSize: 20,
    });
  });

  it('should_match_literal_case_insensitive_search_in_title_or_description', async () => {
    const literalId = await createTopic({
      title: 'literal-case-100%_ complete',
      description: 'Plans',
    });
    await createTopic({ title: 'literal-case-100xx complete', description: 'literal-case-plans' });
    const byTitle = await reader.searchTopics(query({ search: '%_' }));
    const byDescription = await reader.searchTopics(query({ search: 'pLaNs' }));

    expect(byTitle.items.map((item) => item.topicId)).toEqual([literalId]);
    expect(byDescription.items).toHaveLength(2);
  });

  it('should_filter_by_missing_english_level_and_sort_pages_stably', async () => {
    const alphaId = await createTopic({
      topicId: 'catalog-sort-alpha',
      title: 'sort-case Alpha',
      englishLevel: null,
      publishedAt: new Date('2026-11-30T00:00:00.000Z'),
      pageOpenCount: 10n,
    });
    const alphaDuplicateId = await createTopic({
      topicId: 'catalog-sort-alpha-2',
      title: 'sort-case Alpha',
      englishLevel: null,
      publishedAt: new Date('2026-11-30T00:00:00.000Z'),
      pageOpenCount: 10n,
    });
    const betaId = await createTopic({
      topicId: 'catalog-sort-beta',
      title: 'sort-case Beta',
      englishLevel: LEARNING_TOPIC_CATALOG_LEVEL_FILTER.B1,
      publishedAt: new Date('2026-12-01T00:00:00.000Z'),
      pageOpenCount: 30n,
    });

    const firstPage = await reader.searchTopics(
      query({
        search: 'sort-case',
        englishLevel: LEARNING_TOPIC_CATALOG_LEVEL_FILTER.NONE,
        sort: LEARNING_TOPIC_CATALOG_SORT.TITLE,
        pageSize: 1,
      }),
    );
    const secondPage = await reader.searchTopics(
      query({
        search: 'sort-case',
        englishLevel: LEARNING_TOPIC_CATALOG_LEVEL_FILTER.NONE,
        sort: LEARNING_TOPIC_CATALOG_SORT.TITLE,
        page: 2,
        pageSize: 1,
      }),
    );
    const beyondLastPage = await reader.searchTopics(
      query({
        search: 'sort-case',
        englishLevel: LEARNING_TOPIC_CATALOG_LEVEL_FILTER.NONE,
        sort: LEARNING_TOPIC_CATALOG_SORT.TITLE,
        page: 3,
        pageSize: 1,
      }),
    );
    const newest = await reader.searchTopics(query({ search: 'sort-case' }));
    const mostViewed = await reader.searchTopics(
      query({ search: 'sort-case', sort: LEARNING_TOPIC_CATALOG_SORT.MOST_VIEWED }),
    );

    expect(firstPage).toMatchObject({ totalCount: 2, page: 1, pageSize: 1 });
    expect(firstPage.items.map((item) => item.topicId)).toEqual([alphaId]);
    expect(secondPage.items.map((item) => item.topicId)).toEqual([alphaDuplicateId]);
    expect(beyondLastPage).toMatchObject({ items: [], totalCount: 2, page: 3, pageSize: 1 });
    expect(newest.items.map((item) => item.topicId)).toEqual([betaId, alphaId, alphaDuplicateId]);
    expect(mostViewed.items.map((item) => item.topicId)).toEqual([
      betaId,
      alphaId,
      alphaDuplicateId,
    ]);
  });
});
