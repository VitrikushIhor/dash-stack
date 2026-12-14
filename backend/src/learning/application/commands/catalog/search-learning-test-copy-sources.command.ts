export type SearchLearningTestCopySourcesCommand = {
  readonly actorUserId: string;
  readonly search?: string;
  readonly englishLevel?: string | null;
  readonly sort?: string;
  readonly page?: number;
  readonly pageSize?: number;
};
