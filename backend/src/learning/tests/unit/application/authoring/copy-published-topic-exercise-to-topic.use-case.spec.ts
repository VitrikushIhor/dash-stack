import type { CopyPublishedTopicExerciseToTopicCommand } from '../../../../application/commands/authoring/copy-published-topic-exercise-to-topic.command';
import type { LearningTopicExerciseCopyRepositoryPort } from '../../../../application/ports/authoring/learning-topic-exercise-copy.repository.port';
import { CopyPublishedTopicExerciseToTopicUseCase } from '../../../../application/use-cases/authoring/copy-published-topic-exercise-to-topic.use-case';

const validCommand: CopyPublishedTopicExerciseToTopicCommand = {
  actorUserId: 'user-1',
  destinationTopicId: 'destination-1',
  sourceTopicId: 'source-topic-1',
  sourceTopicVersion: 2,
  sourceTestId: 'exercise-1',
  expectedDestinationRevision: 5,
  operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
};

describe('CopyPublishedTopicExerciseToTopicUseCase', () => {
  it('should_copy_the_selected_published_exercise_into_the_owned_destination', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn(),
      copyPublishedTopicExerciseIntoOwnedTopic: jest.fn().mockResolvedValue({
        topicId: 'destination-1',
        testId: 'copy-1',
        revision: 6,
      }),
    };
    const useCase = new CopyPublishedTopicExerciseToTopicUseCase(repository);

    await expect(useCase.execute(validCommand)).resolves.toEqual({
      topicId: 'destination-1',
      testId: 'copy-1',
      revision: 6,
    });
    expect(repository.copyPublishedTopicExerciseIntoOwnedTopic).toHaveBeenCalledWith(validCommand);
  });

  it.each([
    ['invalid_source_topic_version', { sourceTopicVersion: 0 }],
    ['negative_destination_revision', { expectedDestinationRevision: -1 }],
    ['invalid_operation_id', { operationId: 'not-a-uuid' }],
    ['invalid_source_topic', { sourceTopicId: '' }],
    ['invalid_source_exercise', { sourceTestId: '' }],
  ] as const)('should_reject_%s_before_calling_the_repository', async (_caseName, patch) => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn(),
      copyPublishedTopicExerciseIntoOwnedTopic: jest.fn(),
    };
    const useCase = new CopyPublishedTopicExerciseToTopicUseCase(repository);

    await expect(useCase.execute({ ...validCommand, ...patch })).rejects.toThrow();
    expect(repository.copyPublishedTopicExerciseIntoOwnedTopic).not.toHaveBeenCalled();
  });
});
