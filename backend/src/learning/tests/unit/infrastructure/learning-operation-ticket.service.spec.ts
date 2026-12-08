import { createTestTicketService } from '../../fixtures/learning-operation-tickets';
import {
  ConflictException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '../../../../common/exceptions/domain.exception';
import { ConfigService } from '@nestjs/config';
import { LearningOperationTicketService } from '../../../infrastructure/security/learning-operation-ticket.service';

describe('LearningOperationTicketService', () => {
  const key = Buffer.from('0123456789abcdef0123456789abcdef');
  const now = 1_800_000_000_000;

  it('should_issue_and_verify_tickets_using_the_configured_versioned_key_ring', () => {
    const config = new ConfigService({
      learning: {
        operationSigningKeys: JSON.stringify({ v1: key.toString('base64') }),
        operationActiveKeyVersion: 'v1',
      },
    });
    const service = new LearningOperationTicketService(config);
    const claims = {
      principalKind: 'USER' as const,
      principalId: 'user-1',
      operationName: 'OPEN_TEST' as const,
      resourceId: 'test-1',
      nonce: 'operation-nonce-123456',
      payloadHash: 'a'.repeat(64),
      issuedAt: now,
      admissionDeadline: now + 12 * 60 * 60 * 1_000,
    };

    const ticket = service.issue(claims);

    expect(
      service.verify(
        ticket,
        {
          principalKind: claims.principalKind,
          principalId: claims.principalId,
          operationName: claims.operationName,
          resourceId: claims.resourceId,
          payloadHash: claims.payloadHash,
        },
        now + 1,
      ),
    ).toMatchObject({ ...claims, ticketVersion: 1, keyVersion: 'v1' });
  });

  it('should_fail_closed_when_signing_keys_are_missing', () => {
    const service = new LearningOperationTicketService(new ConfigService({ learning: {} }));

    expect(() =>
      service.issue({
        principalKind: 'GUEST',
        principalId: 'guest-1',
        operationName: 'OPEN_TEST',
        resourceId: 'test-1',
        nonce: 'operation-nonce-123456',
        payloadHash: 'a'.repeat(64),
        issuedAt: now,
        admissionDeadline: now + 1,
      }),
    ).toThrow(ServiceUnavailableException);
  });

  it('should_issue_guest_opening_tickets_bound_to_one_test', () => {
    const config = new ConfigService({
      learning: {
        operationSigningKeys: JSON.stringify({ v1: key.toString('base64') }),
        operationActiveKeyVersion: 'v1',
      },
    });
    const service = new LearningOperationTicketService(config);
    const issued = service.issueOpeningTicket('test-1', undefined, now);

    expect(issued.admissionDeadline).toBe(now + 12 * 60 * 60 * 1_000);
    expect(service.verifyOpeningTicket(issued.ticket, 'test-1', undefined, now + 1)).toMatchObject({
      principalKind: 'GUEST',
      operationName: 'OPEN_TEST',
      resourceId: 'test-1',
      issuedAt: now,
    });
    expect(() =>
      service.verifyOpeningTicket(issued.ticket, 'test-2', undefined, now + 1),
    ).toThrow();
  });

  it('should_bind_authenticated_opening_tickets_to_the_current_user', () => {
    const config = new ConfigService({
      learning: {
        operationSigningKeys: JSON.stringify({ v1: key.toString('base64') }),
        operationActiveKeyVersion: 'v1',
      },
    });
    const service = new LearningOperationTicketService(config);
    const issued = service.issueOpeningTicket('test-1', 'user-1', now);

    expect(
      service.verifyOpeningTicket(issued.ticket, 'test-1', 'user-1', now + 1).principalId,
    ).toBe('user-1');
    expect(() => service.verifyOpeningTicket(issued.ticket, 'test-1', 'user-2', now + 1)).toThrow();
  });

  it('should_issue_guest_topic_opening_tickets_bound_to_one_topic', () => {
    const service = createTestTicketService();
    const issued = service.issueTopicOpeningTicket('topic-1', undefined, now);

    expect(issued.admissionDeadline).toBe(now + 12 * 60 * 60 * 1_000);
    expect(
      service.verifyTopicOpeningTicket(issued.ticket, 'topic-1', undefined, now + 1),
    ).toMatchObject({
      principalKind: 'GUEST',
      operationName: 'OPEN_TOPIC',
      resourceId: 'topic-1',
      issuedAt: now,
    });
    expect(() =>
      service.verifyTopicOpeningTicket(issued.ticket, 'topic-2', undefined, now + 1),
    ).toThrow(UnauthorizedException);
  });

  it('should_bind_topic_opening_tickets_to_the_current_user', () => {
    const service = createTestTicketService();
    const issued = service.issueTopicOpeningTicket('topic-1', 'user-1', now);

    expect(
      service.verifyTopicOpeningTicket(issued.ticket, 'topic-1', 'user-1', now + 1).principalId,
    ).toBe('user-1');
    expect(() =>
      service.verifyTopicOpeningTicket(issued.ticket, 'topic-1', 'user-2', now + 1),
    ).toThrow(UnauthorizedException);
  });

  it('should_bind_topic_exercise_opening_tickets_to_topic_test_and_principal', () => {
    const service = createTestTicketService();
    const issued = service.issueTopicExerciseOpeningTicket('topic-1', 'test-1', 'user-1', now);

    expect(
      service.verifyTopicExerciseOpeningTicket(
        issued.ticket,
        'topic-1',
        'test-1',
        'user-1',
        now + 1,
      ),
    ).toMatchObject({
      principalKind: 'USER',
      principalId: 'user-1',
      operationName: 'OPEN_TOPIC_EXERCISE',
      resourceId: 'test-1',
    });
    expect(() =>
      service.verifyTopicExerciseOpeningTicket(
        issued.ticket,
        'topic-2',
        'test-1',
        'user-1',
        now + 1,
      ),
    ).toThrow(ConflictException);
    expect(() =>
      service.verifyTopicExerciseOpeningTicket(
        issued.ticket,
        'topic-1',
        'test-2',
        'user-1',
        now + 1,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('should_verify_topic_opening_tickets_as_scoped_media_capabilities', () => {
    const service = createTestTicketService();
    const guestTicket = service.issueTopicOpeningTicket('topic-1', undefined, now).ticket;
    const userTicket = service.issueTopicOpeningTicket('topic-1', 'user-1', now).ticket;

    expect(service.verifyTopicOpeningCapability(guestTicket, 'topic-1', now + 1)).toMatchObject({
      principalKind: 'GUEST',
      operationName: 'OPEN_TOPIC',
      resourceId: 'topic-1',
    });
    expect(service.verifyTopicOpeningCapability(userTicket, 'topic-1', now + 1)).toMatchObject({
      principalKind: 'USER',
      principalId: 'user-1',
    });
    expect(() => service.verifyTopicOpeningCapability(guestTicket, 'topic-2', now + 1)).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      service.verifyTopicOpeningCapability(guestTicket, 'topic-1', now + 13 * 60 * 60 * 1_000),
    ).toThrow(UnauthorizedException);
  });
  it('should_bind_publication_tickets_to_actor_resource_operation_and_revision', () => {
    const service = createTestTicketService();
    const operation = { operationName: 'PUBLISH_TEST', testId: 'test-1', revision: 3 } as const;
    const { ticket } = service.issueAuthoringTicket(operation, 'owner-1');
    expect(service.verifyAuthoringTicket(ticket, operation, 'owner-1')).toMatchObject({
      operationName: 'PUBLISH_TEST',
      principalId: 'owner-1',
    });
    expect(() => service.verifyAuthoringTicket(ticket, operation, 'owner-2')).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, testId: 'test-2' }, 'owner-1'),
    ).toThrow(UnauthorizedException);
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, revision: 4 }, 'owner-1'),
    ).toThrow(ConflictException);
    expect(() => service.verifyOpeningTicket(ticket, 'test-1', 'owner-1')).toThrow(
      UnauthorizedException,
    );
  });

  it('should_bind_topic_publication_tickets_to_actor_topic_and_revision', () => {
    const service = createTestTicketService();
    const operation = { operationName: 'PUBLISH_TOPIC', topicId: 'topic-1', revision: 3 } as const;
    const { ticket } = service.issueAuthoringTicket(operation, 'owner-1');

    expect(service.verifyAuthoringTicket(ticket, operation, 'owner-1')).toMatchObject({
      operationName: 'PUBLISH_TOPIC',
      resourceId: 'topic-1',
      principalId: 'owner-1',
    });
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, topicId: 'topic-2' }, 'owner-1'),
    ).toThrow(UnauthorizedException);
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, revision: 4 }, 'owner-1'),
    ).toThrow(ConflictException);
  });

  it('should_bind_topic_visibility_tickets_to_actor_topic_revision_and_visibility', () => {
    const service = createTestTicketService();
    const operation = {
      operationName: 'CHANGE_TOPIC_VISIBILITY',
      topicId: 'topic-1',
      revision: 3,
      visibility: 'PUBLIC',
    } as const;
    const { ticket } = service.issueAuthoringTicket(operation, 'owner-1');

    expect(service.verifyAuthoringTicket(ticket, operation, 'owner-1')).toMatchObject({
      operationName: 'CHANGE_TOPIC_VISIBILITY',
      resourceId: 'topic-1',
      principalId: 'owner-1',
    });
    expect(() => service.verifyAuthoringTicket(ticket, operation, 'owner-2')).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, topicId: 'topic-2' }, 'owner-1'),
    ).toThrow(UnauthorizedException);
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, visibility: 'PRIVATE' }, 'owner-1'),
    ).toThrow(ConflictException);
  });

  it('should_reject_a_changed_visibility_payload_for_the_same_ticket', () => {
    const service = createTestTicketService();
    const operation = {
      operationName: 'CHANGE_TEST_VISIBILITY',
      testId: 'test-1',
      revision: 2,
      visibility: 'PRIVATE',
    } as const;
    const { ticket } = service.issueAuthoringTicket(operation, 'owner-1');
    expect(() =>
      service.verifyAuthoringTicket(ticket, { ...operation, visibility: 'PUBLIC' }, 'owner-1'),
    ).toThrow(ConflictException);
  });
});
