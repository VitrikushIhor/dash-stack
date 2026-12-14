import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { NotFoundException } from '../../../common/exceptions/domain.exception';
import { PrismaLearningBlockedTestDeletionRepository } from '../../infrastructure/persistence/authoring/prisma-learning-blocked-test-deletion.repository';
import { PrismaLearningTestDraftReader } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.reader';

const databaseUrl = requireLearningTestDatabaseUrl('Blocked test deletion');

describe('Blocked learning test deletion PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let deletion: PrismaLearningBlockedTestDeletionRepository;
  let draftReader: PrismaLearningTestDraftReader;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    deletion = new PrismaLearningBlockedTestDeletionRepository(prisma);
    draftReader = new PrismaLearningTestDraftReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  async function createBlockedTestFixture() {
    const ownerUserId = randomUUID();
    const otherUserId = randomUUID();
    const lineageId = randomUUID();
    const testId = randomUUID();
    const caseId = randomUUID();
    const versionId = randomUUID();
    await prisma.user.createMany({
      data: [ownerUserId, otherUserId].map((id) => ({ id, email: `${id}@example.test` })),
    });
    await prisma.learningLineage.create({ data: { id: lineageId, rootId: lineageId } });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId, lineageId, visibility: 'PRIVATE' },
    });
    await prisma.learningTestDraft.create({ data: { testId, title: 'Private test content' } });
    await prisma.learningTestVersion.create({
      data: { id: versionId, testId, versionNumber: 1, scoringVersion: 1, maxPoints: 1 },
    });
    await prisma.learningModerationCase.create({
      data: {
        id: caseId,
        scope: 'TEST_LINEAGE',
        rootLineageId: lineageId,
        reason: 'Policy violation confirmed',
      },
    });
    await prisma.learningTestRestriction.create({ data: { caseId, lineageId } });
    await prisma.learningEvidence.create({ data: { caseId, testVersionId: versionId } });
    return { ownerUserId, otherUserId, lineageId, testId, caseId, versionId };
  }

  it('should_keep_restrictions_and_evidence_while_hiding_the_deleted_test_content', async () => {
    const fixture = await createBlockedTestFixture();
    const operationId = randomUUID();
    const result = await deletion.deleteOwnedBlockedTest({
      actorUserId: fixture.ownerUserId,
      testId: fixture.testId,
      operationId,
    });

    expect(result.deletedAt).toBeInstanceOf(Date);
    await expect(
      prisma.learningTest.findUniqueOrThrow({
        where: { id: fixture.testId },
        select: { deletedAt: true },
      }),
    ).resolves.toEqual({ deletedAt: result.deletedAt });
    await expect(
      prisma.learningTestDraft.findUniqueOrThrow({
        where: { testId: fixture.testId },
        select: { title: true },
      }),
    ).resolves.toEqual({ title: 'Private test content' });
    await expect(
      prisma.learningTestRestriction.findUniqueOrThrow({
        where: { caseId_lineageId: { caseId: fixture.caseId, lineageId: fixture.lineageId } },
        select: { liftedAt: true },
      }),
    ).resolves.toEqual({ liftedAt: null });
    await expect(
      prisma.learningEvidence.findFirst({
        where: { caseId: fixture.caseId, testVersionId: fixture.versionId },
        select: { id: true },
      }),
    ).resolves.toMatchObject({ id: expect.any(String) });
    await expect(
      prisma.learningModerationCase.findUniqueOrThrow({
        where: { id: fixture.caseId },
        select: { state: true },
      }),
    ).resolves.toEqual({ state: 'OPEN' });
    await expect(
      draftReader.getOwnedDraft({ testId: fixture.testId, actorUserId: fixture.ownerUserId }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      deletion.deleteOwnedBlockedTest({
        actorUserId: fixture.ownerUserId,
        testId: fixture.testId,
        operationId,
      }),
    ).resolves.toEqual(result);
    await expect(
      deletion.deleteOwnedBlockedTest({
        actorUserId: fixture.otherUserId,
        testId: fixture.testId,
        operationId: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_remove_an_embedded_blocked_test_from_its_draft_and_compact_positions', async () => {
    const ownerUserId = randomUUID();
    const topicId = randomUUID();
    const testId = randomUUID();
    const survivorTestId = randomUUID();
    const lineageId = randomUUID();
    const survivorLineageId = randomUUID();
    const caseId = randomUUID();
    await prisma.user.create({
      data: { id: ownerUserId, email: `${ownerUserId}@example.test` },
    });
    await prisma.learningTopic.create({ data: { id: topicId, ownerUserId } });
    await prisma.learningTopicDraft.create({
      data: { topicId, title: 'Topic', materials: [], revision: 4 },
    });
    await prisma.learningLineage.createMany({
      data: [lineageId, survivorLineageId].map((id) => ({ id, rootId: id })),
    });
    await prisma.learningTest.createMany({
      data: [
        { id: testId, ownerUserId, topicId, lineageId },
        {
          id: survivorTestId,
          ownerUserId,
          topicId,
          lineageId: survivorLineageId,
        },
      ],
    });
    await prisma.learningTopicDraftExercise.createMany({
      data: [
        { topicId, testId, position: 1 },
        { topicId, testId: survivorTestId, position: 2 },
      ],
    });
    await prisma.learningModerationCase.create({
      data: {
        id: caseId,
        scope: 'TEST_LINEAGE',
        rootLineageId: lineageId,
        reason: 'Policy violation confirmed',
      },
    });
    await prisma.learningTestRestriction.create({ data: { caseId, lineageId } });

    await deletion.deleteOwnedBlockedTest({
      actorUserId: ownerUserId,
      testId,
      operationId: randomUUID(),
    });

    await expect(
      prisma.learningTopicDraftExercise.findMany({
        where: { topicId },
        orderBy: { position: 'asc' },
        select: { testId: true, position: true },
      }),
    ).resolves.toEqual([{ testId: survivorTestId, position: 0 }]);
    await expect(
      prisma.learningTopicDraft.findUniqueOrThrow({
        where: { topicId },
        select: { revision: true },
      }),
    ).resolves.toEqual({ revision: 5 });
    await expect(
      prisma.learningTestRestriction.findUniqueOrThrow({
        where: { caseId_lineageId: { caseId, lineageId } },
        select: { liftedAt: true },
      }),
    ).resolves.toEqual({ liftedAt: null });
  });
});
