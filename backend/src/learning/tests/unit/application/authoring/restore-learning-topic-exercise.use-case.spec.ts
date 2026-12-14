import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import type { RestoreLearningTopicExerciseCommand } from '../../../../application/commands/authoring/restore-learning-topic-exercise.command';
import type { LearningTopicExerciseRemovalRepositoryPort } from '../../../../application/ports/authoring/learning-topic-exercise-removal.repository.port';
import { RestoreLearningTopicExerciseUseCase } from '../../../../application/use-cases/authoring/restore-learning-topic-exercise.use-case';

describe('RestoreLearningTopicExerciseUseCase', () => {
  const validCommand: RestoreLearningTopicExerciseCommand = {
    actorUserId: 'owner-1',
    topicId: 'topic-1',
    testId: 'test-1',
    expectedRevision: 2,
    operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
  };
  const restoreToOwnedTopic: jest.MockedFunction<
    LearningTopicExerciseRemovalRepositoryPort['restoreToOwnedTopic']
  > = jest.fn();
  const useCase = new RestoreLearningTopicExerciseUseCase({
    removeFromOwnedTopic: jest.fn(),
    restoreToOwnedTopic,
  });

  beforeEach(() => jest.clearAllMocks());

  it('should_restore_a_valid_exercise_to_the_owned_topic_draft', async () => {
    const result = { topicId: 'topic-1', testId: 'test-1', revision: 3 };
    restoreToOwnedTopic.mockResolvedValue(result);

    await expect(useCase.execute(validCommand)).resolves.toEqual(result);
    expect(restoreToOwnedTopic).toHaveBeenCalledWith(validCommand);
  });

  const invalidCases: readonly [RestoreLearningTopicExerciseCommand, string][] = [
    [{ ...validCommand, actorUserId: '' }, LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED],
    [{ ...validCommand, topicId: '' }, LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET],
    [{ ...validCommand, testId: '' }, LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID],
    [
      { ...validCommand, expectedRevision: -1 },
      LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE,
    ],
    [{ ...validCommand, operationId: 'invalid' }, LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID],
  ];

  it.each(invalidCases)('should_reject_invalid_restore_input', (command, message) => {
    expect(() => useCase.execute(command)).toThrow(message);
    expect(restoreToOwnedTopic).not.toHaveBeenCalled();
  });
});
