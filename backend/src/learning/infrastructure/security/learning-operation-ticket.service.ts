import type {
  LearningAuthoringOperation,
  LearningAuthoringTicketPort,
} from '../../application/ports/learning-authoring-ticket.port';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LearningOperationTicketCodec } from './learning-operation-ticket.codec';
import { parseLearningOperationKeyRing } from './learning-operation-key-ring';
import type {
  LearningOperationTicketClaims,
  LearningOperationTicketPort,
  LearningOperationTicketScope,
  LearningOperationTicketVerificationOptions,
  NewLearningOperationTicket,
} from '../../application/ports/learning-operation-ticket.port';
import type { LearningTopicOpeningTicketPort } from '../../application/ports/learning-topic-opening-ticket.port';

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
  ): { readonly ticket: string; readonly admissionDeadline: number } {
    const principalKind = actorUserId === undefined ? 'GUEST' : 'USER';
    const principalId = actorUserId ?? randomUUID();
    const operationName = 'OPEN_TEST';
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ operationName, testId }))
      .digest('hex');
    const admissionDeadline = now + 12 * 60 * 60 * 1_000;
    const ticket = this.issue({
      principalKind,
      principalId,
      operationName,
      resourceId: testId,
      nonce: randomBytes(32).toString('base64url'),
      payloadHash,
      issuedAt: now,
      admissionDeadline,
    });
    return { ticket, admissionDeadline };
  }

  issueTopicOpeningTicket(
    topicId: string,
    actorUserId?: string,
    now = Date.now(),
  ): { readonly ticket: string; readonly admissionDeadline: number } {
    const principalKind = actorUserId === undefined ? 'GUEST' : 'USER';
    const principalId = actorUserId ?? randomUUID();
    const operationName = 'OPEN_TOPIC';
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ operationName, topicId }))
      .digest('hex');
    const admissionDeadline = now + 12 * 60 * 60 * 1_000;
    const ticket = this.issue({
      principalKind,
      principalId,
      operationName,
      resourceId: topicId,
      nonce: randomBytes(32).toString('base64url'),
      payloadHash,
      issuedAt: now,
      admissionDeadline,
    });
    return { ticket, admissionDeadline };
  }

  verifyTopicOpeningCapability(
    ticket: string,
    topicId: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    const operationName = 'OPEN_TOPIC';
    return this.verify(
      ticket,
      {
        operationName,
        resourceId: topicId,
        payloadHash: createHash('sha256')
          .update(JSON.stringify({ operationName, topicId }))
          .digest('hex'),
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
    const operationName = 'OPEN_TOPIC';
    const expected: LearningOperationTicketScope = {
      ...(actorUserId === undefined
        ? {}
        : { principalKind: 'USER' as const, principalId: actorUserId }),
      operationName,
      resourceId: topicId,
      payloadHash: createHash('sha256')
        .update(JSON.stringify({ operationName, topicId }))
        .digest('hex'),
    };
    const claims = this.verify(ticket, expected, now, options);
    if ((actorUserId === undefined) !== (claims.principalKind === 'GUEST')) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return claims;
  }

  issueTopicExerciseOpeningTicket(
    topicId: string,
    testId: string,
    actorUserId?: string,
    now = Date.now(),
  ): { readonly ticket: string; readonly admissionDeadline: number } {
    const principalKind = actorUserId === undefined ? 'GUEST' : 'USER';
    const principalId = actorUserId ?? randomUUID();
    const operationName = 'OPEN_TOPIC_EXERCISE';
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ operationName, topicId, testId }))
      .digest('hex');
    const admissionDeadline = now + 12 * 60 * 60 * 1_000;
    const ticket = this.issue({
      principalKind,
      principalId,
      operationName,
      resourceId: testId,
      nonce: randomBytes(32).toString('base64url'),
      payloadHash,
      issuedAt: now,
      admissionDeadline,
    });
    return { ticket, admissionDeadline };
  }

  verifyTopicExerciseOpeningTicket(
    ticket: string,
    topicId: string,
    testId: string,
    actorUserId?: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    const operationName = 'OPEN_TOPIC_EXERCISE';
    const expected: LearningOperationTicketScope = {
      ...(actorUserId === undefined
        ? {}
        : { principalKind: 'USER' as const, principalId: actorUserId }),
      operationName,
      resourceId: testId,
      payloadHash: createHash('sha256')
        .update(JSON.stringify({ operationName, topicId, testId }))
        .digest('hex'),
    };
    const claims = this.verify(ticket, expected, now, options);
    if ((actorUserId === undefined) !== (claims.principalKind === 'GUEST')) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return claims;
  }

  verifyOpeningTicket(
    ticket: string,
    testId: string,
    actorUserId?: string,
    now = Date.now(),
    options: LearningOperationTicketVerificationOptions = {},
  ): LearningOperationTicketClaims {
    const operationName = 'OPEN_TEST';
    const expected: LearningOperationTicketScope = {
      ...(actorUserId === undefined
        ? {}
        : { principalKind: 'USER' as const, principalId: actorUserId }),
      operationName,
      resourceId: testId,
      payloadHash: createHash('sha256')
        .update(JSON.stringify({ operationName, testId }))
        .digest('hex'),
    };
    const claims = this.verify(ticket, expected, now, options);
    if ((actorUserId === undefined) !== (claims.principalKind === 'GUEST')) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    return claims;
  }

  issueAuthoringTicket(operation: LearningAuthoringOperation, actorUserId: string) {
    const issuedAt = Date.now();
    const admissionDeadline = issuedAt + 12 * 60 * 60 * 1_000;
    const ticket = this.issue({
      principalKind: 'USER',
      principalId: actorUserId,
      operationName: operation.operationName,
      resourceId: this.authoringResourceId(operation),
      payloadHash: this.authoringPayloadHash(operation),
      nonce: randomBytes(32).toString('base64url'),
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
        principalKind: 'USER',
        principalId: actorUserId,
        operationName: operation.operationName,
        resourceId: this.authoringResourceId(operation),
        payloadHash: this.authoringPayloadHash(operation),
      },
      Date.now(),
      { allowExpiredForReceiptReplay: true },
    );
  }

  private authoringPayloadHash(operation: LearningAuthoringOperation): string {
    const resource =
      operation.operationName === 'PUBLISH_TOPIC' ||
      operation.operationName === 'CHANGE_TOPIC_VISIBILITY'
        ? { topicId: operation.topicId }
        : { testId: operation.testId };
    return createHash('sha256')
      .update(
        JSON.stringify({
          operationName: operation.operationName,
          ...resource,
          revision: operation.revision,
          ...(operation.operationName === 'CHANGE_TEST_VISIBILITY' ||
          operation.operationName === 'CHANGE_TOPIC_VISIBILITY'
            ? { visibility: operation.visibility }
            : {}),
        }),
      )
      .digest('hex');
  }

  private authoringResourceId(operation: LearningAuthoringOperation): string {
    return operation.operationName === 'PUBLISH_TOPIC' ||
      operation.operationName === 'CHANGE_TOPIC_VISIBILITY'
      ? operation.topicId
      : operation.testId;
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
