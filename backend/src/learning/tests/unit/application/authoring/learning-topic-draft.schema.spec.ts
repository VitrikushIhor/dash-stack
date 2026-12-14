import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { parseLearningTopicDraft } from '../../../../application/validation/authoring/learning-topic-draft.schema';
import type { LearningTopicDraftContent } from '../../../../domain/topics/learning-topic-content.types';

const emptyDocument = { schemaVersion: 1, type: 'doc', content: [] } as const;

function topicDraft(overrides: Partial<LearningTopicDraftContent> = {}): LearningTopicDraftContent {
  return {
    schemaVersion: 1,
    title: '',
    description: '',
    englishLevel: null,
    materials: emptyDocument,
    ...overrides,
  };
}

describe('parseLearningTopicDraft', () => {
  it('should_accept_an_incomplete_topic_draft_and_return_validated_materials', () => {
    const draft = topicDraft({
      title: 'Future forms',
      englishLevel: 'B1',
      materials: {
        schemaVersion: 1,
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Rules' }] }],
      },
    });

    expect(parseLearningTopicDraft(draft)).toEqual(draft);
  });

  it('should_accept_a_title_at_the_visible_grapheme_limit', () => {
    const draft = topicDraft({ title: '😀'.repeat(200) });

    expect(parseLearningTopicDraft(draft).title).toBe(draft.title);
  });

  it.each([
    {
      reason: 'unsupported_level',
      input: { ...topicDraft(), englishLevel: 'C3' },
      error: LEARNING_ERRORS.INVALID_TOPIC_LEVEL,
    },
    {
      reason: 'title_over_limit',
      input: topicDraft({ title: 'x'.repeat(201) }),
      error: LEARNING_ERRORS.TOPIC_TITLE_LIMIT_EXCEEDED,
    },
    {
      reason: 'description_over_limit',
      input: topicDraft({ description: 'x'.repeat(2_001) }),
      error: LEARNING_ERRORS.TOPIC_DESCRIPTION_LIMIT_EXCEEDED,
    },
    {
      reason: 'materials_over_limit',
      input: topicDraft({
        materials: {
          schemaVersion: 1,
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x'.repeat(100_001) }] }],
        },
      }),
      error: LEARNING_ERRORS.TOPIC_MATERIALS_LIMIT_EXCEEDED,
    },
  ])('should_reject_the_topic_draft_when_$reason', ({ input, error }) => {
    expect(() => parseLearningTopicDraft(input)).toThrow(BadRequestException);
    expect(() => parseLearningTopicDraft(input)).toThrow(error);
  });

  it('should_reject_unexpected_fields_before_persistence', () => {
    expect(() => parseLearningTopicDraft({ ...topicDraft(), ownerUserId: 'forged' })).toThrow(
      BadRequestException,
    );
  });
});
