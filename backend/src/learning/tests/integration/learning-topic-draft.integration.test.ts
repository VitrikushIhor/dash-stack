import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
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
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftReader } from '../../infrastructure/persistence/authoring/prisma-learning-topic-draft.reader';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-draft.repository';
import { LEARNING_MEDIA_STATE } from '../../domain/topics/learning-media.types';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';

const databaseUrl = requireLearningTestDatabaseUrl('Topic draft');

const emptyDocument = { schemaVersion: 1, type: 'doc', content: [] } as const;
const materials = {
  schemaVersion: 1,
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Future forms' }] }],
} as const;

function content(title = 'Future forms'): LearningTopicDraftContent {
  return {
    schemaVersion: 1,
    title,
    description: 'Learn how to talk about future plans.',
    englishLevel: 'B1',
    materials,
  };
}

describe('Learning topic draft PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let creationRepository: PrismaLearningTopicCreationRepository;
  let reader: PrismaLearningTopicDraftReader;
  let draftRepository: PrismaLearningTopicDraftRepository;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    creationRepository = new PrismaLearningTopicCreationRepository(prisma);
    reader = new PrismaLearningTopicDraftReader(prisma);
    draftRepository = new PrismaLearningTopicDraftRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  async function createTopic(): Promise<string> {
    const created = await creationRepository.createOwnedTopic({ actorUserId: ownerId });
    return created.topicId;
  }

  async function save(topicId: string, expectedRevision = 0, draft = content()) {
    return draftRepository.saveOwnedDraft({
      topicId,
      actorUserId: ownerId,
      expectedRevision,
      content: draft,
    });
  }

  async function createReadyImageAsset(uploaderUserId = ownerId): Promise<string> {
    const id = randomUUID();
    await prisma.learningAsset.create({
      data: {
        id,
        storageKey: `files/learning/${id}.png`,
        uploaderUserId,
        mimeType: 'image/png',
        byteSize: 12n,
        width: 2,
        height: 2,
        state: LEARNING_MEDIA_STATE.READY,
        leaseExpiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    return id;
  }

  it('should_create_a_private_topic_with_an_empty_revision_zero_draft', async () => {
    const created = await creationRepository.createOwnedTopic({ actorUserId: ownerId });

    expect(created.revision).toBe(0);
    expect(
      await prisma.learningTopic.findUniqueOrThrow({
        where: { id: created.topicId },
        select: { ownerUserId: true, visibility: true, deletedAt: true },
      }),
    ).toEqual({
      ownerUserId: ownerId,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      deletedAt: null,
    });
    expect(await reader.getOwnedDraft({ topicId: created.topicId, actorUserId: ownerId })).toEqual({
      topicId: created.topicId,
      revision: 0,
      accessRevision: 0,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      content: {
        schemaVersion: 1,
        title: '',
        description: '',
        englishLevel: null,
        materials: emptyDocument,
      },
      exercises: [],
    });
  });

  it('should_return_the_original_topic_when_the_create_operation_is_replayed', async () => {
    const operationId = randomUUID();
    const first = await creationRepository.createOwnedTopic({ actorUserId: ownerId, operationId });
    const replay = await creationRepository.createOwnedTopic({ actorUserId: ownerId, operationId });

    expect(replay).toEqual(first);
    expect(
      await prisma.learningTopic.count({ where: { ownerUserId: ownerId, deletedAt: null } }),
    ).toBe(1);
    expect(
      await prisma.learningReceipt.count({
        where: { operationName: 'CREATE_TOPIC', operationId },
      }),
    ).toBe(1);
  });

  it('should_save_content_and_increment_the_draft_revision', async () => {
    const topicId = await createTopic();

    await expect(save(topicId)).resolves.toEqual({ topicId, revision: 1 });
    await expect(reader.getOwnedDraft({ topicId, actorUserId: ownerId })).resolves.toEqual({
      topicId,
      revision: 1,
      accessRevision: 0,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      content: content(),
      exercises: [],
    });
    expect(
      await prisma.learningTopic.findUniqueOrThrow({
        where: { id: topicId },
        select: { visibility: true },
      }),
    ).toEqual({ visibility: 'PRIVATE' });
  });

  it('should_atomically_replace_draft_image_references_with_the_saved_materials', async () => {
    const topicId = await createTopic();
    const assetId = await createReadyImageAsset();
    const imageContent = content();
    const withImage: LearningTopicDraftContent = {
      ...imageContent,
      materials: {
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId, caption: 'A future plan' }],
      },
    };

    await save(topicId, 0, withImage);
    await expect(
      prisma.learningMediaUse.findMany({ where: { topicDraftId: topicId } }),
    ).resolves.toMatchObject([{ assetId, topicDraftId: topicId }]);

    await save(topicId, 1, content());
    await expect(
      prisma.learningMediaUse.findMany({ where: { topicDraftId: topicId } }),
    ).resolves.toEqual([]);
  });

  it('should_reject_an_unowned_or_deleting_asset_without_changing_the_topic_draft', async () => {
    const topicId = await createTopic();
    const otherUserId = randomUUID();
    await prisma.user.create({ data: { id: otherUserId, email: `${otherUserId}@example.test` } });
    const assetId = await createReadyImageAsset(otherUserId);
    const before = await reader.getOwnedDraft({ topicId, actorUserId: ownerId });
    const withImage: LearningTopicDraftContent = {
      ...content(),
      materials: {
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId, caption: '' }],
      },
    };

    await expect(save(topicId, 0, withImage)).rejects.toBeInstanceOf(BadRequestException);
    await expect(reader.getOwnedDraft({ topicId, actorUserId: ownerId })).resolves.toEqual(before);
    await expect(
      prisma.learningMediaUse.findMany({ where: { topicDraftId: topicId } }),
    ).resolves.toEqual([]);
  });

  it('should_reject_stale_revisions_without_changing_the_draft', async () => {
    const topicId = await createTopic();
    await save(topicId, 0, content('Saved title'));
    const before = await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } });

    await expect(save(topicId, 0, content('Stale title'))).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } })).toEqual(
      before,
    );
  });

  it('should_allow_only_one_writer_when_two_saves_use_the_same_revision', async () => {
    const topicId = await createTopic();
    const results = await Promise.allSettled([
      save(topicId, 0, content('First title')),
      save(topicId, 0, content('Second title')),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    if (rejected?.status !== 'rejected') throw new Error('Expected one stale writer');
    expect(rejected.reason).toBeInstanceOf(ConflictException);
    expect(
      (await prisma.learningTopicDraft.findUniqueOrThrow({ where: { topicId } })).revision,
    ).toBe(1);
  });

  it('should_hide_a_draft_from_another_owner', async () => {
    const topicId = await createTopic();

    await expect(
      reader.getOwnedDraft({ topicId, actorUserId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      draftRepository.saveOwnedDraft({
        topicId,
        actorUserId: randomUUID(),
        expectedRevision: 0,
        content: content(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_hide_deleted_topics_and_deny_saving_them', async () => {
    const topicId = await createTopic();
    await prisma.learningTopic.update({ where: { id: topicId }, data: { deletedAt: new Date() } });

    await expect(reader.getOwnedDraft({ topicId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(save(topicId)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should_deny_reading_and_saving_a_topic_with_an_active_moderation_restriction', async () => {
    const topicId = await createTopic();
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Topic draft integration fixture' },
    });
    await prisma.learningTopicRestriction.create({ data: { caseId: moderationCase.id, topicId } });

    await expect(reader.getOwnedDraft({ topicId, actorUserId: ownerId })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(save(topicId)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('should_not_create_a_topic_for_a_missing_user', async () => {
    await expect(
      creationRepository.createOwnedTopic({ actorUserId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
