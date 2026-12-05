import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestVisibilityRepository } from '../../infrastructure/persistence/prisma-learning-test-visibility.repository';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error(
    'Visibility tests require the dedicated loopback learning_foundation_test database',
  );
}

describe('Learning test visibility PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningTestVisibilityRepository;
  let ownerId: string;
  let testId: string;
  let lineageId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningTestVisibilityRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    testId = randomUUID();
    lineageId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId: ownerId, lineageId, visibility: 'PRIVATE' },
    });
  });

  function changeVisibility(
    visibility: (typeof LEARNING_TEST_VISIBILITY)[keyof typeof LEARNING_TEST_VISIBILITY],
    actorUserId = ownerId,
  ) {
    return repository.changeOwnedTestVisibility({
      testId,
      actorUserId,
      visibility,
      expectedAccessRevision: 0,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TEST_VISIBILITY', testId, revision: 0, visibility },
        actorUserId,
      ),
    });
  }

  it('should_change_visibility_immediately_and_advance_access_revision', async () => {
    await expect(changeVisibility(LEARNING_TEST_VISIBILITY.PUBLIC)).resolves.toEqual({
      testId,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    });

    expect(await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).toMatchObject({
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
      currentVersionId: null,
      publishedAt: null,
    });
  });

  it('should_leave_access_revision_unchanged_when_visibility_does_not_change', async () => {
    await expect(changeVisibility(LEARNING_TEST_VISIBILITY.PRIVATE)).resolves.toEqual({
      testId,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      accessRevision: 0,
    });
    expect(
      (await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).accessRevision,
    ).toBe(0);
  });

  it('should_deny_a_foreign_owner_without_changing_visibility', async () => {
    await expect(
      changeVisibility(LEARNING_TEST_VISIBILITY.PUBLIC, randomUUID()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(
      (await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).visibility,
    ).toBe(LEARNING_TEST_VISIBILITY.PRIVATE);
  });

  it('should_deny_deleted_tests_without_changing_visibility', async () => {
    await prisma.learningTest.update({ where: { id: testId }, data: { deletedAt: new Date() } });

    await expect(changeVisibility(LEARNING_TEST_VISIBILITY.PUBLIC)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(
      (await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).visibility,
    ).toBe(LEARNING_TEST_VISIBILITY.PRIVATE);
  });

  it('should_reject_visibility_changes_for_tests_embedded_in_a_topic', async () => {
    const topicId = randomUUID();
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId: ownerId } });
    await prisma.learningTest.update({
      where: { id: testId },
      data: { topicId, visibility: null },
    });

    await expect(changeVisibility(LEARNING_TEST_VISIBILITY.PUBLIC)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(
      (await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).accessRevision,
    ).toBe(0);
  });

  it('should_deny_active_test_restrictions_without_changing_visibility', async () => {
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Test fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId },
    });

    await expect(changeVisibility(LEARNING_TEST_VISIBILITY.PUBLIC)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(
      (await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).visibility,
    ).toBe(LEARNING_TEST_VISIBILITY.PRIVATE);
  });

  it('should_not_find_a_missing_test', async () => {
    await expect(
      repository.changeOwnedTestVisibility({
        testId: 'missing-test',
        expectedAccessRevision: 0,
        claims: createAuthoringClaims(
          {
            operationName: 'CHANGE_TEST_VISIBILITY',
            testId: 'missing-test',
            revision: 0,
            visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
          },
          ownerId,
        ),
        actorUserId: ownerId,
        visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
  it('should_preserve_private_visibility_when_an_old_public_operation_is_replayed', async () => {
    const publicInput = {
      testId,
      actorUserId: ownerId,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      expectedAccessRevision: 0,
      claims: createAuthoringClaims(
        {
          operationName: 'CHANGE_TEST_VISIBILITY',
          testId,
          revision: 0,
          visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
        },
        ownerId,
      ),
    };
    const first = await repository.changeOwnedTestVisibility(publicInput);
    await repository.changeOwnedTestVisibility({
      testId,
      actorUserId: ownerId,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      expectedAccessRevision: 1,
      claims: createAuthoringClaims(
        {
          operationName: 'CHANGE_TEST_VISIBILITY',
          testId,
          revision: 1,
          visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        },
        ownerId,
      ),
    });
    await expect(repository.changeOwnedTestVisibility(publicInput)).resolves.toEqual(first);
    expect(await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })).toMatchObject({
      visibility: 'PRIVATE',
      accessRevision: 2,
    });
    await expect(changeVisibility(LEARNING_TEST_VISIBILITY.PUBLIC)).rejects.toThrow(
      'Access revision changed',
    );
  });
});
