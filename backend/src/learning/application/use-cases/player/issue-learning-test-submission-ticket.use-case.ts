import { randomBytes, randomUUID } from 'node:crypto';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { LearningOperationTicketPort } from '../../ports/learning-operation-ticket.port';
import { parseLearningTestAnswers } from '../../validation/player/learning-test-answers.schema';
import { hashLearningSubmissionAnswers } from './submit-learning-test.use-case';

export type IssueLearningTestSubmissionTicketInput = {
  readonly openingId: string;
  readonly actorUserId?: string;
  readonly answers: unknown;
};

export class IssueLearningTestSubmissionTicketUseCase {
  constructor(private readonly tickets: LearningOperationTicketPort) {}

  execute(input: IssueLearningTestSubmissionTicketInput): { readonly ticket: string } {
    if (!input.openingId || input.openingId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.LEARNING_OPENING_EXPIRED);
    }
    const answers = parseLearningTestAnswers(input.answers);
    const issuedAt = Date.now();
    return {
      ticket: this.tickets.issue({
        principalKind: input.actorUserId === undefined ? 'GUEST' : 'USER',
        principalId: input.actorUserId ?? randomUUID(),
        operationName: 'SUBMIT_TEST',
        resourceId: input.openingId,
        nonce: randomBytes(32).toString('base64url'),
        payloadHash: hashLearningSubmissionAnswers(input.openingId, answers),
        issuedAt,
        admissionDeadline: issuedAt + 12 * 60 * 60 * 1000,
      }),
    };
  }
}
