import { createAuthoringClaims } from '../fixtures/learning-operation-tickets';
import { createHash, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '../../../common/exceptions/domain.exception';
import { PrismaLearningTestDraftRepository } from '../../infrastructure/persistence/prisma-learning-test-draft.repository';
import { PrismaLearningTestPublicationRepository } from '../../infrastructure/persistence/prisma-learning-test-publication.repository';
import { PrismaLearningTestOpeningRepository } from '../../infrastructure/persistence/prisma-learning-test-opening.repository';
import { LearningOperationTicketService } from '../../infrastructure/security/learning-operation-ticket.service';
import type { LearningOperationTicketPort } from '../../application/ports/learning-operation-ticket.port';
import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';
import { OpenLearningTestUseCase } from '../../application/use-cases/open-learning-test.use-case';

const databaseUrl = process.env.LEARNING_TEST_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('LEARNING_TEST_DATABASE_URL is required; no application database fallback');
}
const target = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.pathname !== '/learning_foundation_test'
) {
  throw new Error('Opening tests require the dedicated loopback learning_foundation_test database');
}

function document(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  } as const;
}

function content(): LearningTestDraftContent {
  return {
    schemaVersion: 1,
    title: 'Opening test',
    description: 'Player payload test',
    groups: [
      {
        groupId: 'group-1',
        title: 'First group',
        instruction: document('Choose one option'),
        material: document('Reading material'),
        questions: [
          {
            questionId: 'question-1',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: document('What is correct?'),
            options: [
              { optionId: 'option-a', label: document('Correct') },
              { optionId: 'option-b', label: document('Wrong') },
            ],
            solution: { correctOptionId: 'option-a' },
            explanation: document('Because it is correct'),
          },
        ],
      },
    ],
  };
}

describe('Learning test opening PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let ticketService: LearningOperationTicketService;
  let ticketPort: LearningOperationTicketPort;
  let repository: PrismaLearningTestOpeningRepository;
  let openLearningTest: OpenLearningTestUseCase;
  let ownerId: string;
  let testId: string;
  let lineageId: string;

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    const config = new ConfigService({
      learning: {
        operationSigningKeys: JSON.stringify({ v1: Buffer.alloc(32, 42).toString('base64') }),
        operationActiveKeyVersion: 'v1',
      },
    });
    ticketService = new LearningOperationTicketService(config);
    ticketPort = ticketService;
    repository = new PrismaLearningTestOpeningRepository(prisma, ticketService);
    openLearningTest = new OpenLearningTestUseCase(ticketPort, repository);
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
      data: { id: testId, ownerUserId: ownerId, lineageId, visibility: 'PUBLIC' },
    });
    await prisma.learningTestDraft.create({ data: { testId } });
    const draftRepository = new PrismaLearningTestDraftRepository(prisma);
    const saved = await draftRepository.saveOwnedDraft({
      testId,
      actorUserId: ownerId,
      expectedRevision: 0,
      content: content(),
    });
    const publicationRepository = new PrismaLearningTestPublicationRepository(prisma);
    await publicationRepository.publishOwnedTest({
      testId,
      actorUserId: ownerId,
      expectedRevision: saved.revision,
      claims: createAuthoringClaims(
        { operationName: 'PUBLISH_TEST', testId, revision: saved.revision },
        ownerId,
      ),
    });
    await prisma.learningTest.update({ where: { id: testId }, data: { visibility: 'PUBLIC' } });
  });

  it('should_create_one_opening_per_ticket_and_return_the_same_guest_capability_on_retry', async () => {
    const updatedAtBeforeOpen = (
      await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } })
    ).updatedAt;
    const { ticket } = ticketPort.issueOpeningTicket(testId);
    const first = await openLearningTest.execute({
      testId,
      ticket,
      excludeFromViewCount: false,
    });
    const retry = await openLearningTest.execute({
      testId,
      ticket,
      excludeFromViewCount: false,
    });
    const claims = ticketPort.verifyOpeningTicket(ticket, testId);

    expect(retry).toEqual(first);
    expect(first.openingCapability).not.toBeNull();
    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(1);
    expect(await prisma.learningReceipt.count({ where: { operationId: claims.nonce } })).toBe(1);
    const updatedTest = await prisma.learningTest.findUniqueOrThrow({ where: { id: testId } });
    expect(updatedTest.pageOpenCount).toBe(1n);
    expect(updatedTest.updatedAt).toEqual(updatedAtBeforeOpen);
    expect(JSON.stringify(first.content)).not.toContain('correctOptionId');
    expect(JSON.stringify(first.content)).not.toContain('explanation');
    const opening = await prisma.learningOpening.findUniqueOrThrow({
      where: { id: first.openingId },
      select: { guestSecretHash: true },
    });
    const openingCapability = first.openingCapability;
    if (openingCapability === null) throw new Error('Guest opening should include its capability');
    expect(opening.guestSecretHash).toBe(ticketService.hashCapability(openingCapability));
  });

  it('should_deduplicate_concurrent_retries_of_the_same_opening_ticket', async () => {
    const ticket = ticketPort.issueOpeningTicket(testId).ticket;
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        openLearningTest.execute({ testId, ticket, excludeFromViewCount: false }),
      ),
    );

    expect(new Set(results.map((result) => result.openingId))).toEqual(
      new Set([results[0]?.openingId]),
    );
    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(1);
    expect(
      await prisma.learningTest
        .findUniqueOrThrow({ where: { id: testId } })
        .then((test) => test.pageOpenCount),
    ).toBe(1n);
  });

  it('should_count_a_new_ticket_as_a_distinct_opening', async () => {
    const firstTicket = ticketPort.issueOpeningTicket(testId).ticket;
    const secondTicket = ticketPort.issueOpeningTicket(testId).ticket;
    const firstClaims = ticketPort.verifyOpeningTicket(firstTicket, testId);
    const secondClaims = ticketPort.verifyOpeningTicket(secondTicket, testId);

    await repository.openPublishedTest({ claims: firstClaims, excludeFromViewCount: false });
    await repository.openPublishedTest({ claims: secondClaims, excludeFromViewCount: false });

    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(2);
    expect(
      await prisma.learningTest
        .findUniqueOrThrow({ where: { id: testId } })
        .then((test) => test.pageOpenCount),
    ).toBe(2n);
  });

  it('should_exclude_prefetches_from_the_page_open_counter', async () => {
    const ticket = ticketPort.issueOpeningTicket(testId).ticket;
    const claims = ticketPort.verifyOpeningTicket(ticket, testId);

    await repository.openPublishedTest({ claims, excludeFromViewCount: true });

    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(1);
    expect(
      await prisma.learningTest
        .findUniqueOrThrow({ where: { id: testId } })
        .then((test) => test.pageOpenCount),
    ).toBe(0n);
  });

  it('should_allow_the_owner_to_preview_a_private_test_without_counting_a_learner_view', async () => {
    await prisma.learningTest.update({ where: { id: testId }, data: { visibility: 'PRIVATE' } });
    const ticket = ticketPort.issueOpeningTicket(testId, ownerId).ticket;
    const claims = ticketPort.verifyOpeningTicket(ticket, testId, ownerId);

    const opened = await repository.openPublishedTest({
      claims,
      actorUserId: ownerId,
      excludeFromViewCount: false,
    });

    expect(opened.openingCapability).toBeNull();
    expect(
      await prisma.learningTest
        .findUniqueOrThrow({ where: { id: testId } })
        .then((test) => test.pageOpenCount),
    ).toBe(0n);
  });

  it('should_deny_private_content_to_guest_without_creating_opening_or_receipt', async () => {
    await prisma.learningTest.update({ where: { id: testId }, data: { visibility: 'PRIVATE' } });
    const ticket = ticketPort.issueOpeningTicket(testId).ticket;
    const claims = ticketPort.verifyOpeningTicket(ticket, testId);

    await expect(
      repository.openPublishedTest({ claims, excludeFromViewCount: false }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(0);
    expect(await prisma.learningReceipt.count({ where: { operationId: claims.nonce } })).toBe(0);
  });

  it('should_deny_restricted_tests_before_creating_an_opening', async () => {
    const moderationCase = await prisma.learningModerationCase.create({
      data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Opening test fixture' },
    });
    await prisma.learningTestRestriction.create({ data: { caseId: moderationCase.id, lineageId } });
    const ticket = ticketPort.issueOpeningTicket(testId).ticket;
    const claims = ticketPort.verifyOpeningTicket(ticket, testId);

    await expect(
      repository.openPublishedTest({ claims, excludeFromViewCount: false }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(0);
  });

  it('should_not_reexecute_an_expired_ticket_without_a_receipt', async () => {
    const now = Date.now();
    const ticket = ticketService.issue({
      principalKind: 'GUEST',
      principalId: randomUUID(),
      operationName: 'OPEN_TEST',
      resourceId: testId,
      nonce: Buffer.alloc(24, 3).toString('base64url'),
      payloadHash: createHash('sha256')
        .update(JSON.stringify({ operationName: 'OPEN_TEST', testId }))
        .digest('hex'),
      issuedAt: now - 13 * 60 * 60 * 1_000,
      admissionDeadline: now - 60 * 60 * 1_000,
    });

    const claims = ticketService.verify(ticket, { resourceId: testId }, Date.now(), {
      allowExpiredForReceiptReplay: true,
    });
    await expect(
      repository.openPublishedTest({ claims, excludeFromViewCount: false }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(await prisma.learningOpening.count({ where: { testId } })).toBe(0);
  });
  it.each(['copy', 'root'] as const)(
    'should_apply_only_the_copy_restriction_when_%s_is_blocked',
    async (target) => {
      const childId = randomUUID();
      await prisma.learningLineage.create({
        data: { id: childId, rootId: lineageId, parentId: lineageId },
      });
      await prisma.learningTest.update({ where: { id: testId }, data: { lineageId: childId } });
      const moderationCase = await prisma.learningModerationCase.create({
        data: { scope: 'TEST', rootLineageId: lineageId, reason: 'Independent copy fixture' },
      });
      await prisma.learningTestRestriction.create({
        data: { caseId: moderationCase.id, lineageId: target === 'copy' ? childId : lineageId },
      });
      const ticket = ticketPort.issueOpeningTicket(testId).ticket;
      const opening = openLearningTest.execute({ testId, ticket, excludeFromViewCount: false });
      if (target === 'copy') await expect(opening).rejects.toBeInstanceOf(ForbiddenException);
      else await expect(opening).resolves.toMatchObject({ content: { title: 'Opening test' } });
    },
  );
});
