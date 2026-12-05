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
    const question = draft.groups[0]?.questions[0];

    expect(draft.groups[0]?.groupId).toBe('group-1');
    expect(question?.questionId).toBe('question-1');
    if (question?.kind !== 'SINGLE_CHOICE') throw new Error('Expected single-choice question');
    expect(question.options[0]?.optionId).toBe('option-a');
  });

  it('should_decode_a_persisted_version_before_returning_published_content', () => {
    const version = toPublishedLearningTestVersionFromPersistence({
      id: 'version-1',
      ...persistedContent,
    });

    expect(version.id).toBe('version-1');
    const question = version.content.groups[0]?.questions[0];
    if (question?.kind !== 'SINGLE_CHOICE') throw new Error('Expected single-choice question');
    expect(question.solution.correctOptionId).toBe('option-a');
  });

  it('should_round_trip_text_configuration_and_accepted_answers', () => {
    const textContent = {
      ...persistedContent,
      groups: [
        {
          ...persistedContent.groups[0],
          questions: [
            {
              questionKey: 'text-question',
              kind: 'TEXT',
              prompt: document('Write an answer'),
              configuration: {},
              solution: { acceptedAnswers: ['Will', 'be going to'] },
              explanation: document('Explanation'),
            },
          ],
        },
      ],
    };
    const draft = toLearningTestDraftContentFromPersistence(textContent);
    const draftQuestion = draft.groups[0]?.questions[0];

    if (draftQuestion?.kind !== 'TEXT') throw new Error('Expected text question');
    expect(draftQuestion.configuration).toEqual({});
    expect(draftQuestion.solution.acceptedAnswers).toEqual(['Will', 'be going to']);

    const version = toPublishedLearningTestVersionFromPersistence({
      id: 'text-version',
      ...textContent,
    });
    const publishedQuestion = version.content.groups[0]?.questions[0];

    if (publishedQuestion?.kind !== 'TEXT') throw new Error('Expected text question');
    expect(publishedQuestion.solution.acceptedAnswers).toEqual(['Will', 'be going to']);
  });

  it('should_round_trip_multiple_choice_options_and_correct_answers', () => {
    const multipleChoiceContent = {
      ...persistedContent,
      groups: [
        {
          ...persistedContent.groups[0],
          questions: [
            {
              questionKey: 'multiple-question',
              kind: 'MULTIPLE_CHOICE',
              prompt: document('Select all that apply.'),
              configuration: {
                options: [
                  { optionId: 'option-a', label: document('A') },
                  { optionId: 'option-b', label: document('B') },
                  { optionId: 'option-c', label: document('C') },
                ],
              },
              solution: { correctOptionIds: ['option-a', 'option-c'] },
              explanation: document('A and C are correct.'),
            },
          ],
        },
      ],
    };
    const draft = toLearningTestDraftContentFromPersistence(multipleChoiceContent);
    const draftQuestion = draft.groups[0]?.questions[0];

    if (draftQuestion?.kind !== 'MULTIPLE_CHOICE') {
      throw new Error('Expected multiple-choice question');
    }
    expect(draftQuestion.configuration.options.map((option) => option.optionId)).toEqual([
      'option-a',
      'option-b',
      'option-c',
    ]);
    expect(draftQuestion.solution.correctOptionIds).toEqual(['option-a', 'option-c']);

    const version = toPublishedLearningTestVersionFromPersistence({
      id: 'multiple-version',
      ...multipleChoiceContent,
    });
    const publishedQuestion = version.content.groups[0]?.questions[0];

    if (publishedQuestion?.kind !== 'MULTIPLE_CHOICE') {
      throw new Error('Expected published multiple-choice question');
    }
    expect(publishedQuestion.solution.correctOptionIds).toEqual(['option-a', 'option-c']);
  });

  it('should_round_trip_matching_collections_and_partial_draft_pairs', () => {
    const matchingContent = {
      ...persistedContent,
      groups: [
        {
          ...persistedContent.groups[0],
          questions: [
            {
              questionKey: 'matching-question',
              kind: 'MATCHING',
              prompt: document(''),
              configuration: {
                left: [
                  { elementId: 'left-a', label: document('cat') },
                  { elementId: 'left-b', label: document('dog') },
                ],
                right: [
                  { elementId: 'right-a', label: document('кіт') },
                  { elementId: 'right-b', label: document('собака') },
                ],
              },
              solution: { pairs: [{ leftId: 'left-a', rightId: 'right-a' }] },
              explanation: document('Match the labels.'),
            },
          ],
        },
      ],
    };

    const draft = toLearningTestDraftContentFromPersistence(matchingContent);
    const draftQuestion = draft.groups[0]?.questions[0];
    if (draftQuestion?.kind !== 'MATCHING') throw new Error('Expected matching question');
    expect(draftQuestion.solution.pairs).toEqual([{ leftId: 'left-a', rightId: 'right-a' }]);

    const version = toPublishedLearningTestVersionFromPersistence({
      id: 'matching-version',
      ...matchingContent,
      groups: matchingContent.groups.map((group) => ({
        ...group,
        questions: group.questions.map((question) => ({
          ...question,
          solution: {
            pairs: [
              { leftId: 'left-a', rightId: 'right-a' },
              { leftId: 'left-b', rightId: 'right-b' },
            ],
          },
        })),
      })),
    });
    const publishedQuestion = version.content.groups[0]?.questions[0];
    if (publishedQuestion?.kind !== 'MATCHING') {
      throw new Error('Expected published matching question');
    }
    expect(publishedQuestion.solution.pairs).toHaveLength(2);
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
