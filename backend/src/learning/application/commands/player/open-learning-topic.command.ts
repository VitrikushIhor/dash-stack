import type { LearningOperationTicketClaims } from '../../ports/learning-operation-ticket.port';

export type OpenLearningTopicCommand = {
  readonly topicId: string;
  readonly ticket: string;
  readonly actorUserId?: string;
  readonly excludeFromViewCount: boolean;
};

export type OpenLearningTopicInput = Omit<OpenLearningTopicCommand, 'ticket'> & {
  readonly claims: LearningOperationTicketClaims;
};
