import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-creation.repository';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-draft.repository';
import { PrismaLearningTestPublicationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-publication.repository';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-draft.repository';
import { PrismaLearningTopicExerciseCopyRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-exercise-copy.repository';
import { PrismaLearningTestCopySourceReader } from '../../infrastructure/persistence/catalog/prisma-learning-test-copy-source.reader';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import { singleChoiceTestDraft } from '../fixtures/single-choice-test-draft';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';

const databaseUrl = requireLearningTestDatabaseUrl('Topic exercise copy');

function sourceContent(title: string): LearningTestDraftContent {
  return singleChoiceTestDraft({
    title,
    description: 'Source description',
    groupTitle: 'Group 1',
    instruction: 'Choose one answer',
    material: 'Shared context',
    prompt: 'Which form is correct?',
    correctAnswer: 'will go',
    incorrectAnswer: 'went',
    explanation: 'Use will for this prediction.',
  });
}

function oneOptionSourceContent(): LearningTestDraftContent {
  const content = sourceContent('Incomplete source');
  const [group] = content.groups;
  const [question] = group?.questions ?? [];
  if (group === undefined || question?.kind !== QUESTION_TYPE.SINGLE_CHOICE) {
    throw new Error('Expected a single-choice source fixture');
  }
  return {
    ...content,
    groups: [
      {
        ...group,
        questions: [{ ...question, options: question.options.slice(0, 1) }],
      },
    ],
  };
}

describe('Learning topic exercise copy PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let testCreation: PrismaLearningTestCreationRepository;
  let testDrafts: PrismaLearningTestDraftRepository;
  let publication: PrismaLearningTestPublicationRepository;
  let topicCreation: PrismaLearningTopicCreationRepository;
  let topicDrafts: PrismaLearningTopicDraftRepository;
  let copyRepository: PrismaLearningTopicExerciseCopyRepository;
  let copySourceReader: PrismaLearningTestCopySourceReader;
  let actorUserId: string;
  let sourceOwnerId: string;
  let topicId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    testCreation = new PrismaLearningTestCreationRepository(prisma);
    testDrafts = new PrismaLearningTestDraftRepository(prisma);
    publication = new PrismaLearningTestPublicationRepository(prisma);
    topicCreation = new PrismaLearningTopicCreationRepository(prisma);
    topicDrafts = new PrismaLearningTopicDraftRepository(prisma);
    copyRepository = new PrismaLearningTopicExerciseCopyRepository(prisma);
    copySourceReader = new PrismaLearningTestCopySourceReader(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    actorUserId = randomUUID();
    sourceOwnerId = randomUUID();
    await prisma.user.createMany({
      data: [
        { id: actorUserId, email: `${actorUserId}@example.test` },
        { id: sourceOwnerId, email: `${sourceOwnerId}@example.test` },
      ],
    });
    topicId = (await topicCreation.createOwnedTopic({ actorUserId })).topicId;
  });

  async function createSource(ownerUserId = actorUserId): Promise<string> {
    const created = await testCreation.createOwnedTest({ actorUserId: ownerUserId });
    return created.testId;
  }

  async function saveSourceDraft(
    testId: string,
    ownerUserId: string,
    content: LearningTestDraftContent,
    expectedRevision = 0,
  ): Promise<number> {
    const saved = await testDrafts.saveOwnedDraft({
      testId,
      actorUserId: ownerUserId,
      expectedRevision,
      content,
    });
    return saved.revision;
  }

  async function publishSource(testId: string, ownerUserId: string, revision: number) {
    return publication.publishOwnedTest({
      testId,
      actorUserId: ownerUserId,
      expectedRevision: revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision },
        ownerUserId,
      ),
    });
  }

  function copyInput(input: {
    readonly sourceTestId: string;
    readonly sourceSnapshot: 'DRAFT' | 'PUBLISHED';
    readonly expectedSourceRevision?: number;
    readonly destinationTopicId?: string;
    readonly operationId?: string;
    readonly expectedTopicRevision?: number;
  }) {
    return {
      actorUserId,
      topicId: input.destinationTopicId ?? topicId,
      sourceTestId: input.sourceTestId,
      sourceSnapshot: input.sourceSnapshot,
      expectedSourceRevision:
        input.expectedSourceRevision ?? (input.sourceSnapshot === 'DRAFT' ? 0 : 1),
      expectedTopicRevision: input.expectedTopicRevision ?? 0,
      operationId: input.operationId ?? randomUUID(),
    };
  }

  function topicContent(): LearningTopicDraftContent {
    return {
      schemaVersion: 1,
      title: 'Destination topic',
      description: 'Topic description',
      englishLevel: 'B1',
      materials: { schemaVersion: 1, type: 'doc', content: [] },
    };
  }

  it('should_list_owned_drafts_and_only_public_published_sources_from_other_authors', async () => {
    const searchPrefix = randomUUID();
    const ownDraftTestId = await createSource();
    await saveSourceDraft(
      ownDraftTestId,
      actorUserId,
      sourceContent(`${searchPrefix} 100% Future forms`),
    );
    await prisma.learningTestDraft.update({
      where: { testId: ownDraftTestId },
      data: { englishLevel: 'B1' },
    });

    const ownPublishedTestId = await createSource();
    const ownPublishedRevision = await saveSourceDraft(
      ownPublishedTestId,
      actorUserId,
      sourceContent(`${searchPrefix} Owned published future forms`),
    );
    await publishSource(ownPublishedTestId, actorUserId, ownPublishedRevision);

    const unpublishedCurrentVersionTestId = await createSource();
    const unpublishedRevision = await saveSourceDraft(
      unpublishedCurrentVersionTestId,
      actorUserId,
      sourceContent(`${searchPrefix} Unpublished current version`),
    );
    await publishSource(unpublishedCurrentVersionTestId, actorUserId, unpublishedRevision);
    await prisma.learningTest.update({
      where: { id: unpublishedCurrentVersionTestId },
      data: { publishedAt: null },
    });

    const publicTestId = await createSource(sourceOwnerId);
    const publicRevision = await saveSourceDraft(
      publicTestId,
      sourceOwnerId,
      sourceContent(`${searchPrefix} Public future forms`),
    );
    await publishSource(publicTestId, sourceOwnerId, publicRevision);
    await prisma.learningTest.update({
      where: { id: publicTestId },
      data: { visibility: 'PUBLIC' },
    });

    const privateTestId = await createSource(sourceOwnerId);
    const privateRevision = await saveSourceDraft(
      privateTestId,
      sourceOwnerId,
      sourceContent(`${searchPrefix} Private future forms`),
    );
    await publishSource(privateTestId, sourceOwnerId, privateRevision);

    const unlistedTestId = await createSource(sourceOwnerId);
    const unlistedRevision = await saveSourceDraft(
      unlistedTestId,
      sourceOwnerId,
      sourceContent(`${searchPrefix} Unlisted future forms`),
    );
    await publishSource(unlistedTestId, sourceOwnerId, unlistedRevision);
    await prisma.learningTest.update({
      where: { id: unlistedTestId },
      data: { visibility: 'UNLISTED' },
    });

    const deletedTestId = await createSource(sourceOwnerId);
    const deletedRevision = await saveSourceDraft(
      deletedTestId,
      sourceOwnerId,
      sourceContent(`${searchPrefix} Deleted future forms`),
    );
    await publishSource(deletedTestId, sourceOwnerId, deletedRevision);
    await prisma.learningTest.update({
      where: { id: deletedTestId },
      data: { visibility: 'PUBLIC', deletedAt: new Date() },
    });

    const restrictedTestId = await createSource(sourceOwnerId);
    const restrictedRevision = await saveSourceDraft(
      restrictedTestId,
      sourceOwnerId,
      sourceContent(`${searchPrefix} Restricted future forms`),
    );
    await publishSource(restrictedTestId, sourceOwnerId, restrictedRevision);
    const restrictedSource = await prisma.learningTest.update({
      where: { id: restrictedTestId },
      data: { visibility: 'PUBLIC' },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: {
        scope: 'TEST',
        rootLineageId: restrictedSource.lineageId,
        reason: 'Copy source reader integration fixture',
      },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: restrictedSource.lineageId },
    });

    const embeddedSourceId = await createSource(sourceOwnerId);
    const embeddedSourceRevision = await saveSourceDraft(
      embeddedSourceId,
      sourceOwnerId,
      sourceContent(`${searchPrefix} Embedded future forms`),
    );
    await publishSource(embeddedSourceId, sourceOwnerId, embeddedSourceRevision);
    await prisma.learningTest.update({
      where: { id: embeddedSourceId },
      data: { visibility: 'PUBLIC' },
    });
    const embeddedCopy = await copyRepository.copyIntoOwnedTopic(
      copyInput({
        sourceTestId: embeddedSourceId,
        sourceSnapshot: 'PUBLISHED',
      }),
    );

    const page = await copySourceReader.searchCopySources({
      actorUserId,
      search: searchPrefix,
      englishLevel: null,
      sort: 'TITLE',
      page: 1,
      pageSize: 50,
    });

    expect(page.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          testId: ownDraftTestId,
          snapshot: 'DRAFT',
          title: `${searchPrefix} 100% Future forms`,
          isOwnedByActor: true,
        }),
        expect.objectContaining({
          testId: publicTestId,
          snapshot: 'PUBLISHED',
          title: `${searchPrefix} Public future forms`,
          isOwnedByActor: false,
        }),
      ]),
    );
    expect(page.items).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ testId: privateTestId }),
        expect.objectContaining({ testId: unlistedTestId }),
        expect.objectContaining({ testId: deletedTestId }),
        expect.objectContaining({ testId: restrictedTestId }),
        expect.objectContaining({ testId: embeddedCopy.testId }),
      ]),
    );
    expect(page.items.map(({ testId, snapshot }) => `${testId}:${snapshot}`).sort()).toEqual(
      [
        `${ownDraftTestId}:DRAFT`,
        `${ownPublishedTestId}:DRAFT`,
        `${ownPublishedTestId}:PUBLISHED`,
        `${publicTestId}:PUBLISHED`,
        `${embeddedSourceId}:PUBLISHED`,
        `${unpublishedCurrentVersionTestId}:DRAFT`,
      ].sort(),
    );

    const literalSearch = await copySourceReader.searchCopySources({
      actorUserId,
      search: `${searchPrefix} 100%`,
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
      pageSize: 20,
    });
    expect(literalSearch.items.map((item) => item.testId)).toEqual([ownDraftTestId]);

    const levelFilter = await copySourceReader.searchCopySources({
      actorUserId,
      search: searchPrefix,
      englishLevel: 'B1',
      sort: 'TITLE',
      page: 1,
      pageSize: 20,
    });
    expect(levelFilter.items.map(({ testId, englishLevel }) => [testId, englishLevel])).toEqual([
      [ownDraftTestId, 'B1'],
    ]);
  });

  it('should_return_search_pages_in_requested_title_order', async () => {
    const searchPrefix = randomUUID();
    const sources = await Promise.all(
      ['Charlie', 'Alpha', 'Bravo', 'Bravo'].map(async (title) => {
        const testId = await createSource();
        await saveSourceDraft(testId, actorUserId, sourceContent(`${searchPrefix} ${title}`));
        return { testId, title };
      }),
    );
    const expected = [...sources].sort((left, right) => {
      const leftTitle = left.title.toLowerCase();
      const rightTitle = right.title.toLowerCase();
      if (leftTitle !== rightTitle) return leftTitle < rightTitle ? -1 : 1;
      if (left.testId === right.testId) return 0;
      return left.testId < right.testId ? -1 : 1;
    });

    const firstPage = await copySourceReader.searchCopySources({
      actorUserId,
      search: searchPrefix,
      englishLevel: null,
      sort: 'TITLE',
      page: 1,
      pageSize: 2,
    });
    const secondPage = await copySourceReader.searchCopySources({
      actorUserId,
      search: searchPrefix,
      englishLevel: null,
      sort: 'TITLE',
      page: 2,
      pageSize: 2,
    });

    expect(firstPage.items.map(({ title }) => title)).toEqual([
      `${searchPrefix} Alpha`,
      `${searchPrefix} Bravo`,
    ]);
    expect(secondPage.items.map(({ title }) => title)).toEqual([
      `${searchPrefix} Bravo`,
      `${searchPrefix} Charlie`,
    ]);
    expect(firstPage.items.map(({ testId }) => testId)).toEqual(
      expected.slice(0, 2).map(({ testId }) => testId),
    );
    expect(secondPage.items.map(({ testId }) => testId)).toEqual(
      expected.slice(2).map(({ testId }) => testId),
    );
    expect(firstPage.totalCount).toBe(4);
    expect(secondPage.totalCount).toBe(4);
    await expect(
      copySourceReader.searchCopySources({
        actorUserId,
        search: searchPrefix,
        englishLevel: null,
        sort: 'TITLE',
        page: 1,
        pageSize: 2,
      }),
    ).resolves.toEqual(firstPage);
  });

  it('should_set_copy_receipt_expiry_from_its_creation_time', async () => {
    const sourceTestId = await createSource();
    const operationId = randomUUID();

    await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId, sourceSnapshot: 'DRAFT', operationId }),
    );

    const receipt = await prisma.learningReceipt.findFirstOrThrow({
      where: { operationId },
      select: { createdAt: true, expiresAt: true },
    });
    expect(receipt.expiresAt.getTime() - receipt.createdAt.getTime()).toBe(
      LEARNING_OPERATION_RECEIPT_LIFETIME_MS,
    );
  });

  it('should_copy_an_own_incomplete_draft_as_a_new_unpublished_topic_test', async () => {
    const sourceTestId = await createSource();

    const copied = await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId, sourceSnapshot: 'DRAFT' }),
    );

    const test = await prisma.learningTest.findUniqueOrThrow({
      where: { id: copied.testId },
      include: { lineage: true, draft: { include: { groups: true } } },
    });
    const source = await prisma.learningTest.findUniqueOrThrow({
      where: { id: sourceTestId },
      select: { lineageId: true, lineage: { select: { rootId: true } } },
    });
    expect(copied).toEqual({ topicId, testId: expect.any(String), revision: 1 });
    expect(test).toMatchObject({
      ownerUserId: actorUserId,
      topicId,
      visibility: null,
      currentVersionId: null,
      publishedAt: null,
      lineage: { parentId: source.lineageId, rootId: source.lineage.rootId },
      draft: { title: '', revision: 0, groups: [{ title: '', position: 0 }] },
    });
    await expect(
      prisma.learningTopicDraftExercise.findUnique({
        where: { topicId_testId: { topicId, testId: copied.testId } },
      }),
    ).resolves.toMatchObject({ position: 0 });
    await expect(
      prisma.learningLineage.findUniqueOrThrow({ where: { id: source.lineage.rootId } }),
    ).resolves.toMatchObject({ treeRevision: 1 });
  });

  it('should_reorder_only_the_current_topic_draft_exercises_when_saving', async () => {
    const firstSourceId = await createSource();
    const secondSourceId = await createSource();
    const first = await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId: firstSourceId, sourceSnapshot: 'DRAFT' }),
    );
    const second = await copyRepository.copyIntoOwnedTopic(
      copyInput({
        sourceTestId: secondSourceId,
        sourceSnapshot: 'DRAFT',
        expectedTopicRevision: first.revision,
      }),
    );

    const saved = await topicDrafts.saveOwnedDraft({
      topicId,
      actorUserId,
      expectedRevision: second.revision,
      content: topicContent(),
      exerciseOrder: [second.testId, first.testId],
    });

    expect(saved.revision).toBe(second.revision + 1);
    await expect(
      prisma.learningTopicDraftExercise.findMany({
        where: { topicId },
        orderBy: { position: 'asc' },
        select: { testId: true, position: true },
      }),
    ).resolves.toEqual([
      { testId: second.testId, position: 0 },
      { testId: first.testId, position: 1 },
    ]);
  });

  it('should_reject_an_incomplete_exercise_order_without_changing_draft_positions', async () => {
    const firstSourceId = await createSource();
    const secondSourceId = await createSource();
    const first = await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId: firstSourceId, sourceSnapshot: 'DRAFT' }),
    );
    const second = await copyRepository.copyIntoOwnedTopic(
      copyInput({
        sourceTestId: secondSourceId,
        sourceSnapshot: 'DRAFT',
        expectedTopicRevision: first.revision,
      }),
    );

    await expect(
      topicDrafts.saveOwnedDraft({
        topicId,
        actorUserId,
        expectedRevision: 2,
        content: topicContent(),
        exerciseOrder: [first.testId],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      prisma.learningTopicDraftExercise.findMany({
        where: { topicId },
        orderBy: { position: 'asc' },
        select: { testId: true, position: true },
      }),
    ).resolves.toEqual([
      { testId: first.testId, position: 0 },
      { testId: second.testId, position: 1 },
    ]);
  });

  it('should_copy_an_incomplete_one_option_draft_and_preserve_its_remapped_answer', async () => {
    const sourceTestId = await createSource();
    await saveSourceDraft(sourceTestId, actorUserId, oneOptionSourceContent());

    const copied = await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId, sourceSnapshot: 'DRAFT', expectedSourceRevision: 1 }),
    );
    const copiedDraft = await prisma.learningTestDraft.findUniqueOrThrow({
      where: { testId: copied.testId },
      include: { groups: { include: { questions: true } } },
    });
    const copiedQuestion = copiedDraft.groups[0]?.questions[0];
    const parsed = z
      .object({
        configuration: z.object({ options: z.array(z.object({ optionId: z.string() })).length(1) }),
        solution: z.object({ correctOptionId: z.string() }),
      })
      .safeParse({
        configuration: copiedQuestion?.configuration,
        solution: copiedQuestion?.solution,
      });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.configuration.options[0]?.optionId).not.toBe('option-a');
      expect(parsed.data.solution.correctOptionId).toBe(
        parsed.data.configuration.options[0]?.optionId,
      );
    }
  });

  it('should_copy_a_public_authors_selected_published_snapshot_not_their_newer_draft', async () => {
    const sourceTestId = await createSource(sourceOwnerId);
    const revision = await saveSourceDraft(
      sourceTestId,
      sourceOwnerId,
      sourceContent('Published snapshot'),
    );
    await publishSource(sourceTestId, sourceOwnerId, revision);
    await prisma.learningTest.update({
      where: { id: sourceTestId },
      data: { visibility: 'PUBLIC' },
    });
    await saveSourceDraft(
      sourceTestId,
      sourceOwnerId,
      sourceContent('Newer unpublished draft'),
      revision,
    );

    const copied = await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId, sourceSnapshot: 'PUBLISHED' }),
    );
    const copy = await prisma.learningTest.findUniqueOrThrow({
      where: { id: copied.testId },
      include: { draft: { include: { groups: { include: { questions: true } } } } },
    });
    const sourceVersion = await prisma.learningTestVersion.findFirstOrThrow({
      where: { testId: sourceTestId },
      include: { groups: { include: { questions: true } } },
    });
    const sourceGroup = sourceVersion.groups[0];
    const sourceQuestion = sourceGroup?.questions[0];
    const copiedGroup = copy.draft?.groups[0];
    const copiedQuestion = copiedGroup?.questions[0];

    expect(copy.draft?.title).toBe('Published snapshot');
    expect(copiedGroup?.groupKey).not.toBe(sourceGroup?.groupKey);
    expect(copiedQuestion?.questionKey).not.toBe(sourceQuestion?.questionKey);
    expect(copiedQuestion?.configuration).not.toEqual(sourceQuestion?.configuration);
    expect(copiedQuestion?.solution).not.toEqual(sourceQuestion?.solution);
    const copiedChoice = z
      .object({
        configuration: z.object({ options: z.array(z.object({ optionId: z.string() })) }),
        solution: z.object({ correctOptionId: z.string() }),
      })
      .safeParse({
        configuration: copiedQuestion?.configuration,
        solution: copiedQuestion?.solution,
      });
    const sourceChoice = z
      .object({ options: z.array(z.object({ optionId: z.string() })) })
      .safeParse(sourceQuestion?.configuration);
    expect(copiedChoice.success).toBe(true);
    expect(sourceChoice.success).toBe(true);
    if (copiedChoice.success && sourceChoice.success) {
      const sourceOptionIds = new Set(sourceChoice.data.options.map(({ optionId }) => optionId));
      const copiedOptionIds = copiedChoice.data.configuration.options.map(
        ({ optionId }) => optionId,
      );
      expect(copiedOptionIds.every((id) => !sourceOptionIds.has(id))).toBe(true);
      expect(copiedChoice.data.solution.correctOptionId).toBe(copiedOptionIds[0]);
    }
    expect(copy.currentVersionId).toBeNull();
    expect(await prisma.learningTestVersion.count({ where: { testId: copied.testId } })).toBe(0);
  });

  it('should_replay_a_concurrent_operation_id_without_creating_duplicate_exercises', async () => {
    const sourceTestId = await createSource();
    const input = copyInput({ sourceTestId, sourceSnapshot: 'DRAFT' });

    const results = await Promise.all([
      copyRepository.copyIntoOwnedTopic(input),
      copyRepository.copyIntoOwnedTopic(input),
    ]);

    expect(results[0]).toEqual(results[1]);
    expect(await prisma.learningTopicDraftExercise.count({ where: { topicId } })).toBe(1);
    expect(
      (await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } })).revision,
    ).toBe(1);
    const source = await prisma.learningTest.findUniqueOrThrow({
      where: { id: sourceTestId },
      select: { lineage: { select: { rootId: true } } },
    });
    expect(
      await prisma.learningLineage.findUniqueOrThrow({ where: { id: source.lineage.rootId } }),
    ).toMatchObject({ treeRevision: 1 });
  });

  it('should_reject_reusing_an_operation_id_for_a_different_payload', async () => {
    const sourceTestId = await createSource();
    const operationId = randomUUID();
    await copyRepository.copyIntoOwnedTopic(
      copyInput({ sourceTestId, sourceSnapshot: 'DRAFT', operationId }),
    );

    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({
          sourceTestId,
          sourceSnapshot: 'PUBLISHED',
          operationId,
          expectedTopicRevision: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('should_deny_copying_another_authors_non_public_test', async () => {
    const sourceTestId = await createSource(sourceOwnerId);
    const revision = await saveSourceDraft(
      sourceTestId,
      sourceOwnerId,
      sourceContent('Private published test'),
    );
    await publishSource(sourceTestId, sourceOwnerId, revision);
    await prisma.learningTest.update({
      where: { id: sourceTestId },
      data: { visibility: 'PRIVATE' },
    });

    await expect(
      copyRepository.copyIntoOwnedTopic(copyInput({ sourceTestId, sourceSnapshot: 'PUBLISHED' })),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_deny_copying_another_authors_draft_even_if_the_test_is_public', async () => {
    const sourceTestId = await createSource(sourceOwnerId);
    await prisma.learningTest.update({
      where: { id: sourceTestId },
      data: { visibility: 'PUBLIC' },
    });

    await expect(
      copyRepository.copyIntoOwnedTopic(copyInput({ sourceTestId, sourceSnapshot: 'DRAFT' })),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_not_disclose_another_authors_public_test_that_was_never_published', async () => {
    const sourceTestId = await createSource(sourceOwnerId);
    await prisma.learningTest.update({
      where: { id: sourceTestId },
      data: { visibility: LEARNING_TEST_VISIBILITY.PUBLIC },
    });

    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({ sourceTestId, sourceSnapshot: LEARNING_TEST_COPY_SNAPSHOT.PUBLISHED }),
      ),
    ).rejects.toThrow(new NotFoundException(LEARNING_ERRORS.NOT_FOUND));
  });

  it('should_deny_copying_into_another_authors_topic', async () => {
    const sourceTestId = await createSource();
    const otherTopic = await topicCreation.createOwnedTopic({ actorUserId: sourceOwnerId });

    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({
          sourceTestId,
          sourceSnapshot: 'DRAFT',
          destinationTopicId: otherTopic.topicId,
        }),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_reject_a_stale_topic_revision_without_creating_a_copy', async () => {
    const sourceTestId = await createSource();

    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({ sourceTestId, sourceSnapshot: 'DRAFT', expectedTopicRevision: 1 }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(prisma.learningTopicDraftExercise.count({ where: { topicId } })).resolves.toBe(0);
  });

  it('should_reject_a_stale_source_draft_revision_without_creating_a_copy', async () => {
    const sourceTestId = await createSource();
    await saveSourceDraft(sourceTestId, actorUserId, sourceContent('Changed source'), 0);

    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({ sourceTestId, sourceSnapshot: 'DRAFT', expectedSourceRevision: 0 }),
      ),
    ).rejects.toThrow(LEARNING_ERRORS.LEARNING_TEST_SOURCE_REVISION_CONFLICT);

    await expect(prisma.learningTest.count({ where: { topicId } })).resolves.toBe(0);
  });

  it('should_reject_a_stale_selected_published_version_without_creating_a_copy', async () => {
    const sourceTestId = await createSource();
    const firstRevision = await saveSourceDraft(
      sourceTestId,
      actorUserId,
      sourceContent('First publication'),
    );
    await publishSource(sourceTestId, actorUserId, firstRevision);
    const secondRevision = await saveSourceDraft(
      sourceTestId,
      actorUserId,
      sourceContent('Second publication'),
      firstRevision,
    );
    await publishSource(sourceTestId, actorUserId, secondRevision);

    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({
          sourceTestId,
          sourceSnapshot: 'PUBLISHED',
          expectedSourceRevision: 1,
        }),
      ),
    ).rejects.toThrow(LEARNING_ERRORS.LEARNING_TEST_SOURCE_REVISION_CONFLICT);
    await expect(prisma.learningTest.count({ where: { topicId } })).resolves.toBe(0);
  });

  it('should_allow_the_fiftieth_exercise_and_reject_the_fifty_first_without_partial_writes', async () => {
    for (let index = 0; index < 49; index += 1) {
      const sourceTestId = await createSource();
      await copyRepository.copyIntoOwnedTopic(
        copyInput({
          sourceTestId,
          sourceSnapshot: 'DRAFT',
          expectedTopicRevision: index,
        }),
      );
    }

    const fiftiethSourceId = await createSource();
    await copyRepository.copyIntoOwnedTopic(
      copyInput({
        sourceTestId: fiftiethSourceId,
        sourceSnapshot: 'DRAFT',
        expectedTopicRevision: 49,
      }),
    );

    const fiftyFirstSourceId = await createSource();
    await expect(
      copyRepository.copyIntoOwnedTopic(
        copyInput({
          sourceTestId: fiftyFirstSourceId,
          sourceSnapshot: 'DRAFT',
          expectedTopicRevision: 50,
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(prisma.learningTopicDraftExercise.count({ where: { topicId } })).resolves.toBe(50);
    await expect(
      prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } }),
    ).resolves.toMatchObject({ revision: 50 });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: fiftyFirstSourceId } }),
    ).resolves.toMatchObject({ topicId: null });
  });

  it('should_serialize_a_copy_and_topic_draft_save_at_the_same_revision', async () => {
    const sourceTestId = await createSource();
    const copy = copyInput({ sourceTestId, sourceSnapshot: 'DRAFT' });

    const results = await Promise.allSettled([
      copyRepository.copyIntoOwnedTopic(copy),
      topicDrafts.saveOwnedDraft({
        topicId,
        actorUserId: actorUserId,
        expectedRevision: 0,
        content: topicContent(),
      }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    if (rejected?.status !== 'rejected') throw new Error('Expected one stale topic writer');
    expect(rejected.reason).toBeInstanceOf(ConflictException);
    expect(
      (await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } })).revision,
    ).toBe(1);
    expect(await prisma.learningTopicDraftExercise.count({ where: { topicId } })).toBe(
      results[0]?.status === 'fulfilled' ? 1 : 0,
    );
  });

  it('should_deny_copying_and_receipt_replay_after_the_source_is_restricted', async () => {
    const sourceTestId = await createSource();
    const input = copyInput({ sourceTestId, sourceSnapshot: 'DRAFT' });
    await copyRepository.copyIntoOwnedTopic(input);
    const source = await prisma.learningTest.findUniqueOrThrow({
      where: { id: sourceTestId },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: source.lineageId, reason: 'Copy integration fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: source.lineageId },
    });

    await expect(copyRepository.copyIntoOwnedTopic(input)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(prisma.learningTest.count({ where: { topicId } })).resolves.toBe(1);
  });

  it('should_not_disclose_a_public_source_that_has_an_active_restriction', async () => {
    const sourceTestId = await createSource(sourceOwnerId);
    const revision = await saveSourceDraft(
      sourceTestId,
      sourceOwnerId,
      sourceContent('Public then restricted'),
    );
    await publishSource(sourceTestId, sourceOwnerId, revision);
    const source = await prisma.learningTest.update({
      where: { id: sourceTestId },
      data: { visibility: 'PUBLIC' },
      select: { lineageId: true },
    });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: source.lineageId, reason: 'Copy privacy fixture' },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: source.lineageId },
    });

    await expect(
      copyRepository.copyIntoOwnedTopic(copyInput({ sourceTestId, sourceSnapshot: 'PUBLISHED' })),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
