import type { LearningOperationTicketClaims } from './learning-operation-ticket.port';
import type { SingleChoiceAnswer } from '../../domain/questions/single-choice.types';
import type { LearningTestEvaluation } from '../evaluation/evaluate-learning-test';
import type { PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';

export type SubmitLearningTestCommand = {
  readonly claims: LearningOperationTicketClaims;
  readonly actorUserId?: string;
  readonly openingCapability?: string;
  readonly answers: readonly SingleChoiceAnswer[];
};

export type SubmittedLearningTestSnapshot = {
  readonly attemptId: string;
  readonly resultCapability: string | null;
  readonly submittedAt: Date;
  readonly expiresAt: Date;
  readonly evaluation: LearningTestEvaluation;
  readonly publishedContent: PublishedLearningTestContent;
};

export interface LearningTestSubmissionRepositoryPort {
  submit(command: SubmitLearningTestCommand): Promise<SubmittedLearningTestSnapshot>;
}
