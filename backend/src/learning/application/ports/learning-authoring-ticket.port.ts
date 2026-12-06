import type { LearningTestVisibility } from '../../domain/enums/learning-test-visibility';
import type {
  IssuedLearningOperationTicket,
  LearningOperationTicketClaims,
} from './learning-operation-ticket.port';

export type LearningAuthoringOperation =
  | { readonly operationName: 'PUBLISH_TEST'; readonly testId: string; readonly revision: number }
  | {
      readonly operationName: 'PUBLISH_TOPIC';
      readonly topicId: string;
      readonly revision: number;
    }
  | {
      readonly operationName: 'CHANGE_TEST_VISIBILITY';
      readonly testId: string;
      readonly revision: number;
      readonly visibility: LearningTestVisibility;
    }
  | {
      readonly operationName: 'CHANGE_TOPIC_VISIBILITY';
      readonly topicId: string;
      readonly revision: number;
      readonly visibility: LearningTestVisibility;
    };

export interface LearningAuthoringTicketPort {
  issueAuthoringTicket(
    operation: LearningAuthoringOperation,
    actorUserId: string,
  ): IssuedLearningOperationTicket;
  verifyAuthoringTicket(
    ticket: string,
    operation: LearningAuthoringOperation,
    actorUserId: string,
  ): LearningOperationTicketClaims;
}
