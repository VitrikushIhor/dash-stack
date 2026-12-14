import type {
  LearningAuthoringOperation,
  LearningAuthoringTicketPort,
} from '../../application/ports/authoring/learning-authoring-ticket.port';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LearningOperationTicketCodec } from './learning-operation-ticket.codec';
import {
  isTopicAuthoringOperation,
  learningAuthoringResourceId,
} from '../../application/validation/learning-authoring-operation';
import { parseLearningOperationKeyRing } from './learning-operation-key-ring';
import {
  LEARNING_OPERATION_NAME,
  LEARNING_OPERATION_PRINCIPAL_KIND,
  type IssuedLearningOperationTicket,
  type LearningOperationName,
  type LearningOperationTicketClaims,
  type LearningOperationTicketPort,
  type LearningOperationTicketScope,
  type LearningOperationTicketVerificationOptions,
  type NewLearningOperationTicket,
} from '../../application/ports/learning-operation-ticket.port';
import type { LearningTopicOpeningTicketPort } from '../../application/ports/player/learning-topic-opening-ticket.port';

const TICKET_NONCE_BYTES = 32;
const TICKET_ADMISSION_WINDOW_MS = 12 * 60 * 60 * 1_000;

type ResourceOpening = {
  readonly operationName: LearningOperationName;
  readonly resourceId: string;
  readonly payload: Record<string, string>;
};

function topicOpening(topicId: string): ResourceOpening {
  return {
    operationName: LEARNING_OPERATION_NAME.OPEN_TOPIC,
    resourceId: topicId,
    payload: { topicId },
  };
}

// An exercise opening is bound to the test and to the topic it is opened from.
function topicExerciseOpening(topicId: string, testId: string): ResourceOpening {
  return {
    operationName: LEARNING_OPERATION_NAME.OPEN_TOPIC_EXERCISE,
    resourceId: testId,
    payload: { topicId, testId },
  };
}

function openingPayloadHash(opening: ResourceOpening): string {
  return createHash('sha256')
    .update(JSON.stringify({ operationName: opening.operationName, ...opening.payload }))
    .digest('hex');
}

@Injectable()
export class LearningOperationTicketService
  implements
    LearningOperationTicketPort,
    LearningAuthoringTicketPort,
    LearningTopicOpeningTicketPort
{
  private codec: LearningOperationTicketCodec | undefined;

  constructor(private readonly config: ConfigService) {}

  issue(input: NewLearningOperationTicket): string {
    return this.getCodec().issue(input);
  }

  verify(
    ticket: string,
    expected: LearningOperationTicketScope,
    now?: number,
    options?: LearningOperationTicketVerificationOptions,
  ): LearningOperationTicketClaims {
    return this.getCodec().verify(ticket, expected, now, options);
  }

  issueOpeningTicket(
    testId: string,
    actorUserId?: string,
    now = Date.now(),
  ): IssuedLearningOperationTicket {
    return this.issueResourceOpeningTicket(
      { operationName: LEARNING_OPERATION_NAME.OPEN_TEST, resourceId: testId, payload: { testId } },
      actorUserId,
      now,
    );
  }

  issueTopicOpeningTicket(
    topicId: string,
    actorUserId?: string,
    now = Date.now(),
  ): IssuedLearningOperationTicket {
    return this.issueResourceOpeningTicket(topicOpening(topicId), actorUserId, now);
  }

  verifyOpeningTicket(
    ticket: string,
    testId: string,
    actorUserId?: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    return this.verifyResourceOpeningTicket(
      ticket,
      { operationName: LEARNING_OPERATION_NAME.OPEN_TEST, resourceId: testId, payload: { testId } },
      actorUserId,
      now,
      options,
    );
  }

  // Media reads carry no session, so the ticket alone proves the opening for either principal.
  verifyTopicOpeningCapability(
    ticket: string,
    topicId: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    const opening = topicOpening(topicId);
    return this.verify(
      ticket,
      {
        operationName: opening.operationName,
        resourceId: opening.resourceId,
        payloadHash: openingPayloadHash(opening),
      },
      now,
      options,
    );
  }

  verifyTopicOpeningTicket(
    ticket: string,
    topicId: string,
    actorUserId?: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    return this.verifyResourceOpeningTicket(
      ticket,
      topicOpening(topicId),
      actorUserId,
      now,
      options,
    );
  }

  issueTopicExerciseOpeningTicket(
    topicId: string,
    testId: string,
    actorUserId?: string,
    now = Date.now(),
  ): IssuedLearningOperationTicket {
    return this.issueResourceOpeningTicket(topicExerciseOpening(topicId, testId), actorUserId, now);
  }

  verifyTopicExerciseOpeningTicket(
    ticket: string,
    topicId: string,
    testId: string,
    actorUserId?: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    return this.verifyResourceOpeningTicket(
      ticket,
      topicExerciseOpening(topicId, testId),
      actorUserId,
      now,
      options,
    );
  }

  private issueResourceOpeningTicket(
    opening: ResourceOpening,
    actorUserId: string | undefined,
    now: number,
  ): IssuedLearningOperationTicket {
    const admissionDeadline = now + TICKET_ADMISSION_WINDOW_MS;
    const ticket = this.issue({
      principalKind:
        actorUserId === undefined
          ? LEARNING_OPERATION_PRINCIPAL_KIND.GUEST
          : LEARNING_OPERATION_PRINCIPAL_KIND.USER,
      principalId: actorUserId ?? randomUUID(),
      operationName: opening.operationName,
      resourceId: opening.resourceId,
      nonce: randomBytes(TICKET_NONCE_BYTES).toString('base64url'),
      payloadHash: openingPayloadHash(opening),
      issuedAt: now,
      admissionDeadline,
    });
    return { ticket, admissionDeadline };
  }

  private verifyResourceOpeningTicket(
    ticket: string,
    opening: ResourceOpening,
    actorUserId: string | undefined,
    now: number,
    options: LearningOperationTicketVerificationOptions,
  ): LearningOperationTicketClaims {
    const isGuest = actorUserId === undefined;
    const expected: LearningOperationTicketScope = {
      ...(isGuest
        ? {}
        : { principalKind: LEARNING_OPERATION_PRINCIPAL_KIND.USER, principalId: actorUserId }),
      operationName: opening.operationName,
      resourceId: opening.resourceId,
      payloadHash: openingPayloadHash(opening),
    };
    const claims = this.verify(ticket, expected, now, options);
    if (isGuest !== (claims.principalKind === LEARNING_OPERATION_PRINCIPAL_KIND.GUEST)) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return claims;
  }

  issueAuthoringTicket(operation: LearningAuthoringOperation, actorUserId: string) {
    const issuedAt = Date.now();
    const admissionDeadline = issuedAt + TICKET_ADMISSION_WINDOW_MS;
    const ticket = this.issue({
      principalKind: LEARNING_OPERATION_PRINCIPAL_KIND.USER,
      principalId: actorUserId,
      operationName: operation.operationName,
      resourceId: learningAuthoringResourceId(operation),
      payloadHash: this.authoringPayloadHash(operation),
      nonce: randomBytes(TICKET_NONCE_BYTES).toString('base64url'),
      issuedAt,
      admissionDeadline,
    });
    return { ticket, admissionDeadline };
  }

  verifyAuthoringTicket(
    ticket: string,
    operation: LearningAuthoringOperation,
    actorUserId: string,
  ): LearningOperationTicketClaims {
    return this.verify(
      ticket,
      {
        principalKind: LEARNING_OPERATION_PRINCIPAL_KIND.USER,
        principalId: actorUserId,
        operationName: operation.operationName,
        resourceId: learningAuthoringResourceId(operation),
        payloadHash: this.authoringPayloadHash(operation),
      },
      Date.now(),
      { allowExpiredForReceiptReplay: true },
    );
  }

  private authoringPayloadHash(operation: LearningAuthoringOperation): string {
    const resource = isTopicAuthoringOperation(operation)
      ? { topicId: operation.topicId }
      : { testId: operation.testId };
    return createHash('sha256')
      .update(
        JSON.stringify({
          operationName: operation.operationName,
          ...resource,
          revision: operation.revision,
          ...('visibility' in operation ? { visibility: operation.visibility } : {}),
        }),
      )
      .digest('hex');
  }

  deriveCapability(
    domain: 'opening' | 'result',
    resourceId: string,
    nonce: string,
    keyVersion: string,
  ): string {
    return this.getCodec().deriveCapability(domain, resourceId, nonce, keyVersion);
  }

  hashCapability(capability: string): string {
    return this.getCodec().hashCapability(capability);
  }

  private getCodec(): LearningOperationTicketCodec {
    if (this.codec) return this.codec;

    try {
      const keyRing = parseLearningOperationKeyRing(
        this.config.get<string>('learning.operationSigningKeys'),
        this.config.get<string>('learning.operationActiveKeyVersion'),
      );
      this.codec = new LearningOperationTicketCodec(keyRing.keys, keyRing.activeVersion);
      return this.codec;
    } catch {
      throw new ServiceUnavailableException(LEARNING_ERRORS.OPERATION_TICKETS_UNAVAILABLE);
    }
  }
}
