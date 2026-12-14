import type { LearningAuthoringTicketPort } from '../../../../application/ports/authoring/learning-authoring-ticket.port';
import { createAuthoringClaims } from '../../../fixtures/learning-operation-tickets';
import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { PublishLearningTestCommand } from '../../../../application/commands/authoring/publish-learning-test.command';
import type { LearningTestPublicationRepositoryPort } from '../../../../application/ports/authoring/learning-test-publication.repository.port';
import { PublishLearningTestUseCase } from '../../../../application/use-cases/authoring/publish-learning-test.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('PublishLearningTestUseCase', () => {
  let repository: jest.Mocked<LearningTestPublicationRepositoryPort>;
  let useCase: PublishLearningTestUseCase;

  const command: PublishLearningTestCommand = {
    testId: 'test-1',
    ticket: 'signed-ticket',
    actorUserId: 'user-1',
    expectedRevision: 0,
  };

  const claims = createAuthoringClaims(
    { operationName: 'PUBLISH_TEST', testId: 'test-1', revision: 0 },
    'user-1',
  );
  let tickets: jest.Mocked<LearningAuthoringTicketPort>;

  beforeEach(() => {
    tickets = {
      issueAuthoringTicket: jest.fn(),
      verifyAuthoringTicket: jest.fn().mockReturnValue(claims),
    };
    repository = { publishOwnedTest: jest.fn() };
    useCase = new PublishLearningTestUseCase(repository, tickets);
  });

  it('should_publish_the_expected_revision_for_the_actor', async () => {
    const published = { testId: 'test-1', versionNumber: 1 };
    repository.publishOwnedTest.mockResolvedValue(published);

    const result = await useCase.execute(command);

    expect(repository.publishOwnedTest).toHaveBeenCalledTimes(1);
    expect(repository.publishOwnedTest).toHaveBeenCalledWith({
      claims,
      testId: 'test-1',
      actorUserId: 'user-1',
      expectedRevision: 0,
    });
    expect(result).toBe(published);
  });

  it.each([-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'should_reject_before_publishing_when_revision_is_invalid_%s',
    async (expectedRevision) => {
      const operation = useCase.execute({ ...command, expectedRevision });

      await expect(operation).rejects.toBeInstanceOf(BadRequestException);
      await expect(operation).rejects.toThrow(
        LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE,
      );
      expect(repository.publishOwnedTest).not.toHaveBeenCalled();
    },
  );

  it('should_propagate_repository_errors', async () => {
    const error = new Error('Publication failed');
    repository.publishOwnedTest.mockRejectedValue(error);

    await expect(useCase.execute(command)).rejects.toBe(error);
  });
});
