import type { LearningOperationTicketClaims } from '../learning-operation-ticket.port';
import type { LearningQuestionAnswer } from '../../../domain/questions/learning-question-answer.types';
import type { LearningTestEvaluation } from '../../evaluation/player/evaluate-learning-test';
import type { PublishedLearningTestContent } from '../../../domain/tests/learning-test-content.types';
import type { LearningTestPlayerContent } from '../../dto/player/learning-test-player-content';

export type SubmitLearningTestCommand = {
  readonly claims: LearningOperationTicketClaims;
  readonly actorUserId?: string;
  readonly openingCapability?: string;
  readonly answers: readonly LearningQuestionAnswer[];
};

export type SubmittedLearningTestSnapshot = {
  readonly attemptId: string;
  readonly resultCapability: string | null;
  readonly submittedAt: Date;
  readonly expiresAt: Date;
  readonly evaluation: LearningTestEvaluation;
  readonly playerContent: LearningTestPlayerContent;
  readonly publishedContent: PublishedLearningTestContent;
};

export interface LearningTestSubmissionRepositoryPort {
  submit(command: SubmitLearningTestCommand): Promise<SubmittedLearningTestSnapshot>;
}
