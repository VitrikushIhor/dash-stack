import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import {
  LEARNING_TOPIC_DELETION_CHOICE,
  type DeleteLearningTopicCommand,
} from '../../../../application/commands/authoring/delete-learning-topic.command';
import type { LearningTopicDeletionPort } from '../../../../application/ports/authoring/learning-topic-deletion.port';
import { DeleteLearningTopicUseCase } from '../../../../application/use-cases/authoring/delete-learning-topic.use-case';

describe('DeleteLearningTopicUseCase', () => {
  const deleteOwnedTopic: jest.MockedFunction<LearningTopicDeletionPort['deleteOwnedTopic']> =
    jest.fn();
  const useCase = new DeleteLearningTopicUseCase({ deleteOwnedTopic });
  const command: DeleteLearningTopicCommand = {
    actorUserId: 'owner-1',
    topicId: 'topic-1',
    expectedRevision: 3,
    choice: LEARNING_TOPIC_DELETION_CHOICE.KEEP_PRIVATE,
    operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7',
  };

  beforeEach(() => jest.clearAllMocks());

  it.each(Object.values(LEARNING_TOPIC_DELETION_CHOICE))(
    'should_delegate_a_valid_%s_deletion_choice',
    async (choice) => {
      const result = {
        topicId: command.topicId,
        deletedAt: new Date('2026-12-08T10:00:00.000Z'),
        detachedExerciseCount: 2,
        deletedExerciseCount: choice === LEARNING_TOPIC_DELETION_CHOICE.DELETE ? 2 : 0,
      };
      deleteOwnedTopic.mockResolvedValue(result);

      await expect(useCase.execute({ ...command, choice })).resolves.toEqual(result);
      expect(deleteOwnedTopic).toHaveBeenCalledWith({ ...command, choice });
    },
  );

  const invalidCases: readonly [DeleteLearningTopicCommand, string][] = [
    [{ ...command, actorUserId: '' }, LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED],
    [{ ...command, topicId: '' }, LEARNING_ERRORS.INVALID_TOPIC_ID],
    [{ ...command, topicId: 'x'.repeat(257) }, LEARNING_ERRORS.INVALID_TOPIC_ID],
    [{ ...command, expectedRevision: -1 }, LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE],
    [
      { ...command, choice: 'ARCHIVE' as DeleteLearningTopicCommand['choice'] },
      LEARNING_ERRORS.INVALID_TOPIC_DELETION_CHOICE,
    ],
    [{ ...command, operationId: 'invalid' }, LEARNING_ERRORS.INVALID_LEARNING_OPERATION_ID],
  ];

  it.each(invalidCases)('should_reject_invalid_deletion_input', (input, message) => {
    expect(() => useCase.execute(input)).toThrow(message);
    expect(deleteOwnedTopic).not.toHaveBeenCalled();
  });
});
