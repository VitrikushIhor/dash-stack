export type CreateLearningTestInput = {
  readonly actorUserId: string;
};

export type CreatedLearningTest = {
  readonly testId: string;
  readonly revision: number;
};

export interface LearningTestCreationRepositoryPort {
  createOwnedTest(input: CreateLearningTestInput): Promise<CreatedLearningTest>;
}
