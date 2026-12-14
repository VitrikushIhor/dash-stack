import type { LearningOperationTicketClaims } from '../../ports/learning-operation-ticket.port';

export type OpenLearningTestCommand = {
  readonly claims: LearningOperationTicketClaims;
  readonly topicId?: string;
  readonly actorUserId?: string;
  readonly excludeFromViewCount: boolean;
};
