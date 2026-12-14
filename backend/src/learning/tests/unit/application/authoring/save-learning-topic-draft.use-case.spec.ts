import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import type { LearningTopicDraftRepositoryPort } from '../../../../application/ports/authoring/learning-topic-draft.repository.port';
import type { SaveLearningTopicDraftCommand } from '../../../../application/commands/authoring/save-learning-topic-draft.command';
import { SaveLearningTopicDraftUseCase } from '../../../../application/use-cases/authoring/save-learning-topic-draft.use-case';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

describe('SaveLearningTopicDraftUseCase', () => {
  const command: SaveLearningTopicDraftCommand = {
    topicId: 'topic-1',
    actorUserId: 'user-1',
    expectedRevision: 0,
    content: {
      schemaVersion: 1,
      title: '',
      description: '',
      englishLevel: null,
      materials: { schemaVersion: 1, type: 'doc', content: [] },
    },
  };

  it('should_validate_and_save_the_topic_draft_at_the_expected_revision', async () => {
    const repository: jest.Mocked<LearningTopicDraftRepositoryPort> = {
      saveOwnedDraft: jest.fn().mockResolvedValue({ topicId: 'topic-1', revision: 1 }),
    };
    const useCase = new SaveLearningTopicDraftUseCase(repository);

    await expect(useCase.execute(command)).resolves.toEqual({ topicId: 'topic-1', revision: 1 });
    expect(repository.saveOwnedDraft).toHaveBeenCalledWith({
      topicId: 'topic-1',
      actorUserId: 'user-1',
      expectedRevision: 0,
      content: command.content,
    });
  });

  it('should_forward_a_valid_exercise_order_to_the_repository', async () => {
    const repository: jest.Mocked<LearningTopicDraftRepositoryPort> = {
      saveOwnedDraft: jest.fn().mockResolvedValue({ topicId: 'topic-1', revision: 1 }),
    };
    const useCase = new SaveLearningTopicDraftUseCase(repository);
    const orderedCommand = Object.assign({}, command, {
      exerciseOrder: ['test-2', 'test-1'],
    });

    await useCase.execute(orderedCommand);

    expect(repository.saveOwnedDraft).toHaveBeenCalledWith({
      topicId: 'topic-1',
      actorUserId: 'user-1',
      expectedRevision: 0,
      content: command.content,
      exerciseOrder: ['test-2', 'test-1'],
    });
  });

  it('should_reject_duplicate_exercise_ids_before_writing', async () => {
    const repository: jest.Mocked<LearningTopicDraftRepositoryPort> = {
      saveOwnedDraft: jest.fn(),
    };
    const useCase = new SaveLearningTopicDraftUseCase(repository);

    await expect(
      useCase.execute(Object.assign({}, command, { exerciseOrder: ['test-1', 'test-1'] })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.saveOwnedDraft).not.toHaveBeenCalled();
  });

  it('should_reject_exercise_orders_over_the_topic_limit_before_writing', async () => {
    const repository: jest.Mocked<LearningTopicDraftRepositoryPort> = {
      saveOwnedDraft: jest.fn(),
    };
    const useCase = new SaveLearningTopicDraftUseCase(repository);

    await expect(
      useCase.execute(
        Object.assign({}, command, {
          exerciseOrder: Array.from({ length: 51 }, (_, index) => `test-${index}`),
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.saveOwnedDraft).not.toHaveBeenCalled();
  });

  it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'should_reject_before_writing_when_expected_revision_is_invalid_%s',
    async (expectedRevision) => {
      const repository: jest.Mocked<LearningTopicDraftRepositoryPort> = {
        saveOwnedDraft: jest.fn(),
      };
      const useCase = new SaveLearningTopicDraftUseCase(repository);

      await expect(useCase.execute({ ...command, expectedRevision })).rejects.toThrow(
        LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE,
      );
      expect(repository.saveOwnedDraft).not.toHaveBeenCalled();
    },
  );

  it('should_reject_invalid_topic_content_before_writing', async () => {
    const repository: jest.Mocked<LearningTopicDraftRepositoryPort> = {
      saveOwnedDraft: jest.fn(),
    };
    const useCase = new SaveLearningTopicDraftUseCase(repository);

    await expect(
      useCase.execute({
        ...command,
        content: {
          schemaVersion: 1,
          title: '',
          description: '',
          englishLevel: null,
          materials: { schemaVersion: 1, type: 'doc', content: [] },
          ownerUserId: 'forged',
        },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.saveOwnedDraft).not.toHaveBeenCalled();
  });
});
