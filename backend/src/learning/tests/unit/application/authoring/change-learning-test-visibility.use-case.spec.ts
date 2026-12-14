import type { LearningAuthoringTicketPort } from '../../../../application/ports/authoring/learning-authoring-ticket.port';
import { createAuthoringClaims } from '../../../fixtures/learning-operation-tickets';
import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { ChangeLearningTestVisibilityCommand } from '../../../../application/commands/authoring/change-learning-test-visibility.command';
import type { LearningTestVisibilityRepositoryPort } from '../../../../application/ports/authoring/learning-test-visibility.repository.port';
import { ChangeLearningTestVisibilityUseCase } from '../../../../application/use-cases/authoring/change-learning-test-visibility.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../../domain/enums/learning-test-visibility';

describe('ChangeLearningTestVisibilityUseCase', () => {
  let repository: jest.Mocked<LearningTestVisibilityRepositoryPort>;
  let useCase: ChangeLearningTestVisibilityUseCase;

  const command: ChangeLearningTestVisibilityCommand = {
    testId: 'test-1',
    ticket: 'signed-ticket',
    actorUserId: 'user-1',
    visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
    expectedAccessRevision: 0,
  };

  const claims = createAuthoringClaims(
    {
      operationName: 'CHANGE_TEST_VISIBILITY',
      testId: 'test-1',
      revision: 0,
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
    },
    'user-1',
  );
  let tickets: jest.Mocked<LearningAuthoringTicketPort>;

  beforeEach(() => {
    tickets = {
      issueAuthoringTicket: jest.fn(),
      verifyAuthoringTicket: jest.fn().mockReturnValue(claims),
    };
    repository = { changeOwnedTestVisibility: jest.fn() };
    useCase = new ChangeLearningTestVisibilityUseCase(repository, tickets);
  });

  it('should_change_visibility_for_the_authenticated_owner', async () => {
    const changed = {
      testId: 'test-1',
      visibility: LEARNING_TEST_VISIBILITY.PUBLIC,
      accessRevision: 1,
    };
    repository.changeOwnedTestVisibility.mockResolvedValue(changed);

    await expect(useCase.execute(command)).resolves.toBe(changed);
    expect(repository.changeOwnedTestVisibility).toHaveBeenCalledWith({
      testId: command.testId,
      actorUserId: command.actorUserId,
      visibility: command.visibility,
      expectedAccessRevision: 0,
      claims,
    });
  });

  it.each(['INVALID', '', null, 1])(
    'should_reject_before_writing_when_visibility_is_invalid_%s',
    async (visibility) => {
      const operation = useCase.execute({
        ...command,
        visibility,
      } as ChangeLearningTestVisibilityCommand);

      await expect(operation).rejects.toBeInstanceOf(BadRequestException);
      await expect(operation).rejects.toThrow(LEARNING_ERRORS.INVALID_TEST_VISIBILITY);
      expect(repository.changeOwnedTestVisibility).not.toHaveBeenCalled();
    },
  );
});
