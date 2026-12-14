import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type {
  ResolveLearningModerationCaseCommand,
  ResolveLearningModerationCaseRequest,
} from '../../../../application/commands/content-moderation/resolve-learning-moderation-case.command';
import type { ResolvedLearningModerationCase } from '../../../../application/dto/content-moderation/resolved-learning-moderation-case';
import type { LearningModerationCaseResolverPort } from '../../../../application/ports/content-moderation/learning-moderation-case-resolver.port';
import { ResolveLearningModerationCaseUseCase } from '../../../../application/use-cases/content-moderation/resolve-learning-moderation-case.use-case';

describe('ResolveLearningModerationCaseUseCase', () => {
  const command: ResolveLearningModerationCaseRequest = {
    actorUserId: 'moderator-2',
    caseId: 'case-1',
    reason: 'Evidence reviewed and restriction no longer applies',
    confirmation: 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION',
    idempotencyKey: 'f9bd4ccf-f33c-46dc-b9b0-143224d9d4d5',
    requestId: 'b197e583-7939-4bcc-a90b-b94f82c1a70d',
  };
  const resolved: ResolvedLearningModerationCase = {
    caseId: 'case-1',
    state: 'CLOSED',
    closedAt: new Date('2026-12-08T00:00:00.000Z'),
    evidenceExpiresAt: new Date('2027-01-07T00:00:00.000Z'),
    liftedTestRestrictionCount: 2,
    liftedTopicRestrictionCount: 0,
  };
  let resolver: jest.Mocked<LearningModerationCaseResolverPort>;
  let useCase: ResolveLearningModerationCaseUseCase;

  beforeEach(() => {
    resolver = {
      resolveCase: jest.fn<
        Promise<ResolvedLearningModerationCase>,
        [ResolveLearningModerationCaseCommand]
      >(),
    };
    resolver.resolveCase.mockResolvedValue(resolved);
    useCase = new ResolveLearningModerationCaseUseCase(resolver);
  });

  it('should_resolve_a_confirmed_case_with_actor_and_idempotency_context', async () => {
    await expect(useCase.execute(command)).resolves.toEqual(resolved);
    expect(resolver.resolveCase).toHaveBeenCalledWith({
      actorUserId: command.actorUserId,
      caseId: command.caseId,
      reason: command.reason,
      idempotencyKey: command.idempotencyKey,
      requestId: command.requestId,
    });
  });

  it('should_reject_an_invalid_confirmation_without_calling_the_resolver', async () => {
    await expect(useCase.execute({ ...command, confirmation: 'CONFIRM' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(resolver.resolveCase).not.toHaveBeenCalled();
  });

  it('should_reject_a_reason_outside_the_moderation_policy', async () => {
    await expect(useCase.execute({ ...command, reason: 'short' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(resolver.resolveCase).not.toHaveBeenCalled();
  });
});
