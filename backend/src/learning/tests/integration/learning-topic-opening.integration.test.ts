import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { PrismaLearningTopicCreationRepository } from '../../infrastructure/persistence/prisma-learning-topic-creation.repository';
import { PrismaLearningTopicDraftRepository } from '../../infrastructure/persistence/prisma-learning-topic-draft.repository';
import { PrismaLearningTopicPublicationRepository } from '../../infrastructure/persistence/prisma-learning-topic-publication.repository';
import { PrismaLearningTopicVisibilityRepository } from '../../infrastructure/persistence/prisma-learning-topic-visibility.repository';
import { PrismaLearningTopicOpeningRepository } from '../../infrastructure/persistence/prisma-learning-topic-opening.repository';
import { LearningOperationTicketService } from '../../infrastructure/security/learning-operation-ticket.service';
import { IssueLearningTopicOpeningTicketUseCase } from '../../application/use-cases/issue-learning-topic-opening-ticket.use-case';
import { OpenLearningTopicUseCase } from '../../application/use-cases/open-learning-topic.use-case';
import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';

const databaseUrl = requireLearningTestDatabaseUrl('Topic opening');

const topicContent = {
  schemaVersion: 1,
  title: 'Future forms',
  description: 'Learn and practise future forms.',
  englishLevel: 'B1',
  materials: {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'heading', level: 2, content: [{ type: 'text', text: 'Predictions' }] }],
  },
} as const;

describe('Learning topic opening PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let ownerId: string;
  let topicId: string;
  let tickets: LearningOperationTicketService;
  let issueOpeningTicket: IssueLearningTopicOpeningTicketUseCase;
  let openTopic: OpenLearningTopicUseCase;
  let visibility: PrismaLearningTopicVisibilityRepository;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    tickets = new LearningOperationTicketService(
      new ConfigService({
        learning: {
          operationSigningKeys: JSON.stringify({ v1: Buffer.alloc(32, 42).toString('base64') }),
          operationActiveKeyVersion: 'v1',
        },
      }),
    );
    const openingRepository = new PrismaLearningTopicOpeningRepository(prisma);
    issueOpeningTicket = new IssueLearningTopicOpeningTicketUseCase(tickets);
    openTopic = new OpenLearningTopicUseCase(tickets, openingRepository);
    visibility = new PrismaLearningTopicVisibilityRepository(prisma);
  }, 60_000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    ownerId = randomUUID();
    await prisma.user.create({ data: { id: ownerId, email: `${ownerId}@example.test` } });

    const created = await new PrismaLearningTopicCreationRepository(prisma).createOwnedTopic({
      actorUserId: ownerId,
    });
    topicId = created.topicId;
    const saved = await new PrismaLearningTopicDraftRepository(prisma).saveOwnedDraft({
      topicId,
      actorUserId: ownerId,
      expectedRevision: created.revision,
      content: topicContent,
    });
    await new PrismaLearningTopicPublicationRepository(prisma).publishOwnedTopic({
      topicId,
      actorUserId: ownerId,
      expectedRevision: saved.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TOPIC', topicId, revision: saved.revision },
        ownerId,
      ),
    });
    await visibility.changeOwnedTopicVisibility({
      topicId,
      actorUserId: ownerId,
      visibility: 'PUBLIC',
      expectedAccessRevision: 0,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TOPIC_VISIBILITY', topicId, revision: 0, visibility: 'PUBLIC' },
        ownerId,
      ),
    });
  });

  it('should_return_the_same_published_snapshot_and_count_only_once_on_ticket_retry', async () => {
    const { ticket } = issueOpeningTicket.execute({ topicId });

    const first = await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });
    const retry = await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });

    expect(retry).toEqual(first);
    expect(first).toMatchObject({
      topicId,
      versionNumber: 1,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        englishLevel: 'B1',
        materials: topicContent.materials,
        exercises: [],
      },
    });
    await expect(
      prisma.learningTopic
        .findUniqueOrThrow({ where: { id: topicId } })
        .then((topic) => topic.pageOpenCount),
    ).resolves.toBe(1n);
  });

  it('should_not_count_owner_preview_or_prefetch', async () => {
    const ownerTicket = issueOpeningTicket.execute({ topicId, actorUserId: ownerId }).ticket;
    const prefetchTicket = issueOpeningTicket.execute({ topicId }).ticket;

    await openTopic.execute({
      topicId,
      ticket: ownerTicket,
      actorUserId: ownerId,
      excludeFromViewCount: false,
    });
    await openTopic.execute({ topicId, ticket: prefetchTicket, excludeFromViewCount: true });

    await expect(
      prisma.learningTopic
        .findUniqueOrThrow({ where: { id: topicId } })
        .then((topic) => topic.pageOpenCount),
    ).resolves.toBe(0n);
  });

  it('should_deny_a_guest_ticket_after_topic_visibility_is_revoked', async () => {
    const { ticket } = issueOpeningTicket.execute({ topicId });
    await openTopic.execute({ topicId, ticket, excludeFromViewCount: false });
    await visibility.changeOwnedTopicVisibility({
      topicId,
      actorUserId: ownerId,
      visibility: 'PRIVATE',
      expectedAccessRevision: 1,
      claims: createAuthoringClaims(
        { operationName: 'CHANGE_TOPIC_VISIBILITY', topicId, revision: 1, visibility: 'PRIVATE' },
        ownerId,
      ),
    });

    await expect(
      openTopic.execute({ topicId, ticket, excludeFromViewCount: false }),
    ).rejects.toThrow();
    await expect(
      prisma.learningTopic
        .findUniqueOrThrow({ where: { id: topicId } })
        .then((topic) => topic.pageOpenCount),
    ).resolves.toBe(1n);
  });
});
