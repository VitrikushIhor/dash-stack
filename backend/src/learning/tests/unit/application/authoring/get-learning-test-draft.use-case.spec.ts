import {
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../../../common/exceptions/domain.exception';
import type { LearningTestDraftView } from '../../../../application/dto/authoring/learning-test-draft-view';
import type { LearningTestDraftReaderPort } from '../../../../application/ports/authoring/learning-test-draft-reader.port';
import { GetLearningTestDraftUseCase } from '../../../../application/use-cases/authoring/get-learning-test-draft.use-case';

describe('GetLearningTestDraftUseCase', () => {
  let reader: jest.Mocked<LearningTestDraftReaderPort>;
  let useCase: GetLearningTestDraftUseCase;

  beforeEach(() => {
    reader = { getOwnedDraft: jest.fn() };
    useCase = new GetLearningTestDraftUseCase(reader);
  });

  it('should_forward_test_and_actor_ids_and_return_the_draft_when_reader_succeeds', async () => {
    const draft: LearningTestDraftView = {
      testId: 'test-1',
      revision: 3,
      accessRevision: 0,
      visibility: null,
      topicId: null,
      content: {
        schemaVersion: 1,
        title: 'Future forms',
        description: 'Practice future forms',
        groups: [],
      },
    };
    reader.getOwnedDraft.mockResolvedValue(draft);

    const result = await useCase.execute({ testId: 'test-1', actorUserId: 'owner-1' });

    expect(reader.getOwnedDraft).toHaveBeenCalledTimes(1);
    expect(reader.getOwnedDraft).toHaveBeenCalledWith({
      testId: 'test-1',
      actorUserId: 'owner-1',
    });
    expect(result).toBe(draft);
  });

  it.each([
    { reason: 'unavailable_draft', error: new NotFoundException('Draft not found') },
    { reason: 'restricted_content', error: new ForbiddenException('Content restricted') },
    { reason: 'invalid_stored_content', error: new InternalErrorException('Invalid stored draft') },
    { reason: 'storage_failure', error: new Error('Database unavailable') },
  ])('should_propagate_the_original_error_when_reader_reports_$reason', async ({ error }) => {
    reader.getOwnedDraft.mockRejectedValue(error);

    await expect(useCase.execute({ testId: 'test-1', actorUserId: 'owner-1' })).rejects.toBe(error);
    expect(reader.getOwnedDraft).toHaveBeenCalledTimes(1);
  });
});
