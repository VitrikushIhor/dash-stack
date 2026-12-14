import type { LearningTopicCreationRepositoryPort } from '../../../../application/ports/authoring/learning-topic-creation.repository.port';
import { CreateLearningTopicUseCase } from '../../../../application/use-cases/authoring/create-learning-topic.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

const command = {
  actorUserId: 'user-1',
  operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
};

describe('CreateLearningTopicUseCase', () => {
  it('should_create_a_private_topic_for_the_authenticated_actor', async () => {
    const repository: jest.Mocked<LearningTopicCreationRepositoryPort> = {
      createOwnedTopic: jest.fn().mockResolvedValue({ topicId: 'topic-1', revision: 0 }),
    };
    const useCase = new CreateLearningTopicUseCase(repository);

    await expect(useCase.execute(command)).resolves.toEqual({
      topicId: 'topic-1',
      revision: 0,
    });
    expect(repository.createOwnedTopic).toHaveBeenCalledWith(command);
  });

  it('should_reject_an_invalid_operation_id_before_persisting', async () => {
    const repository: jest.Mocked<LearningTopicCreationRepositoryPort> = {
      createOwnedTopic: jest.fn(),
    };
    const useCase = new CreateLearningTopicUseCase(repository);

    expect(() => useCase.execute({ ...command, operationId: 'invalid' })).toThrow(
      LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID,
    );
    expect(repository.createOwnedTopic).not.toHaveBeenCalled();
  });
});
