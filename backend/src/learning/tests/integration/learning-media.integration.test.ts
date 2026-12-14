import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { PrismaLearningMediaRepository } from '../../infrastructure/persistence/media/prisma-learning-media.repository';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-topic-creation.repository';
import { PrismaLearningTestCreationRepository } from '../../infrastructure/persistence/authoring/prisma-learning-test-creation.repository';
import { LEARNING_MEDIA_STATE } from '../../domain/topics/learning-media.types';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
}
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error(
    'Learning media tests require the dedicated loopback learning_foundation_test database',
  );
}

describe('Learning media PostgreSQL adapter', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningMediaRepository;
  let topicCreationRepository: PrismaLearningTopicCreationRepository;
  let testCreationRepository: PrismaLearningTestCreationRepository;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningMediaRepository(prisma);
    topicCreationRepository = new PrismaLearningTopicCreationRepository(prisma);
    testCreationRepository = new PrismaLearningTestCreationRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  async function createUploadingAsset(uploaderUserId = ownerId): Promise<string> {
    const now = new Date();
    const id = randomUUID();
    await repository.createUploading({
      id,
      storageKey: `files/learning/${id}.png`,
      uploaderUserId,
      mimeType: 'image/png',
      byteSize: 12,
      width: 2,
      height: 2,
      createdAt: now,
      leaseExpiresAt: new Date(now.getTime() + 86_400_000),
    });
    return id;
  }

  it('should_mark_an_uploaded_asset_ready_and_limit_reads_to_its_owner', async () => {
    const assetId = await createUploadingAsset();

    await repository.markReady(assetId);

    await expect(repository.findReadableOwned({ assetId, actorUserId: ownerId })).resolves.toEqual({
      id: assetId,
      storageKey: `files/learning/${assetId}.png`,
      mimeType: 'image/png',
      byteSize: 12,
      width: 2,
      height: 2,
    });
    await expect(
      repository.findReadableOwned({ assetId, actorUserId: randomUUID() }),
    ).resolves.toBeNull();
  });

  it('should_allow_a_draft_owner_to_read_media_referenced_by_their_test_copy', async () => {
    const uploaderId = randomUUID();
    await prisma.user.create({ data: { id: uploaderId, email: `${uploaderId}@example.test` } });
    const test = await testCreationRepository.createOwnedTest({ actorUserId: ownerId });
    const assetId = await createUploadingAsset(uploaderId);
    await repository.markReady(assetId);
    await prisma.learningMediaUse.create({
      data: { assetId, testDraftId: test.testId },
    });

    await expect(repository.findReadableOwned({ assetId, actorUserId: ownerId })).resolves.toEqual({
      id: assetId,
      storageKey: `files/learning/${assetId}.png`,
      mimeType: 'image/png',
      byteSize: 12,
      width: 2,
      height: 2,
    });
    await expect(
      repository.findReadableOwned({ assetId, actorUserId: randomUUID() }),
    ).resolves.toBeNull();
  });

  it('should_hide_assets_claimed_for_deletion_and_reject_invalid_state_transitions', async () => {
    const assetId = await createUploadingAsset();
    await repository.markReady(assetId);
    await prisma.learningAsset.update({
      where: { id: assetId },
      data: { state: LEARNING_MEDIA_STATE.DELETING, deletionClaimedAt: new Date() },
    });

    await expect(
      repository.findReadableOwned({ assetId, actorUserId: ownerId }),
    ).resolves.toBeNull();
    await expect(repository.markReady(assetId)).rejects.toThrow(
      'Learning image upload state changed before completion',
    );
  });

  it('should_deny_owner_reads_when_the_only_topic_reference_is_restricted', async () => {
    const assetId = await createUploadingAsset();
    await repository.markReady(assetId);
    const { topicId } = await topicCreationRepository.createOwnedTopic({ actorUserId: ownerId });
    await prisma.learningMediaUse.create({ data: { assetId, topicDraftId: topicId } });
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Learning media access fixture' },
    });
    await prisma.learningTopicRestriction.create({
      data: { caseId: moderationCase.id, topicId },
    });

    await expect(
      repository.findReadableOwned({ assetId, actorUserId: ownerId }),
    ).resolves.toBeNull();
  });

  it('should_deny_uploader_reads_when_an_asset_is_referenced_by_a_restricted_test', async () => {
    const assetId = await createUploadingAsset();
    await repository.markReady(assetId);
    const test = await testCreationRepository.createOwnedTest({ actorUserId: ownerId });
    const lineage = await prisma.learningTest.findUniqueOrThrow({
      where: { id: test.testId },
      select: { lineageId: true },
    });
    await prisma.learningMediaUse.create({ data: { assetId, testDraftId: test.testId } });
    const moderationCase = await prisma.learningModerationCase.create({
      data: {
        scope: 'TEST',
        rootLineageId: lineage.lineageId,
        reason: 'Restricted Learning media access fixture',
      },
    });
    await prisma.learningTestRestriction.create({
      data: { caseId: moderationCase.id, lineageId: lineage.lineageId },
    });

    await expect(
      repository.findReadableOwned({ assetId, actorUserId: ownerId }),
    ).resolves.toBeNull();
  });

  it('should_deny_owner_reads_when_a_published_topic_version_reference_is_restricted', async () => {
    const assetId = await createUploadingAsset();
    await repository.markReady(assetId);
    const { topicId } = await topicCreationRepository.createOwnedTopic({ actorUserId: ownerId });
    const topicVersion = await prisma.learningTopicVersion.create({
      data: {
        topicId,
        versionNumber: 1,
        materials: { schemaVersion: 1, type: 'doc', content: [] },
      },
      select: { id: true },
    });
    await prisma.learningMediaUse.create({ data: { assetId, topicVersionId: topicVersion.id } });
    await expect(
      repository.findReadableOwned({ assetId, actorUserId: ownerId }),
    ).resolves.not.toBeNull();
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TOPIC', topicId, reason: 'Learning media version access fixture' },
    });
    await prisma.learningTopicRestriction.create({
      data: { caseId: moderationCase.id, topicId },
    });

    await expect(
      repository.findReadableOwned({ assetId, actorUserId: ownerId }),
    ).resolves.toBeNull();
  });

  it('should_allow_moderation_reads_only_for_media_in_the_requested_published_topic_version', async () => {
    const assetId = await createUploadingAsset();
    await repository.markReady(assetId);
    const { topicId } = await topicCreationRepository.createOwnedTopic({ actorUserId: ownerId });
    const version = await prisma.learningTopicVersion.create({
      data: {
        topicId,
        versionNumber: 1,
        title: 'Published topic',
        description: '',
        englishLevel: null,
        materials: { schemaVersion: 1, type: 'doc', content: [] },
      },
      select: { id: true },
    });
    await prisma.learningTopic.update({
      where: { id: topicId },
      data: { currentVersionId: version.id, visibility: 'PUBLIC' },
    });
    await prisma.learningMediaUse.create({ data: { assetId, topicVersionId: version.id } });

    await expect(
      repository.findReadableForModeration({ assetId, topicId, versionNumber: 1 }),
    ).resolves.toEqual({
      id: assetId,
      storageKey: `files/learning/${assetId}.png`,
      mimeType: 'image/png',
      byteSize: 12,
      width: 2,
      height: 2,
    });
    await expect(
      repository.findReadableForModeration({ assetId, topicId, versionNumber: 2 }),
    ).resolves.toBeNull();
    await expect(
      repository.findReadableForModeration({ assetId: randomUUID(), topicId, versionNumber: 1 }),
    ).resolves.toBeNull();
    await prisma.learningAsset.update({
      where: { id: assetId },
      data: { deletionClaimedAt: new Date(), state: 'DELETING' },
    });
    await expect(
      repository.findReadableForModeration({ assetId, topicId, versionNumber: 1 }),
    ).resolves.toBeNull();
  });
});
