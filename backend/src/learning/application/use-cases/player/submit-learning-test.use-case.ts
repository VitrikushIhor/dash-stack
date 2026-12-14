import { createHash } from 'node:crypto';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { parseLearningTestAnswers } from '../../validation/player/learning-test-answers.schema';
import { toLearningTestResult } from '../../projections/player/to-learning-test-result';
import type { LearningOperationTicketPort } from '../../ports/learning-operation-ticket.port';
import type { LearningTestSubmissionRepositoryPort } from '../../ports/player/learning-test-submission.repository.port';

export type SubmitLearningTestInput = {
  readonly openingId: string;
  readonly ticket: string;
  readonly openingCapability?: string;
  readonly actorUserId?: string;
  readonly answers: unknown;
};

export class SubmitLearningTestUseCase {
  constructor(
    private readonly tickets: LearningOperationTicketPort,
    private readonly repository: LearningTestSubmissionRepositoryPort,
  ) {}

  async execute(input: SubmitLearningTestInput) {
    if (!input.openingId || input.openingId.length > 256) {
      throw new BadRequestException(LEARNING_ERRORS.LEARNING_OPENING_EXPIRED);
    }
    if (!input.ticket) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    const answers = parseLearningTestAnswers(input.answers);
    const payloadHash = hashLearningSubmissionAnswers(input.openingId, answers);
    const claims = this.tickets.verify(
      input.ticket,
      {
        operationName: 'SUBMIT_TEST',
        resourceId: input.openingId,
        payloadHash,
        ...(input.actorUserId === undefined
          ? { principalKind: 'GUEST' as const }
          : { principalKind: 'USER' as const, principalId: input.actorUserId }),
      },
      Date.now(),
      { allowExpiredForReceiptReplay: true },
    );
    const snapshot = await this.repository.submit({
      claims,
      answers,
      ...(input.actorUserId === undefined ? {} : { actorUserId: input.actorUserId }),
      ...(input.openingCapability === undefined
        ? {}
        : { openingCapability: input.openingCapability }),
    });
    return toLearningTestResult(snapshot);
  }
}

export function hashLearningSubmissionAnswers(
  openingId: string,
  answers: ReturnType<typeof parseLearningTestAnswers>,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        operationName: 'SUBMIT_TEST',
        openingId,
        answers: [...answers].sort((a, b) =>
          a.questionId < b.questionId ? -1 : a.questionId > b.questionId ? 1 : 0,
        ),
      }),
    )
    .digest('hex');
}
