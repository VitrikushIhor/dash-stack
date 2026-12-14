import type { LearningOperationTicketClaims } from '../learning-operation-ticket.port';
import { PublishLearningTestCommand } from '../../commands/authoring/publish-learning-test.command';

export type PublishedLearningTest = {
  readonly testId: string;
  readonly versionNumber: number;
};
export type PublishLearningTestInput = Omit<PublishLearningTestCommand, 'ticket'> & {
  readonly claims: LearningOperationTicketClaims;
};

export interface LearningTestPublicationRepositoryPort {
  publishOwnedTest(input: PublishLearningTestInput): Promise<PublishedLearningTest>;
}
