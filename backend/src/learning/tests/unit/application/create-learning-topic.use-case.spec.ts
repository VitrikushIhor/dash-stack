import type { LearningTopicCreationRepositoryPort } from '../../../application/ports/learning-topic-creation.repository.port';
import { CreateLearningTopicUseCase } from '../../../application/use-cases/create-learning-topic.use-case';

describe('CreateLearningTopicUseCase', () => {
  it('should_create_a_private_topic_for_the_authenticated_actor', async () => {
    const repository: jest.Mocked<LearningTopicCreationRepositoryPort> = {
      createOwnedTopic: jest.fn().mockResolvedValue({ topicId: 'topic-1', revision: 0 }),
    };
    const useCase = new CreateLearningTopicUseCase(repository);

    await expect(useCase.execute({ actorUserId: 'user-1' })).resolves.toEqual({
      topicId: 'topic-1',
      revision: 0,
    });
    expect(repository.createOwnedTopic).toHaveBeenCalledWith({ actorUserId: 'user-1' });
  });
});
