import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import type { LearningOwnedTopicLibrarySearch } from '../../application/ports/catalog/learning-owned-topic-library.reader.port';
import { PrismaLearningOwnedTopicLibraryReader } from '../../infrastructure/persistence/catalog/prisma-learning-owned-topic-library.reader';

const databaseUrl = requireLearningTestDatabaseUrl('Owned topic library');
const emptyMaterialDocument = { schemaVersion: 1, type: 'doc', content: [] };

describe('Learning owned topic library PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let reader: PrismaLearningOwnedTopicLibraryReader;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    reader = new PrismaLearningOwnedTopicLibraryReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  async function createTopic(input: {
    readonly title: string;
    readonly ownerUserId?: string;
    readonly published?: boolean;
    readonly deleted?: boolean;
    readonly restricted?: boolean;
  }): Promise<string> {
    const topicId = randomUUID();
    const ownerUserId = input.ownerUserId ?? ownerId;
    const updatedAt = new Date('2026-12-03T12:00:00.000Z');
    if (ownerUserId !== ownerId) {
      await prisma.user.create({
        data: { id: ownerUserId, email: `${ownerUserId}@example.test` },
      });
    }

    await prisma.learningTopic.create({
      data: {
        id: topicId,
        ownerUserId,
        visibility: 'PRIVATE',
        updatedAt,
        publishedAt: input.published ? new Date('2026-12-01T00:00:00.000Z') : null,
        deletedAt: input.deleted ? new Date('2026-12-02T00:00:00.000Z') : null,
        pageOpenCount: 7n,
      },
    });

    if (input.published) {
      const version = await prisma.learningTopicVersion.create({
        data: {
          topicId,
          versionNumber: 1,
          title: `${input.title} published`,
          description: 'Published metadata',
          englishLevel: 'B1',
          materials: emptyMaterialDocument,
        },
        select: { id: true },
      });
      await prisma.learningTopic.update({
        where: { id: topicId },
        data: { currentVersionId: version.id },
      });
    }

    await prisma.learningTopicDraft.create({
      data: {
        topicId,
        title: `${input.title} draft`,
        description: 'Draft metadata',
        englishLevel: null,
        materials: emptyMaterialDocument,
        updatedAt,
      },
    });

    if (input.restricted) {
      const moderationCase = await prisma.learningModerationCase.create({
        data: {
          scope: 'TOPIC',
          topicId,
          reason: 'Owned topic library integration fixture',
        },
      });
      await prisma.learningTopicRestriction.create({
        data: { caseId: moderationCase.id, topicId },
      });
    }

    return topicId;
  }

  function query(
    overrides: Partial<LearningOwnedTopicLibrarySearch> = {},
  ): LearningOwnedTopicLibrarySearch {
    return { actorUserId: ownerId, page: 1, pageSize: 20, ...overrides };
  }

  it('should_return_only_active_unrestricted_topics_owned_by_the_actor', async () => {
    const draftId = await createTopic({ title: 'owner draft' });
    const publishedId = await createTopic({ title: 'owner published', published: true });
    const otherOwnerId = await createTopic({ title: 'other owner', ownerUserId: randomUUID() });
    const deletedId = await createTopic({ title: 'deleted owner', deleted: true });
    const restrictedId = await createTopic({ title: 'restricted owner', restricted: true });

    const result = await reader.searchOwnedTopics(query());

    expect(result.totalCount).toBe(2);
    expect(result.items.find((item) => item.topicId === draftId)).toMatchObject({
      title: 'owner draft draft',
      description: 'Draft metadata',
      visibility: 'PRIVATE',
      publishedAt: null,
      pageOpenCount: 7,
    });
    expect(result.items.find((item) => item.topicId === publishedId)).toMatchObject({
      title: 'owner published draft',
      description: 'Draft metadata',
      englishLevel: null,
      publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    });
    const resultIds = result.items.map((item) => item.topicId);
    expect(resultIds).not.toContain(otherOwnerId);
    expect(resultIds).not.toContain(deletedId);
    expect(resultIds).not.toContain(restrictedId);
  });

  it('should_apply_stable_bounded_pagination_and_keep_the_full_count', async () => {
    const firstId = await createTopic({ title: 'first' });
    const secondId = await createTopic({ title: 'second' });
    const thirdId = await createTopic({ title: 'third' });
    const expectedIds = [firstId, secondId, thirdId].sort();

    const result = await reader.searchOwnedTopics(query({ page: 2, pageSize: 2 }));

    expect(result).toMatchObject({ totalCount: 3, page: 2, pageSize: 2 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.topicId).toBe(expectedIds[2]);
  });

  it('should_return_an_empty_page_beyond_the_end_and_keep_the_full_count', async () => {
    await createTopic({ title: 'first' });
    await createTopic({ title: 'second' });

    const result = await reader.searchOwnedTopics(query({ page: 3, pageSize: 1 }));

    expect(result).toMatchObject({ totalCount: 2, page: 3, pageSize: 1 });
    expect(result.items).toEqual([]);
  });
});
