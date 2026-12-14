import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { LEARNING_TOPIC_DELETION_CHOICE } from '../../application/commands/authoring/delete-learning-topic.command';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { PrismaLearningTopicDeletionRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-deletion.repository';

const databaseUrl = requireLearningTestDatabaseUrl('Learning topic deletion');

describe('Learning topic deletion PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let deletion: PrismaLearningTopicDeletionRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    deletion = new PrismaLearningTopicDeletionRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  async function createFixture() {
    const ownerUserId = randomUUID();
    const independentOwnerId = randomUUID();
    const topicId = randomUUID();
    const topicVersionId = randomUUID();
    const targetTestIds = [randomUUID(), randomUUID(), randomUUID()] as const;
    const lineageIds = [randomUUID(), randomUUID(), randomUUID()] as const;
    const versionIds = [randomUUID(), randomUUID(), randomUUID()] as const;
    const childLineageId = randomUUID();
    const childTestId = randomUUID();
    const topicCaseIds = [randomUUID(), randomUUID()] as const;
    const independentCaseId = randomUUID();
    await prisma.user.createMany({
      data: [ownerUserId, independentOwnerId].map((id) => ({ id, email: `${id}@example.test` })),
    });
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId } });
    await prisma.learningTopicDraft.create({
      data: {
        topicId,
        title: 'Topic draft',
        materials: { schemaVersion: 1, type: 'doc', content: [] },
        revision: 3,
      },
    });
    await prisma.learningLineage.createMany({
      data: lineageIds.map((id) => ({ id, rootId: id })),
    });
    await prisma.learningLineage.create({
      data: { id: childLineageId, rootId: lineageIds[0], parentId: lineageIds[0] },
    });
    await prisma.learningTest.createMany({
      data: [
        ...targetTestIds.map((id, index) => ({
          id,
          ownerUserId,
          topicId,
          lineageId: lineageIds[index]!,
        })),
        {
          id: childTestId,
          ownerUserId: independentOwnerId,
          lineageId: childLineageId,
          visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        },
      ],
    });
    await prisma.learningTestDraft.createMany({
      data: targetTestIds.map((testId) => ({ testId, title: `Draft ${testId}` })),
    });
    await prisma.learningTestVersion.createMany({
      data: targetTestIds.map((testId, index) => ({
        id: versionIds[index]!,
        testId,
        versionNumber: 1,
        scoringVersion: 1,
        maxPoints: 1,
      })),
    });
    await prisma.learningTopicVersion.create({
      data: {
        id: topicVersionId,
        topicId,
        versionNumber: 1,
        title: 'Published topic',
        materials: { schemaVersion: 1, type: 'doc', content: [] },
      },
    });
    await prisma.learningTopicVersionExercise.createMany({
      data: [0, 1].map((index) => ({
        topicVersionId,
        testId: targetTestIds[index]!,
        testVersionId: versionIds[index]!,
        position: index,
      })),
    });
    await prisma.learningTopicDraftExercise.createMany({
      data: [0, 2].map((index) => ({
        topicId,
        testId: targetTestIds[index]!,
        position: index,
      })),
    });
    await prisma.learningTopic.update({
      where: { id: topicId },
      data: { currentVersionId: topicVersionId },
    });
    await prisma.learningModerationCase.createMany({
      data: [
        ...topicCaseIds.map((id) => ({
          id,
          scope: 'TOPIC',
          topicId,
          reason: 'Policy violation confirmed',
        })),
        {
          id: independentCaseId,
          scope: 'TEST_LINEAGE',
          rootLineageId: lineageIds[0],
          reason: 'Independent test restriction',
        },
      ],
    });
    await prisma.learningTopicRestriction.createMany({
      data: topicCaseIds.map((caseId) => ({ caseId, topicId })),
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: independentCaseId, lineageId: lineageIds[0] },
    });
    return {
      ownerUserId,
      topicId,
      topicVersionId,
      topicCaseIds,
      independentCaseId,
      targetTestIds,
      lineageIds,
      childTestId,
    };
  }

  it('should_keep_exercises_private_and_propagate_each_active_topic_case', async () => {
    const fixture = await createFixture();
    const operationId = randomUUID();
    const result = await deletion.deleteOwnedTopic({
      actorUserId: fixture.ownerUserId,
      topicId: fixture.topicId,
      expectedRevision: 3,
      choice: LEARNING_TOPIC_DELETION_CHOICE.KEEP_PRIVATE,
      operationId,
    });

    expect(result).toMatchObject({
      topicId: fixture.topicId,
      detachedExerciseCount: 3,
      deletedExerciseCount: 0,
    });
    await expect(
      prisma.learningTest.findMany({
        where: { id: { in: [...fixture.targetTestIds] } },
        orderBy: { id: 'asc' },
        select: { topicId: true, visibility: true, deletedAt: true },
      }),
    ).resolves.toEqual(
      fixture.targetTestIds.map(() => ({
        topicId: null,
        visibility: 'PRIVATE',
        deletedAt: null,
      })),
    );
    const restrictions = await prisma.learningTestRestriction.findMany({
      where: { caseId: { in: [...fixture.topicCaseIds, fixture.independentCaseId] } },
      orderBy: [{ caseId: 'asc' }, { lineageId: 'asc' }],
      select: { caseId: true, lineageId: true, liftedAt: true },
    });
    expect(restrictions).toHaveLength(7);
    const topicCaseIdSet = new Set<string>(fixture.topicCaseIds);
    expect(restrictions.filter(({ caseId }) => topicCaseIdSet.has(caseId))).toHaveLength(6);
    expect(restrictions.filter(({ caseId }) => caseId === fixture.independentCaseId)).toEqual([
      { caseId: fixture.independentCaseId, lineageId: fixture.lineageIds[0], liftedAt: null },
    ]);
    await expect(
      prisma.learningTest.findUniqueOrThrow({
        where: { id: fixture.childTestId },
        select: { deletedAt: true, topicId: true },
      }),
    ).resolves.toEqual({ deletedAt: null, topicId: null });
    await expect(
      deletion.deleteOwnedTopic({
        actorUserId: fixture.ownerUserId,
        topicId: fixture.topicId,
        expectedRevision: 3,
        choice: LEARNING_TOPIC_DELETION_CHOICE.KEEP_PRIVATE,
        operationId,
      }),
    ).resolves.toEqual(result);
  });

  it('should_soft_delete_published_pending_removal_and_draft_only_exercises', async () => {
    const fixture = await createFixture();
    const result = await deletion.deleteOwnedTopic({
      actorUserId: fixture.ownerUserId,
      topicId: fixture.topicId,
      expectedRevision: 3,
      choice: LEARNING_TOPIC_DELETION_CHOICE.DELETE,
      operationId: randomUUID(),
    });

    expect(result).toMatchObject({
      topicId: fixture.topicId,
      detachedExerciseCount: 3,
      deletedExerciseCount: 3,
    });
    await expect(
      prisma.learningTest.count({
        where: { id: { in: [...fixture.targetTestIds] }, deletedAt: { not: null }, topicId: null },
      }),
    ).resolves.toBe(3);
    await expect(
      prisma.learningTest.findUniqueOrThrow({
        where: { id: fixture.childTestId },
        select: { deletedAt: true },
      }),
    ).resolves.toEqual({ deletedAt: null });
    await expect(
      prisma.learningTopicVersionExercise.count({
        where: { topicVersionId: fixture.topicVersionId },
      }),
    ).resolves.toBe(2);
  });
});
