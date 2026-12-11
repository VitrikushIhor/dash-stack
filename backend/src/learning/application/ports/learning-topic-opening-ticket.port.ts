import type {
  IssuedLearningOperationTicket,
  LearningOperationTicketClaims,
  LearningOperationTicketVerificationOptions,
} from './learning-operation-ticket.port';

export interface LearningTopicOpeningTicketPort {
  issueTopicOpeningTicket(topicId: string, actorUserId?: string): IssuedLearningOperationTicket;
  verifyTopicOpeningTicket(
    ticket: string,
    topicId: string,
    actorUserId?: string,
    now?: number,
    options?: LearningOperationTicketVerificationOptions,
  ): LearningOperationTicketClaims;
}
