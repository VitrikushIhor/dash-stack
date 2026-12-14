import { InternalErrorException } from '@common/exceptions/domain.exception';
import { EMPTY_LEARNING_DOCUMENT } from '../../../../domain/documents/empty-learning-document';
import { LEARNING_TOPIC_CONTENT_LIMITS } from '../../../../domain/topics/learning-topic-content-limits';
import { LEARNING_TOPIC_DRAFT_SCHEMA_VERSION } from '../../../../domain/topics/learning-topic-schema-version';
import { toLearningTopicDraftContentFromPersistence } from '../../../../infrastructure/persistence/mappers/learning-topic-draft.persistence-mapper';

const storedDraft = {
  schemaVersion: LEARNING_TOPIC_DRAFT_SCHEMA_VERSION,
  title: 'Present simple',
  description: '',
  englishLevel: null,
  materials: EMPTY_LEARNING_DOCUMENT,
};

describe('toLearningTopicDraftContentFromPersistence', () => {
  it('should_return_valid_stored_topic_draft_content', () => {
    expect(toLearningTopicDraftContentFromPersistence(storedDraft)).toEqual(storedDraft);
  });

  it('should_report_invalid_stored_topic_drafts_as_internal_errors', () => {
    const overLimitTitle = 'a'.repeat(LEARNING_TOPIC_CONTENT_LIMITS.TITLE_GRAPHEMES + 1);

    expect(() =>
      toLearningTopicDraftContentFromPersistence({ ...storedDraft, title: overLimitTitle }),
    ).toThrow(InternalErrorException);
  });
});
