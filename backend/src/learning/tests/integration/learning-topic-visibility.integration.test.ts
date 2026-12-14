import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { ConflictException, NotFoundException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { PrismaLearningTopicVisibilityRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-visibility.repository';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';

const databaseUrl = requireLearningTestDatabaseUrl('Topic visibility');

describe('Learning topic visibility PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningTopicVisibilityRepository;
  let ownerId: string;
  let topicId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningTopicVisibilityRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    topicId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId: ownerId } });
  });

  function input(
    visibility: (typeof LEARNING_TEST_VISIBILITY)[keyof typeof LEARNING_TEST_VISIBILITY],
    options: {
      readonly actorUserId?: string;
      readonly expectedAccessRevision?: number;
      readonly claims?: ReturnType<typeof createAuthoringClaims>;
    } = {},
  ) {
    const actorUserId = options.actorUserId ?? ownerId;
    const expectedAccessRevision = options.expectedAccessRevision ?? 0;
    const claims =
      options.claims ??
      createAuthoringClaims(
        {
          operationName: 'CHANGE_TOPIC_VISIBILITY',
          topicId,
          revision: expectedAccessRevision,
          visibility,
        },
        actorUserId,
      );
    return {
      topicId,
      actorUserId,
      visibility,
      expectedAccessRevision,
      claims,
    };
  }

  it('should_change_visibility_immediately_and_advance_access_revision', async () => {
    await expect(
      repository.changeOwnedTopicVisibility(input(LEARNING_TEST_VISIBILITY.PUBLIC)),
    ).resolves.toEqual({
      topicId,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    });
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
      currentVersionId: null,
      publishedAt: null,
    });
  });

  it('should_leave_access_revision_unchanged_when_visibility_is_already_set', async () => {
    await expect(
      repository.changeOwnedTopicVisibility(input(LEARNING_TEST_VISIBILITY.PRIVATE)),
    ).resolves.toEqual({
      topicId,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: 0,
    });
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: 0,
    });
  });

  it('should_deny_a_foreign_owner_without_changing_visibility', async () => {
    await expect(
      repository.changeOwnedTopicVisibility(
        input(LEARNING_TEST_VISIBILITY.PUBLIC, { actorUserId: randomUUID() }),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: 0,
    });
  });

  it('should_deny_deleted_topics_without_changing_visibility', async () => {
    await prisma.learningTopic.update({ where: { id: topicId }, data: { deletedAt: new Date() } });

    await expect(
      repository.changeOwnedTopicVisibility(input(LEARNING_TEST_VISIBILITY.PUBLIC)),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: 0,
    });
  });

  it('should_replay_a_retried_visibility_change_without_incrementing_twice', async () => {
    const request = input(LEARNING_TEST_VISIBILITY.PUBLIC);
    const first = await repository.changeOwnedTopicVisibility(request);

    await expect(repository.changeOwnedTopicVisibility(request)).resolves.toEqual(first);
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    });
  });

  it('should_reject_a_stale_access_revision', async () => {
    await repository.changeOwnedTopicVisibility(input(LEARNING_TEST_VISIBILITY.PUBLIC));
    const staleInput = input(LEARNING_TEST_VISIBILITY.UNLISTED);

    await expect(repository.changeOwnedTopicVisibility(staleInput)).rejects.toEqual(
      new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_ACCESS_REVISION_CONFLICT),
    );
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    });
  });
});
