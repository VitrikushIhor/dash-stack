import type { LearningTopicExerciseCopyRepositoryPort } from '../../../application/ports/learning-topic-exercise-copy.repository.port';
import { CopyLearningTestToTopicUseCase } from '../../../application/use-cases/copy-learning-test-to-topic.use-case';

describe('CopyLearningTestToTopicUseCase', () => {
  it('should_copy_the_requested_source_snapshot_into_the_owned_topic', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn().mockResolvedValue({
        topicId: 'topic-1',
        testId: 'copy-1',
        revision: 4,
      }),
    };
    const useCase = new CopyLearningTestToTopicUseCase(repository);
    const command = {
      actorUserId: 'user-1',
      topicId: 'topic-1',
      sourceTestId: 'source-1',
      sourceSnapshot: 'DRAFT' as const,
      expectedSourceRevision: 0,
      expectedTopicRevision: 3,
      operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
    };

    await expect(useCase.execute(command)).resolves.toEqual({
      topicId: 'topic-1',
      testId: 'copy-1',
      revision: 4,
    });
    expect(repository.copyIntoOwnedTopic).toHaveBeenCalledWith(command);
  });

  it('should_reject_invalid_revision_before_calling_the_repository', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn(),
    };
    const useCase = new CopyLearningTestToTopicUseCase(repository);

    await expect(
      useCase.execute({
        actorUserId: 'user-1',
        topicId: 'topic-1',
        sourceTestId: 'source-1',
        sourceSnapshot: 'PUBLISHED',
        expectedSourceRevision: 0,
        expectedTopicRevision: -1,
        operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
      }),
    ).rejects.toThrow('Expected revision must be a non-negative integer');
    expect(repository.copyIntoOwnedTopic).not.toHaveBeenCalled();
  });

  it('should_reject_a_negative_selected_source_revision_before_calling_the_repository', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn(),
    };
    const useCase = new CopyLearningTestToTopicUseCase(repository);

    await expect(
      useCase.execute({
        actorUserId: 'user-1',
        topicId: 'topic-1',
        sourceTestId: 'source-1',
        sourceSnapshot: 'DRAFT',
        expectedSourceRevision: -1,
        expectedTopicRevision: 0,
        operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
      }),
    ).rejects.toThrow('Expected revision must be a non-negative integer');
    expect(repository.copyIntoOwnedTopic).not.toHaveBeenCalled();
  });

  it('should_reject_invalid_operation_id_before_calling_the_repository', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn(),
    };
    const useCase = new CopyLearningTestToTopicUseCase(repository);

    await expect(
      useCase.execute({
        actorUserId: 'user-1',
        topicId: 'topic-1',
        sourceTestId: 'source-1',
        sourceSnapshot: 'PUBLISHED',
        expectedSourceRevision: 0,
        expectedTopicRevision: 0,
        operationId: 'not-a-uuid',
      }),
    ).rejects.toThrow('Learning operation ID must be a UUID');
    expect(repository.copyIntoOwnedTopic).not.toHaveBeenCalled();
  });

  it('should_report_an_invalid_source_test_id_without_calling_the_repository', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn(),
    };
    const useCase = new CopyLearningTestToTopicUseCase(repository);

    await expect(
      useCase.execute({
        actorUserId: 'user-1',
        topicId: 'topic-1',
        sourceTestId: '',
        sourceSnapshot: 'PUBLISHED',
        expectedSourceRevision: 0,
        expectedTopicRevision: 0,
        operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
      }),
    ).rejects.toThrow('Learning copy source ID is invalid');
    expect(repository.copyIntoOwnedTopic).not.toHaveBeenCalled();
  });
});
