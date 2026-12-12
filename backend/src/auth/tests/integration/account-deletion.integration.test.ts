import { createHash, randomUUID } from 'node:crypto';
import { OrgRole } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  UnauthorizedException,
} from '../../../common/exceptions/domain.exception';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { PrismaAuthSessionRepository } from '../../infrastructure/persistence/prisma-auth-session.repository';
import { PrismaAccountDeletionRepository } from '../../infrastructure/persistence/prisma-account-deletion.repository';
import { PrismaOrganizationRepository } from '../../../organization/infrastructure/persistence/prisma-organization.repository';
import { PrismaInvitationRepository } from '../../../invitation/infrastructure/persistence/prisma-invitation.repository';
import { PrismaUserRepository } from '../../infrastructure/persistence/prisma-user.repository';
import { LEARNING_OPERATION_PRINCIPAL_KIND } from '../../../learning/application/ports/learning-operation-ticket.port';
import { LEARNING_TEST_VISIBILITY } from '../../../learning/domain/enums/learning-test-visibility';
import { LEARNING_PLATFORM_ROLE } from '../../../learning/domain/platform/learning-platform-role';
import { LEARNING_MEDIA_STATE } from '../../../learning/domain/topics/learning-media.types';
import { createLearningPrincipalKey } from '../../../learning/infrastructure/security/learning-opening-identity';
import { MATCH_MIN_CARDS } from '../../../vocab/domain/entities/match-session.entity';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('LEARNING_TEST_DATABASE_URL is required');
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error('Account deletion tests require the dedicated loopback Learning test database');
}

const HOUR_MS = 60 * 60 * 1000;
const OPENING_LIFETIME_MS = 24 * HOUR_MS;
const ATTEMPT_LIFETIME_MS = 3 * 24 * HOUR_MS;
const RECEIPT_LIFETIME_MS = 12 * HOUR_MS;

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
    const principalKey = createLearningPrincipalKey(
      LEARNING_OPERATION_PRINCIPAL_KIND.USER,
      account.id,
    );
    const administrator = await createAccount(`${randomUUID()}@example.test`);
    const organization = await prisma.organization.create({
      data: { name: 'Retained organization', slug: randomUUID() },
    });
    const membership = await prisma.membership.create({
      data: { userId: account.id, orgId: organization.id },
    });
    await prisma.platformRoleAssignment.createMany({
      data: [
        { userId: account.id, role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN },
        { userId: administrator.id, role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN },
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
        credentialHash: createHash('sha256').update(randomUUID()).digest('hex'),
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
    const topicTestId = randomUUID();
    const independentTestId = randomUUID();
    const assetId = randomUUID();
    const assetStorageKey = `files/learning/${assetId}.png`;
    const uploadingAssetId = randomUUID();
    await prisma.learningLineage.create({ data: { id: testId, rootId: testId } });
    await prisma.learningLineage.create({
      data: { id: independentTestId, rootId: independentTestId },
    });
    await prisma.learningLineage.create({ data: { id: topicTestId, rootId: topicTestId } });
    await prisma.learningTest.create({
      data: {
        id: testId,
        ownerUserId: account.id,
        lineageId: testId,
        visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      },
    });
    await prisma.learningTopic.create({
      data: { id: topicId, ownerUserId: account.id, visibility: LEARNING_TEST_VISIBILITY.PUBLIC },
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
        state: LEARNING_MEDIA_STATE.READY,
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
        state: LEARNING_MEDIA_STATE.UPLOADING,
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.learningTest.createMany({
      data: [
        { id: topicTestId, ownerUserId: account.id, lineageId: topicTestId, topicId },
        {
          id: independentTestId,
          ownerUserId: administrator.id,
          lineageId: independentTestId,
          visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
        },
      ],
    });
    await prisma.learningTopicDraft.create({ data: { topicId, materials: [] } });
    await prisma.learningTopicDraftExercise.create({
      data: { topicId, testId: topicTestId, position: 0 },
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
    await prisma.learningMediaUse.createMany({
      data: [
        { assetId, testDraftId: testId },
        { assetId, testDraftId: independentTestId },
        { assetId, testVersionId: versionId },
        { assetId, topicDraftId: topicId },
      ],
    });
    const openedAt = new Date();
    await prisma.learningOpening.create({
      data: {
        id: openingId,
        testId,
        testVersionId: versionId,
        userId: account.id,
        principalKind: LEARNING_OPERATION_PRINCIPAL_KIND.USER,
        principalKey,
        presentationSeed: randomUUID(),
        createdAt: openedAt,
        expiresAt: new Date(openedAt.getTime() + OPENING_LIFETIME_MS),
      },
    });
    await prisma.learningReceipt.create({
      data: {
        principalKey,
        operationName: 'SAVE_DRAFT',
        operationId: randomUUID(),
        payloadHash: 'payload-hash',
        outcome: { profileData: 'must be removed' },
        createdAt: openedAt,
        expiresAt: new Date(openedAt.getTime() + RECEIPT_LIFETIME_MS),
      },
    });
    const attempt = await prisma.learningAttempt.create({
      data: {
        openingId,
        testId,
        testVersionId: versionId,
        userId: account.id,
        principalKind: LEARNING_OPERATION_PRINCIPAL_KIND.USER,
        principalKey,
        answers: [{ questionId: 'question', value: 'learner answer' }],
        presentation: { prompt: 'Learner prompt' },
        result: { score: 1 },
        submittedAt: openedAt,
        expiresAt: new Date(openedAt.getTime() + ATTEMPT_LIFETIME_MS),
      },
    });

    await repository.deleteAccount(account.id);

    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: account.id } }),
    ).resolves.toMatchObject({
      email: expect.stringMatching(/^deleted\+[0-9a-f-]{36}@account\.invalid$/),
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
      prisma.learningTest.findUniqueOrThrow({ where: { id: topicTestId } }),
    ).resolves.toMatchObject({
      ownerUserId: account.id,
      topicId: null,
      visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
      deletedAt: expect.any(Date),
    });
    await expect(
      prisma.learningTest.findUniqueOrThrow({ where: { id: independentTestId } }),
    ).resolves.toMatchObject({
      ownerUserId: administrator.id,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      deletedAt: null,
      accessRevision: 0,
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
      state: LEARNING_MEDIA_STATE.READY,
    });
    await expect(
      prisma.learningAsset.findUniqueOrThrow({ where: { id: uploadingAssetId } }),
    ).resolves.toMatchObject({
      uploaderUserId: null,
      state: LEARNING_MEDIA_STATE.UPLOADING,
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
    await expect(prisma.learningReceipt.count({ where: { principalKey } })).resolves.toBe(0);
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
    await expect(prisma.learningTopicDraftExercise.count({ where: { topicId } })).resolves.toBe(0);
    await expect(
      prisma.user.findUnique({ where: { id: administrator.id } }),
    ).resolves.not.toBeNull();
    await expect(users.findById(account.id)).resolves.toBeNull();
    await expect(
      sessions.create({
        userId: account.id,
        credentialHash: createHash('sha256').update(randomUUID()).digest('hex'),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('should_preserve_the_last_platform_administrator_account', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    await prisma.platformRoleAssignment.deleteMany({
      where: { role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN },
    });
    await prisma.platformRoleAssignment.create({
      data: { userId: account.id, role: LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN },
    });

    await expect(repository.deleteAccount(account.id)).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: account.id } }),
    ).resolves.toMatchObject({
      email: account.email,
      deletedAt: null,
    });
  });

  it('should_reject_deleting_the_sole_owner_of_an_organization', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    const member = await createAccount(`${randomUUID()}@example.test`);
    const organization = await prisma.organization.create({
      data: { name: 'Solely owned organization', slug: randomUUID() },
    });
    await prisma.membership.createMany({
      data: [
        { userId: account.id, orgId: organization.id, role: OrgRole.OWNER },
        { userId: member.id, orgId: organization.id, role: OrgRole.ADMIN },
      ],
    });

    await expect(repository.deleteAccount(account.id)).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: account.id } }),
    ).resolves.toMatchObject({ email: account.email, deletedAt: null });
    await expect(
      prisma.membership.count({ where: { orgId: organization.id, role: OrgRole.OWNER } }),
    ).resolves.toBe(1);
  });

  it('should_delete_an_organization_co_owner_and_keep_the_other_owner', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    const coOwner = await createAccount(`${randomUUID()}@example.test`);
    const organization = await prisma.organization.create({
      data: { name: 'Co-owned organization', slug: randomUUID() },
    });
    await prisma.membership.createMany({
      data: [
        { userId: account.id, orgId: organization.id, role: OrgRole.OWNER },
        { userId: coOwner.id, orgId: organization.id, role: OrgRole.OWNER },
      ],
    });

    await repository.deleteAccount(account.id);

    await expect(
      prisma.membership.findMany({ where: { orgId: organization.id }, select: { userId: true } }),
    ).resolves.toEqual([{ userId: coOwner.id }]);
  });

  it('should_erase_vocab_data_and_personal_files_but_keep_forks_and_task_files', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    const learner = await createAccount(`${randomUUID()}@example.test`);
    const ownDeck = await prisma.deck.create({
      data: {
        ownerUserId: account.id,
        title: 'Own deck',
        flashcards: { create: { term: 'own', definition: 'card', position: 0 } },
      },
      include: { flashcards: true },
    });
    const otherDeck = await prisma.deck.create({
      data: {
        ownerUserId: learner.id,
        title: 'Other deck',
        flashcards: { create: { term: 'other', definition: 'card', position: 0 } },
      },
      include: { flashcards: true },
    });
    const fork = await prisma.deck.create({
      data: { ownerUserId: learner.id, title: 'Fork', forkedFromDeckId: ownDeck.id },
    });
    await prisma.vocabProgress.createMany({
      data: [
        { userId: account.id, deckId: otherDeck.id, flashcardId: otherDeck.flashcards[0].id },
        { userId: learner.id, deckId: ownDeck.id, flashcardId: ownDeck.flashcards[0].id },
      ],
    });
    await prisma.deckLeaderboard.create({
      data: {
        deckId: otherDeck.id,
        userId: account.id,
        durationMs: 1_000,
        cardCount: MATCH_MIN_CARDS,
      },
    });
    const organization = await prisma.organization.create({
      data: { name: 'File organization', slug: randomUUID() },
    });
    const task = await prisma.task.create({
      data: { title: 'Shared task', organizationId: organization.id },
    });
    const personalFile = await prisma.storedFile.create({
      data: {
        key: randomUUID(),
        ownerUserId: account.id,
        kind: 'IMAGE',
        size: 1,
        mimeType: 'image/png',
      },
    });
    const taskFile = await prisma.storedFile.create({
      data: {
        key: randomUUID(),
        ownerUserId: account.id,
        taskId: task.id,
        kind: 'ATTACHMENT',
        size: 1,
        mimeType: 'application/pdf',
      },
    });

    await repository.deleteAccount(account.id);

    await expect(prisma.deck.count({ where: { ownerUserId: account.id } })).resolves.toBe(0);
    await expect(prisma.vocabProgress.count({ where: { userId: account.id } })).resolves.toBe(0);
    await expect(prisma.vocabProgress.count({ where: { deckId: ownDeck.id } })).resolves.toBe(0);
    await expect(prisma.deckLeaderboard.count({ where: { userId: account.id } })).resolves.toBe(0);
    await expect(prisma.deck.findUniqueOrThrow({ where: { id: fork.id } })).resolves.toMatchObject({
      forkedFromDeckId: null,
    });
    await expect(prisma.deck.count({ where: { id: otherDeck.id } })).resolves.toBe(1);
    await expect(
      prisma.storedFile.findUniqueOrThrow({ where: { id: personalFile.id } }),
    ).resolves.toMatchObject({ deletionPendingAt: expect.any(Date) });
    await expect(
      prisma.storedFile.findUniqueOrThrow({ where: { id: taskFile.id } }),
    ).resolves.toMatchObject({ deletionPendingAt: null });
  });

  it('should_leave_one_owner_when_both_co_owners_delete_concurrently', async () => {
    const first = await createAccount(`${randomUUID()}@example.test`);
    const second = await createAccount(`${randomUUID()}@example.test`);
    const organization = await prisma.organization.create({
      data: { name: 'Raced organization', slug: randomUUID() },
    });
    await prisma.membership.createMany({
      data: [
        { userId: first.id, orgId: organization.id, role: OrgRole.OWNER },
        { userId: second.id, orgId: organization.id, role: OrgRole.OWNER },
      ],
    });

    const outcomes = await Promise.allSettled([
      repository.deleteAccount(first.id),
      repository.deleteAccount(second.id),
    ]);

    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    await expect(
      prisma.membership.count({ where: { orgId: organization.id, role: OrgRole.OWNER } }),
    ).resolves.toBe(1);
  });

  it('should_reject_new_organization_memberships_for_a_deleted_account', async () => {
    const account = await createAccount(`${randomUUID()}@example.test`);
    const owner = await createAccount(`${randomUUID()}@example.test`);
    const organization = await prisma.organization.create({
      data: { name: 'Inviting organization', slug: randomUUID() },
    });
    const invitation = await prisma.invitation.create({
      data: {
        email: account.email,
        orgId: organization.id,
        role: OrgRole.MEMBER,
        invitedBy: owner.id,
        expiresAt: new Date(Date.now() + OPENING_LIFETIME_MS),
      },
    });
    await repository.deleteAccount(account.id);

    await expect(
      new PrismaOrganizationRepository(prisma).create(account.id, randomUUID(), {
        name: 'Orphaned organization',
        description: null,
        logo: null,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      new PrismaInvitationRepository(prisma).accept(
        invitation.id,
        account.id,
        account.email,
        organization.id,
        OrgRole.MEMBER,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(prisma.membership.count({ where: { userId: account.id } })).resolves.toBe(0);
  });
});
