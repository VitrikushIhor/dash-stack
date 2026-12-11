export type CreateLearningTopicInput = {
  readonly actorUserId: string;
  readonly operationId?: string;
};

export type CreatedLearningTopic = {
  readonly topicId: string;
  readonly revision: number;
};

export interface LearningTopicCreationRepositoryPort {
  createOwnedTopic(input: CreateLearningTopicInput): Promise<CreatedLearningTopic>;
}
