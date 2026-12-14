import {
  BadRequestException,
  ConflictException,
} from '../../../../../common/exceptions/domain.exception';
import type { SaveLearningTestDraftCommand } from '../../../../application/commands/authoring/save-learning-test-draft.command';
import type { LearningTestDraftRepositoryPort } from '../../../../application/ports/authoring/learning-test-draft.repository.port';
import { SaveLearningTestDraftUseCase } from '../../../../application/use-cases/authoring/save-learning-test-draft.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('SaveLearningTestDraftUseCase', () => {
  let repository: jest.Mocked<LearningTestDraftRepositoryPort>;
  let useCase: SaveLearningTestDraftUseCase;

  const content = { schemaVersion: 1, title: '', description: '', groups: [] };
  const command: SaveLearningTestDraftCommand = {
    testId: 'test-1',
    actorUserId: 'user-1',
    expectedRevision: 0,
    content,
  };

  beforeEach(() => {
    repository = { saveOwnedDraft: jest.fn() };
    useCase = new SaveLearningTestDraftUseCase(repository);
  });

  it('should_save_decoded_incomplete_content_when_the_command_is_valid', async () => {
    const saved = { testId: 'test-1', revision: 1 };
    repository.saveOwnedDraft.mockResolvedValue(saved);

    const result = await useCase.execute(command);

    expect(repository.saveOwnedDraft).toHaveBeenCalledTimes(1);
    expect(repository.saveOwnedDraft).toHaveBeenCalledWith({
      testId: 'test-1',
      actorUserId: 'user-1',
      expectedRevision: 0,
      content,
    });
    expect(repository.saveOwnedDraft.mock.calls[0][0].content).not.toBe(content);
    expect(result).toBe(saved);
  });

  it('should_forward_the_expected_revision_when_saving_an_existing_draft', async () => {
    repository.saveOwnedDraft.mockResolvedValue({ testId: 'test-1', revision: 8 });

    const result = await useCase.execute({ ...command, expectedRevision: 7 });

    expect(repository.saveOwnedDraft).toHaveBeenCalledWith(
      expect.objectContaining({ expectedRevision: 7 }),
    );
    expect(result).toEqual({ testId: 'test-1', revision: 8 });
  });

  it.each([-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'should_reject_before_writing_when_revision_is_invalid_%s',
    async (expectedRevision) => {
      const operation = useCase.execute({ ...command, expectedRevision });

      await expect(operation).rejects.toBeInstanceOf(BadRequestException);
      await expect(operation).rejects.toThrow(
        LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE,
      );
      expect(repository.saveOwnedDraft).not.toHaveBeenCalled();
    },
  );

  it.each([
    { reason: 'null_content', input: null },
    { reason: 'missing_fields', input: {} },
    { reason: 'unsupported_version', input: { ...content, schemaVersion: 2 } },
    { reason: 'unexpected_owner_field', input: { ...content, ownerUserId: 'forged' } },
  ])('should_reject_before_writing_when_content_has_$reason', async ({ input }) => {
    await expect(useCase.execute({ ...command, content: input })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.saveOwnedDraft).not.toHaveBeenCalled();
  });

  it.each([
    { reason: 'revision_conflict', error: new ConflictException('Draft revision changed') },
    { reason: 'storage_failure', error: new Error('Database unavailable') },
  ])('should_propagate_the_original_error_when_repository_reports_$reason', async ({ error }) => {
    repository.saveOwnedDraft.mockRejectedValue(error);

    await expect(useCase.execute(command)).rejects.toBe(error);
    expect(repository.saveOwnedDraft).toHaveBeenCalledTimes(1);
  });
});
