import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import type {
  IssuedLearningOperationTicket,
  LEARNING_OPERATION_NAME,
  LearningOperationTicketClaims,
} from '../learning-operation-ticket.port';

export type LearningAuthoringOperation =
  | {
      readonly operationName: typeof LEARNING_OPERATION_NAME.PUBLISH_TEST;
      readonly testId: string;
      readonly revision: number;
    }
  | {
      readonly operationName: typeof LEARNING_OPERATION_NAME.PUBLISH_TOPIC;
      readonly topicId: string;
      readonly revision: number;
    }
  | {
      readonly operationName: typeof LEARNING_OPERATION_NAME.CHANGE_TEST_VISIBILITY;
      readonly testId: string;
      readonly revision: number;
      readonly visibility: LearningTestVisibility;
    }
  | {
      readonly operationName: typeof LEARNING_OPERATION_NAME.CHANGE_TOPIC_VISIBILITY;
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
