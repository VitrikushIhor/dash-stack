export type ClaimedLearningMediaForDeletion = {
  readonly id: string;
  readonly storageKey: string;
};

export interface LearningMediaCleanupRepositoryPort {
  claimExpiredUnreferenced(
    expiredBefore: Date,
    claimedAt: Date,
    limit: number,
  ): Promise<readonly ClaimedLearningMediaForDeletion[]>;
  deleteClaimed(assetId: string, claimedAt: Date): Promise<void>;
}
