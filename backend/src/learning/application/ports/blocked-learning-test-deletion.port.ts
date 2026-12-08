export type DeleteBlockedLearningTestCommand = {
  readonly actorUserId: string;
  readonly testId: string;
  readonly operationId: string;
};

export type DeletedBlockedLearningTest = {
  readonly testId: string;
  readonly deletedAt: Date;
};

export interface BlockedLearningTestDeletionPort {
  deleteOwnedBlockedTest(
    command: DeleteBlockedLearningTestCommand,
  ): Promise<DeletedBlockedLearningTest>;
}
