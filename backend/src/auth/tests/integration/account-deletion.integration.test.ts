import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import { ConflictException } from '../../../common/exceptions/domain.exception';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { PrismaAuthSessionRepository } from '../../infrastructure/persistence/prisma-auth-session.repository';
import { PrismaAccountDeletionRepository } from '../../infrastructure/persistence/prisma-account-deletion.repository';
import { PrismaUserRepository } from '../../infrastructure/persistence/prisma-user.repository';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('LEARNING_TEST_DATABASE_URL is required');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error('Account deletion tests require the dedicated loopback Learning test database');
}

describe('Account deletion PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let repository: PrismaAccountDeletionRepository;
  let sessions: PrismaAuthSessionRepository;
  let users: PrismaUserRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    repository = new PrismaAccountDeletionRepository(prisma);
    sessions = new PrismaAuthSessionRepository(prisma);
    users = new PrismaUserRepository(prisma);
  }, 60_000);

  afterAll(async () => database?.close());

  async function createAccount(email: string) {
    return prisma.user.create({
      data: {
        id: randomUUID(),
        email,
        password: 'hashed-password',
        emailVerified: new Date(),
        firstName: 'Learning',
        lastName: 'Owner',
        avatar: 'https://example.test/avatar.png',
        bio: 'private profile',
        urls: ['https://example.test/profile'],
      },
    });
  }

  it('should_anonymize_the_account_revoke_access_and_preserve_learning_lineage', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    const administrator = await createAccount(`${randomUUID()}@example.test`);
    const organization = await prisma.organization.create({
      data: { name: 'Retained organization', slug: randomUUID() },
    });
    const membership = await prisma.membership.create({
      data: { userId: account.id, orgId: organization.id },
    });
    await prisma.platformRoleAssignment.createMany({
      data: [
        { userId: account.id, role: 'PLATFORM_ADMIN' },
        { userId: administrator.id, role: 'PLATFORM_ADMIN' },
      ],
    });
    await prisma.account.create({
      data: {
        userId: account.id,
        provider: 'google',
        providerAccountId: randomUUID(),
        accessToken: 'provider-secret',
      },
    });
    await prisma.authSession.create({
      data: {
        userId: account.id,
        credentialHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.verificationToken.create({
      data: {
        email: account.email,
        token: randomUUID(),
        type: 'PASSWORD_RESET',
        expires: new Date(Date.now() + 60_000),
      },
    });

    const testId = randomUUID();
    const versionId = randomUUID();
    const openingId = randomUUID();
    const topicId = randomUUID();
    const independentTestId = randomUUID();
    const assetId = randomUUID();
    const assetStorageKey = `files/learning/${assetId}.png`;
    const uploadingAssetId = randomUUID();
    await prisma.learningLineage.create({ data: { id: testId, rootId: testId } });
    await prisma.learningLineage.create({
      data: { id: independentTestId, rootId: independentTestId },
    });
    await prisma.learningTest.create({
      data: { id: testId, ownerUserId: account.id, lineageId: testId, visibility: 'PUBLIC' },
    });
    await prisma.learningTopic.create({
      data: { id: topicId, ownerUserId: account.id, visibility: 'PUBLIC' },
    });
    await prisma.learningAsset.create({
      data: {
        id: assetId,
        storageKey: assetStorageKey,
        uploaderUserId: account.id,
        mimeType: 'image/png',
        byteSize: 10,
        width: 1,
        height: 1,
        state: 'READY',
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.learningAsset.create({
      data: {
        id: uploadingAssetId,
        storageKey: `files/learning/${uploadingAssetId}.png`,
        uploaderUserId: account.id,
        mimeType: 'image/png',
        byteSize: 10,
        width: 1,
        height: 1,
        state: 'UPLOADING',
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.learningTest.create({
      data: {
        id: independentTestId,
        ownerUserId: administrator.id,
        lineageId: independentTestId,
        topicId,
        visibility: 'PUBLIC',
      },
    });
    await prisma.learningTestVersion.create({
      data: {
        id: versionId,
        testId,
        versionNumber: 1,
        scoringVersion: 1,
        maxPoints: 1,
      },
    });
    await prisma.learningTestDraft.create({ data: { testId } });
    await prisma.learningTestDraft.create({ data: { testId: independentTestId } });
    await prisma.learningTopicDraft.create({ data: { topicId, materials: {} } });
    await prisma.learningMediaUse.createMany({
      data: [
        { assetId, testDraftId: testId },
        { assetId, testDraftId: independentTestId },
        { assetId, testVersionId: versionId },
        { assetId, topicDraftId: topicId },
      ],
    });
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId,
        testVersionId: versionId,
        userId: account.id,
        principalKind: 'USER',
        principalKey: `user:${account.id}`,
        presentationSeed: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.learningReceipt.create({
      data: {
        principalKey: `user:${account.id}`,
        operationName: 'SAVE_DRAFT',
        operationId: randomUUID(),
        payloadHash: 'payload-hash',
        outcome: { profileData: 'must be removed' },
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const attempt = await prisma.learningAttempt.create({
      data: {
        openingId,
        testId,
        testVersionId: versionId,
        userId: account.id,
        principalKind: 'USER',
        principalKey: `user:${account.id}`,
        answers: [{ questionId: 'question', value: 'learner answer' }],
        presentation: { prompt: 'Learner prompt' },
        result: { score: 1 },
        expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      },
    });

    await repository.deleteAccount(account.id);

    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: account.id } }),
    ).resolves.toMatchObject({
      email: `deleted+${account.id}@account.invalid`,
      password: null,
      emailVerified: null,
      firstName: null,
      lastName: null,
      avatar: null,
      bio: null,
      urls: [],
      deletedAt: expect.any(Date),
    });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: testId } }),
    ).resolves.toMatchObject({
      ownerUserId: account.id,
      deletedAt: expect.any(Date),
      accessRevision: 1,
    });
    await expect(
      prisma.learningTopic.findUniqueOrThrow({ where: { id: topicId } }),
    ).resolves.toMatchObject({
      ownerUserId: account.id,
      deletedAt: expect.any(Date),
    });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: independentTestId } }),
    ).resolves.toMatchObject({
      ownerUserId: administrator.id,
      topicId: null,
      visibility: 'PRIVATE',
      deletedAt: null,
      accessRevision: 1,
    });
    await expect(
      prisma.learningOpening.findUniqueOrThrow({ where: { id: openingId } }),
    ).resolves.toMatchObject({
      userId: account.id,
      revokedAt: expect.any(Date),
    });
    await expect(
      prisma.learningAsset.findUniqueOrThrow({ where: { id: assetId } }),
    ).resolves.toMatchObject({
      uploaderUserId: null,
      state: 'READY',
    });
    await expect(
      prisma.learningAsset.findUniqueOrThrow({ where: { id: uploadingAssetId } }),
    ).resolves.toMatchObject({
      uploaderUserId: null,
      state: 'FAILED',
      deletionClaimedAt: expect.any(Date),
    });
    const retainedMediaUses = await prisma.learningMediaUse.findMany({
      where: { assetId },
      select: { testDraftId: true, testVersionId: true, topicDraftId: true },
    });
    expect(retainedMediaUses).toHaveLength(2);
    expect(retainedMediaUses).toEqual(
      expect.arrayContaining([
        { testDraftId: null, testVersionId: versionId, topicDraftId: null },
        { testDraftId: independentTestId, testVersionId: null, topicDraftId: null },
      ]),
    );
    await expect(
      prisma.learningReceipt.count({ where: { principalKey: `user:${account.id}` } }),
    ).resolves.toBe(0);
    await expect(
      prisma.learningAttempt.findUniqueOrThrow({ where: { id: attempt.id } }),
    ).resolves.toMatchObject({
      userId: account.id,
      erasedAt: expect.any(Date),
      answers: [{ questionId: 'question', value: 'learner answer' }],
    });
    await expect(
      prisma.learningAttempt.findMany({ where: { userId: account.id, erasedAt: null } }),
    ).resolves.toHaveLength(0);
    await expect(prisma.account.count({ where: { userId: account.id } })).resolves.toBe(0);
    await expect(prisma.authSession.count({ where: { userId: account.id } })).resolves.toBe(0);
    await expect(prisma.verificationToken.count({ where: { email: account.email } })).resolves.toBe(
      0,
    );
    await expect(
      prisma.membership.findUnique({ where: { id: membership.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.organization.findUnique({ where: { id: organization.id } }),
    ).resolves.not.toBeNull();
    await expect(
      prisma.platformRoleAssignment.findUnique({ where: { userId: account.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.user.findUnique({ where: { id: administrator.id } }),
    ).resolves.not.toBeNull();
    await expect(users.findById(account.id)).resolves.toBeNull();
    await expect(
      sessions.create({
        userId: account.id,
        credentialHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toThrow();
  });

  it('should_preserve_the_last_platform_administrator_account', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    await prisma.platformRoleAssignment.create({
      data: { userId: account.id, role: 'PLATFORM_ADMIN' },
    });

    await expect(repository.deleteAccount(account.id)).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: account.id } }),
    ).resolves.toMatchObject({
      email: account.email,
      deletedAt: null,
    });
  });
});
