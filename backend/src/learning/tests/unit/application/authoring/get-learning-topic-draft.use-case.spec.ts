import type { LearningTopicDraftReaderPort } from '../../../../application/ports/authoring/learning-topic-draft-reader.port';
import { GetLearningTopicDraftUseCase } from '../../../../application/use-cases/authoring/get-learning-topic-draft.use-case';

describe('GetLearningTopicDraftUseCase', () => {
  it('should_return_the_topic_draft_for_the_authenticated_owner', async () => {
    const draft = {
      topicId: 'topic-1',
      revision: 2,
      accessRevision: 0,
      content: {
        schemaVersion: 1 as const,
        title: 'Future forms',
        description: '',
        englishLevel: 'B1' as const,
        materials: { schemaVersion: 1 as const, type: 'doc' as const, content: [] },
      },
    };
    const reader: jest.Mocked<LearningTopicDraftReaderPort> = {
      getOwnedDraft: jest.fn().mockResolvedValue(draft),
    };
    const useCase = new GetLearningTopicDraftUseCase(reader);

    await expect(useCase.execute({ topicId: 'topic-1', actorUserId: 'user-1' })).resolves.toBe(
      draft,
    );
    expect(reader.getOwnedDraft).toHaveBeenCalledWith({
      topicId: 'topic-1',
      actorUserId: 'user-1',
    });
  });
});
