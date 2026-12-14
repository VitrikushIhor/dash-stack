import type { LearningAuthoringTicketPort } from '../../../../application/ports/authoring/learning-authoring-ticket.port';
import { createAuthoringClaims } from '../../../fixtures/learning-operation-tickets';
import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { ChangeLearningTopicVisibilityCommand } from '../../../../application/commands/authoring/change-learning-topic-visibility.command';
import type { LearningTopicVisibilityRepositoryPort } from '../../../../application/ports/authoring/learning-topic-visibility.repository.port';
import { ChangeLearningTopicVisibilityUseCase } from '../../../../application/use-cases/authoring/change-learning-topic-visibility.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../../domain/enums/learning-test-visibility';

describe('ChangeLearningTopicVisibilityUseCase', () => {
  let repository: jest.Mocked<LearningTopicVisibilityRepositoryPort>;
  let tickets: jest.Mocked<LearningAuthoringTicketPort>;
  let useCase: ChangeLearningTopicVisibilityUseCase;

  const command: ChangeLearningTopicVisibilityCommand = {
    topicId: 'topic-1',
    ticket: 'signed-ticket',
    actorUserId: 'user-1',
    visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
    expectedAccessRevision: 0,
  };

  const claims = createAuthoringClaims(
    {
      operationName: 'CHANGE_TOPIC_VISIBILITY',
      topicId: 'topic-1',
      revision: 0,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
    },
    'user-1',
  );

  beforeEach(() => {
    tickets = {
      issueAuthoringTicket: jest.fn(),
      verifyAuthoringTicket: jest.fn().mockReturnValue(claims),
    };
    repository = { changeOwnedTopicVisibility: jest.fn() };
    useCase = new ChangeLearningTopicVisibilityUseCase(repository, tickets);
  });

  it('should_change_visibility_for_the_authenticated_topic_owner', async () => {
    const changed = {
      topicId: 'topic-1',
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    };
    repository.changeOwnedTopicVisibility.mockResolvedValue(changed);

    await expect(useCase.execute(command)).resolves.toBe(changed);
    expect(tickets.verifyAuthoringTicket).toHaveBeenCalledWith(
      command.ticket,
      {
        operationName: 'CHANGE_TOPIC_VISIBILITY',
        topicId: 'topic-1',
        revision: 0,
        visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      },
      'user-1',
    );
    expect(repository.changeOwnedTopicVisibility).toHaveBeenCalledWith({
      topicId: command.topicId,
      actorUserId: command.actorUserId,
      visibility: command.visibility,
      expectedAccessRevision: command.expectedAccessRevision,
      claims,
    });
  });

  it.each(['INVALID', '', null, 1])(
    'should_reject_before_writing_when_visibility_is_invalid_%s',
    async (visibility) => {
      const operation = useCase.execute({
        ...command,
        visibility,
      } as ChangeLearningTopicVisibilityCommand);

      await expect(operation).rejects.toBeInstanceOf(BadRequestException);
      await expect(operation).rejects.toThrow(LEARNING_ERRORS.INVALID_TOPIC_VISIBILITY);
      expect(repository.changeOwnedTopicVisibility).not.toHaveBeenCalled();
      expect(tickets.verifyAuthoringTicket).not.toHaveBeenCalled();
    },
  );
});
