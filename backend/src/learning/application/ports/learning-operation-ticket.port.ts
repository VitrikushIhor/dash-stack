export const LEARNING_OPERATION_PRINCIPAL_KIND = {
  USER: 'USER',
  GUEST: 'GUEST',
} as const;

export type LearningOperationPrincipalKind =
  (typeof LEARNING_OPERATION_PRINCIPAL_KIND)[keyof typeof LEARNING_OPERATION_PRINCIPAL_KIND];

export const LEARNING_OPERATION_NAME = {
  OPEN_TEST: 'OPEN_TEST',
  OPEN_TOPIC: 'OPEN_TOPIC',
  OPEN_TOPIC_EXERCISE: 'OPEN_TOPIC_EXERCISE',
  PUBLISH_TEST: 'PUBLISH_TEST',
  PUBLISH_TOPIC: 'PUBLISH_TOPIC',
  CHANGE_TEST_VISIBILITY: 'CHANGE_TEST_VISIBILITY',
  CHANGE_TOPIC_VISIBILITY: 'CHANGE_TOPIC_VISIBILITY',
  SUBMIT_TEST: 'SUBMIT_TEST',
} as const;

export type LearningOperationName =
  (typeof LEARNING_OPERATION_NAME)[keyof typeof LEARNING_OPERATION_NAME];

export type LearningOperationTicketClaims = {
  readonly ticketVersion: 1;
  readonly keyVersion: string;
  readonly principalKind: LearningOperationPrincipalKind;
  readonly principalId: string;
  readonly operationName: LearningOperationName;
  readonly resourceId: string;
  readonly nonce: string;
  readonly payloadHash: string;
  readonly issuedAt: number;
  readonly admissionDeadline: number;
};

export type LearningOperationTicketScope = {
  readonly principalKind?: LearningOperationPrincipalKind;
  readonly principalId?: string;
  readonly operationName?: LearningOperationTicketClaims['operationName'];
  readonly resourceId?: string;
  readonly payloadHash?: string;
};

export type NewLearningOperationTicket = Required<
  Pick<
    LearningOperationTicketScope,
    'principalKind' | 'principalId' | 'operationName' | 'resourceId' | 'payloadHash'
  >
> & {
  readonly nonce: string;
  readonly issuedAt: number;
  readonly admissionDeadline: number;
};

export type LearningOperationTicketVerificationOptions = {
  readonly allowExpiredForReceiptReplay?: boolean;
};

export type IssuedLearningOperationTicket = {
  readonly ticket: string;
  readonly admissionDeadline: number;
};

export interface LearningOperationTicketPort {
  issue(input: NewLearningOperationTicket): string;
  verify(
    ticket: string,
    expected: LearningOperationTicketScope,
    now?: number,
    options?: LearningOperationTicketVerificationOptions,
  ): LearningOperationTicketClaims;
  issueOpeningTicket(
    testId: string,
    actorUserId?: string,
    now?: number,
  ): IssuedLearningOperationTicket;
  verifyOpeningTicket(
    ticket: string,
    testId: string,
    actorUserId?: string,
    now?: number,
    options?: LearningOperationTicketVerificationOptions,
  ): LearningOperationTicketClaims;
  issueTopicExerciseOpeningTicket(
    topicId: string,
    testId: string,
    actorUserId?: string,
    now?: number,
  ): IssuedLearningOperationTicket;
  verifyTopicExerciseOpeningTicket(
    ticket: string,
    topicId: string,
    testId: string,
    actorUserId?: string,
    now?: number,
    options?: LearningOperationTicketVerificationOptions,
  ): LearningOperationTicketClaims;
  deriveCapability(
    domain: 'opening' | 'result',
    resourceId: string,
    nonce: string,
    keyVersion: string,
  ): string;
  hashCapability(capability: string): string;
}
