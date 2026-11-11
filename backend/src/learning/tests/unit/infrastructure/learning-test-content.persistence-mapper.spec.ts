import { parseLearningOpeningReceiptOutcome } from '../../../infrastructure/persistence/mappers/learning-receipt.persistence-mapper';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  toLearningTestDraftContentFromPersistence,
  toPublishedLearningTestVersionFromPersistence,
} from '../../../infrastructure/persistence/mappers/learning-test-content.persistence-mapper';

function document(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  } as const;
}

const persistedContent = {
  schemaVersion: 1,
  title: 'Stored test',
  description: 'Persistence mapper fixture',
  groups: [
    {
      groupKey: 'group-1',
      title: 'First group',
      instruction: document('Choose one'),
      material: document(''),
      questions: [
        {
          questionKey: 'question-1',
          kind: 'SINGLE_CHOICE',
          prompt: document('Which option?'),
          configuration: {
            options: [
              { optionId: 'option-a', label: document('A') },
              { optionId: 'option-b', label: document('B') },
            ],
          },
          solution: { correctOptionId: 'option-a' },
          explanation: document('A is correct'),
        },
      ],
    },
  ],
} as const;

describe('Learning test content persistence mapper', () => {
  it('should_map_persisted_draft_keys_and_configuration_to_domain_content', () => {
    const draft = toLearningTestDraftContentFromPersistence(persistedContent);

    expect(draft.groups[0]?.groupId).toBe('group-1');
    expect(draft.groups[0]?.questions[0]?.questionId).toBe('question-1');
    expect(draft.groups[0]?.questions[0]?.options[0]?.optionId).toBe('option-a');
  });

  it('should_decode_a_persisted_version_before_returning_published_content', () => {
    const version = toPublishedLearningTestVersionFromPersistence({
      id: 'version-1',
      ...persistedContent,
    });

    expect(version.id).toBe('version-1');
    expect(version.content.groups[0]?.questions[0]?.solution.correctOptionId).toBe('option-a');
  });

  it('should_translate_invalid_persisted_json_to_a_storage_error', () => {
    expect(() =>
      toLearningTestDraftContentFromPersistence(
        { ...persistedContent, groups: [{ groupKey: 'missing-fields' }] },
        LEARNING_ERRORS.INVALID_STORED_TEST_DRAFT,
      ),
    ).toThrow(new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_DRAFT));
  });

  it('should_reject_receipt_outcomes_without_an_opening_id', () => {
    expect(() => parseLearningOpeningReceiptOutcome({ openingId: '' })).toThrow(
      new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT),
    );
  });
});
