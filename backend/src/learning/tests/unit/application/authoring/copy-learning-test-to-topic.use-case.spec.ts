import type { LearningTopicExerciseCopyRepositoryPort } from '../../../../application/ports/authoring/learning-topic-exercise-copy.repository.port';
import type { CopyLearningTestToTopicCommand } from '../../../../application/commands/authoring/copy-learning-test-to-topic.command';
import { CopyLearningTestToTopicUseCase } from '../../../../application/use-cases/authoring/copy-learning-test-to-topic.use-case';

const validCommand: CopyLearningTestToTopicCommand = {
  actorUserId: 'user-1',
  topicId: 'topic-1',
  sourceTestId: 'source-1',
  sourceSnapshot: 'PUBLISHED',
  expectedSourceRevision: 0,
  expectedTopicRevision: 0,
  operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
};

describe('CopyLearningTestToTopicUseCase', () => {
  it('should_copy_the_requested_source_snapshot_into_the_owned_topic', async () => {
    const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
      copyIntoOwnedTopic: jest.fn().mockResolvedValue({
        topicId: 'topic-1',
        testId: 'copy-1',
        revision: 4,
      }),
      copyPublishedTopicExerciseIntoOwnedTopic: jest.fn(),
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

  it.each([
    [
      'negative_topic_revision',
      { expectedTopicRevision: -1 },
      'Expected revision must be a non-negative integer',
    ],
    [
      'negative_source_revision',
      { sourceSnapshot: 'DRAFT', expectedSourceRevision: -1 },
      'Expected revision must be a non-negative integer',
    ],
    ['invalid_operation_id', { operationId: 'not-a-uuid' }, 'Learning operation ID must be a UUID'],
    ['invalid_source_id', { sourceTestId: '' }, 'Learning copy source ID is invalid'],
  ] as const)(
    'should_reject_%s_before_calling_the_repository',
    async (_caseName, patch, expectedError) => {
      const repository: jest.Mocked<LearningTopicExerciseCopyRepositoryPort> = {
        copyIntoOwnedTopic: jest.fn(),
        copyPublishedTopicExerciseIntoOwnedTopic: jest.fn(),
      };
      const useCase = new CopyLearningTestToTopicUseCase(repository);

      await expect(useCase.execute({ ...validCommand, ...patch })).rejects.toThrow(expectedError);
      expect(repository.copyIntoOwnedTopic).not.toHaveBeenCalled();
    },
  );
});
