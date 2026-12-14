import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL,
  type RemoveLearningTopicExerciseCommand,
} from '../../../../application/commands/authoring/remove-learning-topic-exercise.command';
import {
  LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT,
  type LearningTopicExerciseRemovalRepositoryPort,
} from '../../../../application/ports/authoring/learning-topic-exercise-removal.repository.port';
import { RemoveLearningTopicExerciseUseCase } from '../../../../application/use-cases/authoring/remove-learning-topic-exercise.use-case';

describe('RemoveLearningTopicExerciseUseCase', () => {
  const validCommand: RemoveLearningTopicExerciseCommand = {
    actorUserId: 'owner-1',
    topicId: 'topic-1',
    testId: 'test-1',
    expectedRevision: 2,
    choice: LEARNING_TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE,
    operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
  };
  const removeFromOwnedTopic: jest.MockedFunction<
    LearningTopicExerciseRemovalRepositoryPort['removeFromOwnedTopic']
  > = jest.fn();
  const useCase = new RemoveLearningTopicExerciseUseCase({
    removeFromOwnedTopic,
    restoreToOwnedTopic: jest.fn(),
  });

  beforeEach(() => jest.clearAllMocks());

  it('should_delegate_a_valid_removal_to_the_repository', async () => {
    const result = {
      topicId: validCommand.topicId,
      testId: validCommand.testId,
      revision: 3,
      result: LEARNING_TOPIC_EXERCISE_REMOVAL_RESULT.KEPT_PRIVATE,
    };
    removeFromOwnedTopic.mockResolvedValue(result);

    await expect(useCase.execute(validCommand)).resolves.toEqual(result);
    expect(removeFromOwnedTopic).toHaveBeenCalledWith(validCommand);
  });

  const invalidCases: readonly [RemoveLearningTopicExerciseCommand, string][] = [
    [{ ...validCommand, actorUserId: '' }, LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED],
    [{ ...validCommand, topicId: '' }, LEARNING_ERRORS.INVALID_LEARNING_COPY_TARGET],
    [{ ...validCommand, testId: '' }, LEARNING_ERRORS.INVALID_LEARNING_COPY_SOURCE_ID],
    [
      { ...validCommand, expectedRevision: -1 },
      LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE,
    ],
    [{ ...validCommand, operationId: 'invalid' }, LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID],
  ];

  it.each(invalidCases)('should_reject_invalid_removal_input', (command, message) => {
    expect(() => useCase.execute(command)).toThrow(message);
    expect(removeFromOwnedTopic).not.toHaveBeenCalled();
  });
});
