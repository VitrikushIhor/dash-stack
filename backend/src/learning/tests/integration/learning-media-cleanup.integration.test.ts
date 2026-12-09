import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { PrismaLearningMediaCleanupRepository } from '../../infrastructure/persistence/prisma-learning-media-cleanup.repository';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/prisma-learning-topic-draft.repository';
import type { LearningTopicDraftContent } from '../../domain/topics/learning-topic-content.types';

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
    'Learning media cleanup tests require the dedicated loopback learning_foundation_test database',
  );
}

describe('Learning media cleanup PostgreSQL adapter', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaLearningMediaCleanupRepository;
  let topicCreation: PrismaLearningTopicCreationRepository;
  let topicDrafts: PrismaLearningTopicDraftRepository;
  let ownerId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaLearningMediaCleanupRepository(prisma);
    topicCreation = new PrismaLearningTopicCreationRepository(prisma);
    topicDrafts = new PrismaLearningTopicDraftRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });
  });

  afterEach(async () => {
    await prisma.learningMediaUse.deleteMany();
    await prisma.learningAsset.deleteMany();
    await prisma.learningTopicDraft.deleteMany();
    await prisma.learningTopic.deleteMany();
    await prisma.user.delete({ where: { id: ownerId } });
  });

  async function createAsset(
    input: {
      readonly state?: string;
      readonly leaseExpiresAt?: Date;
      readonly deletionClaimedAt?: Date | null;
    } = {},
  ): Promise<string> {
    const id = randomUUID();
    await prisma.learningAsset.create({
      data: {
        id,
        storageKey: `files/learning/${id}.webp`,
        uploaderUserId: ownerId,
        mimeType: 'image/webp',
        byteSize: 200n,
        width: 32,
        height: 32,
        state: input.state ?? 'READY',
        leaseExpiresAt: input.leaseExpiresAt ?? new Date('2026-12-04T00:00:00.000Z'),
        deletionClaimedAt: input.deletionClaimedAt ?? null,
      },
    });
    return id;
  }

  it('should_claim_only_expired_assets_without_any_media_references', async () => {
    const expiredAssetId = await createAsset();
    const referencedAssetId = await createAsset();
    const unexpiredAssetId = await createAsset({
      leaseExpiresAt: new Date('2026-12-06T00:00:00.000Z'),
    });
    const topic = await topicCreation.createOwnedTopic({ actorUserId: ownerId });
    await prisma.learningMediaUse.create({
      data: { assetId: referencedAssetId, topicDraftId: topic.topicId },
    });

    const claimed = await repository.claimExpiredUnreferenced(
      new Date('2026-12-05T12:00:00.000Z'),
      new Date('2026-12-05T12:00:00.000Z'),
      10,
    );

    expect(claimed.map((asset) => asset.id)).toEqual([expiredAssetId]);
    expect(
      await prisma.learningAsset.findMany({
        where: { id: { in: [expiredAssetId, referencedAssetId, unexpiredAssetId] } },
        select: { id: true, state: true, deletionClaimedAt: true },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: expiredAssetId, state: 'DELETING' }),
        expect.objectContaining({ id: referencedAssetId, state: 'READY', deletionClaimedAt: null }),
        expect.objectContaining({ id: unexpiredAssetId, state: 'READY', deletionClaimedAt: null }),
      ]),
    );
  });

  it('should_not_reclaim_an_asset_until_its_cleanup_claim_lease_expires', async () => {
    const assetId = await createAsset();
    const initialTime = new Date('2026-12-05T12:00:00.000Z');

    await expect(
      repository.claimExpiredUnreferenced(initialTime, initialTime, 10),
    ).resolves.toHaveLength(1);
    await expect(
      repository.claimExpiredUnreferenced(
        initialTime,
        new Date(initialTime.getTime() + 60 * 60 * 1000 - 1),
        10,
      ),
    ).resolves.toHaveLength(0);
    await expect(
      repository.claimExpiredUnreferenced(
        initialTime,
        new Date(initialTime.getTime() + 60 * 60 * 1000),
        10,
      ),
    ).resolves.toMatchObject([{ id: assetId, storageKey: `files/learning/${assetId}.webp` }]);
  });

  it('should_claim_unreferenced_failed_uploads_only_after_the_upload_lease_expires', async () => {
    const uploadLeaseExpiresAt = new Date('2026-12-05T13:00:00.000Z');
    const assetId = await createAsset({
      state: 'FAILED',
      leaseExpiresAt: uploadLeaseExpiresAt,
      deletionClaimedAt: new Date('2026-12-05T12:00:00.000Z'),
    });

    await expect(
      repository.claimExpiredUnreferenced(
        new Date(uploadLeaseExpiresAt.getTime() - 1),
        new Date('2026-12-05T12:59:59.000Z'),
        10,
      ),
    ).resolves.toHaveLength(0);
    await expect(
      repository.claimExpiredUnreferenced(uploadLeaseExpiresAt, uploadLeaseExpiresAt, 10),
    ).resolves.toMatchObject([{ id: assetId, storageKey: `files/learning/${assetId}.webp` }]);
    await expect(
      prisma.learningAsset.findUniqueOrThrow({ where: { id: assetId } }),
    ).resolves.toMatchObject({ state: 'DELETING' });
  });

  it('should_reserve_a_bounded_share_of_the_cleanup_batch_for_stale_claim_retries', async () => {
    const staleClaimIds = await Promise.all(
      Array.from({ length: 5 }, () =>
        createAsset({
          state: 'DELETING',
          deletionClaimedAt: new Date('2026-12-05T10:00:00.000Z'),
        }),
      ),
    );
    await Promise.all(Array.from({ length: 10 }, () => createAsset()));

    const claimed = await repository.claimExpiredUnreferenced(
      new Date('2026-12-05T12:00:00.000Z'),
      new Date('2026-12-05T12:00:00.000Z'),
      10,
    );

    expect(claimed).toHaveLength(10);
    expect(claimed.filter((asset) => staleClaimIds.includes(asset.id))).toHaveLength(2);
  });

  it('should_retry_one_stale_claim_in_a_single_item_batch_and_use_fresh_capacity_when_none_are_stale', async () => {
    const staleAssetId = await createAsset({
      state: 'DELETING',
      deletionClaimedAt: new Date('2026-12-05T10:00:00.000Z'),
    });
    const claimedAt = new Date('2026-12-05T12:00:00.000Z');

    await expect(
      repository.claimExpiredUnreferenced(claimedAt, claimedAt, 1),
    ).resolves.toMatchObject([{ id: staleAssetId }]);

    const freshAssetId = await createAsset();
    await expect(
      repository.claimExpiredUnreferenced(claimedAt, claimedAt, 1),
    ).resolves.toMatchObject([{ id: freshAssetId }]);
  });

  it('should_delete_only_a_claimed_asset_that_still_has_no_references', async () => {
    const claimedAt = new Date('2026-12-05T12:00:00.000Z');
    const assetId = await createAsset({ state: 'DELETING', deletionClaimedAt: claimedAt });

    await repository.deleteClaimed(assetId, claimedAt);

    await expect(prisma.learningAsset.findUnique({ where: { id: assetId } })).resolves.toBeNull();
  });

  it('should_preserve_a_claimed_asset_if_a_media_use_exists', async () => {
    const claimedAt = new Date('2026-12-05T12:00:00.000Z');
    const assetId = await createAsset({ state: 'DELETING', deletionClaimedAt: claimedAt });
    const topic = await topicCreation.createOwnedTopic({ actorUserId: ownerId });
    await prisma.learningMediaUse.create({
      data: { assetId, topicDraftId: topic.topicId },
    });

    await expect(repository.deleteClaimed(assetId, claimedAt)).rejects.toThrow(
      'Learning media cleanup claim is no longer valid',
    );
    await expect(
      prisma.learningAsset.findUnique({ where: { id: assetId } }),
    ).resolves.not.toBeNull();
  });

  it('should_not_finalize_a_claim_that_another_worker_has_reclaimed', async () => {
    const assetId = await createAsset({
      state: 'DELETING',
      deletionClaimedAt: new Date('2026-12-05T10:00:00.000Z'),
    });
    const reclaimedAt = new Date('2026-12-05T12:00:00.000Z');
    await prisma.learningAsset.update({
      where: { id: assetId },
      data: { deletionClaimedAt: reclaimedAt },
    });

    await expect(
      repository.deleteClaimed(assetId, new Date('2026-12-05T10:00:00.000Z')),
    ).rejects.toThrow('Learning media cleanup claim is no longer valid');
    await expect(
      prisma.learningAsset.findUnique({ where: { id: assetId } }),
    ).resolves.not.toBeNull();
  });

  it('should_reject_topic_draft_attachment_after_cleanup_claims_the_asset', async () => {
    const topic = await topicCreation.createOwnedTopic({ actorUserId: ownerId });
    const assetId = await createAsset();
    const claimedAt = new Date('2026-12-05T12:00:00.000Z');
    await repository.claimExpiredUnreferenced(claimedAt, claimedAt, 10);
    const content: LearningTopicDraftContent = {
      schemaVersion: 1,
      title: 'Future forms',
      description: '',
      englishLevel: null,
      materials: {
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId, caption: 'Timeline' }],
      },
    };

    await expect(
      topicDrafts.saveOwnedDraft({
        topicId: topic.topicId,
        actorUserId: ownerId,
        expectedRevision: 0,
        content,
      }),
    ).rejects.toThrow('Learning image is invalid or unavailable');
    await expect(prisma.learningMediaUse.count({ where: { assetId } })).resolves.toBe(0);
  });

  it('should_not_claim_media_after_a_topic_draft_saves_a_reference', async () => {
    const topic = await topicCreation.createOwnedTopic({ actorUserId: ownerId });
    const assetId = await createAsset();
    const content: LearningTopicDraftContent = {
      schemaVersion: 1,
      title: 'Future forms',
      description: '',
      englishLevel: null,
      materials: {
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'figure', assetId, caption: 'Timeline' }],
      },
    };
    await topicDrafts.saveOwnedDraft({
      topicId: topic.topicId,
      actorUserId: ownerId,
      expectedRevision: 0,
      content,
    });

    await expect(
      repository.claimExpiredUnreferenced(
        new Date('2026-12-05T12:00:00.000Z'),
        new Date('2026-12-05T12:00:00.000Z'),
        10,
      ),
    ).resolves.toHaveLength(0);
    await expect(prisma.learningMediaUse.count({ where: { assetId } })).resolves.toBe(1);
  });

  it('should_skip_a_locked_asset_then_exclude_its_committed_media_reference', async () => {
    const assetId = await createAsset();
    const topic = await topicCreation.createOwnedTopic({ actorUserId: ownerId });
    let signalAssetLock: () => void = () => undefined;
    let releaseWriter: () => void = () => undefined;
    const assetLockAcquired = new Promise<void>((resolve) => {
      signalAssetLock = resolve;
    });
    const writerMayCommit = new Promise<void>((resolve) => {
      releaseWriter = resolve;
    });
    const writer = prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id"
        FROM "learning_media_assets"
        WHERE "id" = ${assetId}
        FOR UPDATE
      `;
      const readyAsset = await tx.learningAsset.findFirst({
        where: { id: assetId, state: 'READY', deletionClaimedAt: null },
        select: { id: true },
      });
      expect(readyAsset).not.toBeNull();
      signalAssetLock();
      await writerMayCommit;
      await tx.learningMediaUse.create({
        data: { assetId, topicDraftId: topic.topicId },
      });
    });
    const claimedAt = new Date('2026-12-05T12:00:00.000Z');
    await assetLockAcquired;

    await expect(
      repository.claimExpiredUnreferenced(claimedAt, claimedAt, 10),
    ).resolves.toHaveLength(0);
    releaseWriter();
    await writer;
    await expect(
      repository.claimExpiredUnreferenced(claimedAt, claimedAt, 10),
    ).resolves.toHaveLength(0);
  });
});
