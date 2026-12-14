import type { LearningOperationTicketClaims } from '../learning-operation-ticket.port';
import type { ChangeLearningTopicVisibilityCommand } from '../../commands/authoring/change-learning-topic-visibility.command';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type ChangedLearningTopicVisibility = {
  readonly topicId: string;
  readonly visibility: LearningTestVisibility;
  readonly accessRevision: number;
};

export type ChangeLearningTopicVisibilityInput = Omit<
  ChangeLearningTopicVisibilityCommand,
  'ticket'
> & { readonly claims: LearningOperationTicketClaims };

export interface LearningTopicVisibilityRepositoryPort {
  changeOwnedTopicVisibility(
    input: ChangeLearningTopicVisibilityInput,
  ): Promise<ChangedLearningTopicVisibility>;
}
