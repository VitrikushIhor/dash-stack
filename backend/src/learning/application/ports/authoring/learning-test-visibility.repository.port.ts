import type { LearningOperationTicketClaims } from '../learning-operation-ticket.port';
import type { ChangeLearningTestVisibilityCommand } from '../../commands/authoring/change-learning-test-visibility.command';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type ChangedLearningTestVisibility = {
  readonly testId: string;
  readonly visibility: LearningTestVisibility;
  readonly accessRevision: number;
};

export type ChangeLearningTestVisibilityInput = Omit<
  ChangeLearningTestVisibilityCommand,
  'ticket'
> & { readonly claims: LearningOperationTicketClaims };

export interface LearningTestVisibilityRepositoryPort {
  changeOwnedTestVisibility(
    input: ChangeLearningTestVisibilityInput,
  ): Promise<ChangedLearningTestVisibility>;
}
