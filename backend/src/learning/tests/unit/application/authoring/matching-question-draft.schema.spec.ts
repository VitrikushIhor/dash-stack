import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { parseMatchingQuestionDraft } from '../../../../application/validation/authoring/matching-question-draft.schema';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';

function document(text = '') {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
  };
}

function draft() {
  return {
    questionId: 'q-match',
    kind: QUESTION_TYPE.MATCHING,
    prompt: document(),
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
    explanation: document(),
  };
}

describe('parseMatchingQuestionDraft', () => {
  it('should_preserve_incomplete_assignments_in_a_draft', () => {
    expect(parseMatchingQuestionDraft(draft()).solution.pairs).toEqual([
      { leftId: 'left-a', rightId: 'right-a' },
    ]);
  });

  it('should_preserve_inline_marks_on_both_matching_sides', () => {
    const source = draft();
    const input = {
      ...source,
      configuration: {
        ...source.configuration,
        left: source.configuration.left.map((element, index) =>
          index === 0
            ? {
                ...element,
                label: {
                  ...element.label,
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'cat', marks: [{ type: 'bold' }] }],
                    },
                  ],
                },
              }
            : element,
        ),
        right: source.configuration.right.map((element, index) =>
          index === 0
            ? {
                ...element,
                label: {
                  ...element.label,
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'кіт', marks: [{ type: 'underline' }] }],
                    },
                  ],
                },
              }
            : element,
        ),
      },
    };

    const result = parseMatchingQuestionDraft(input);

    expect(result.configuration.left[0]?.label).toEqual(input.configuration.left[0]?.label);
    expect(result.configuration.right[0]?.label).toEqual(input.configuration.right[0]?.label);
  });

  it('should_reject_duplicate_ids_and_unknown_pair_references', () => {
    const duplicateLeft = draft();
    duplicateLeft.configuration.left[1] = {
      elementId: 'left-a',
      label: document('dog'),
    };
    expect(() => parseMatchingQuestionDraft(duplicateLeft)).toThrow(
      new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT),
    );

    expect(() =>
      parseMatchingQuestionDraft({
        ...draft(),
        solution: { pairs: [{ leftId: 'left-a', rightId: 'missing' }] },
      }),
    ).toThrow(new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT));
  });

  it('should_reject_element_ids_shared_between_matching_sides', () => {
    const sharedId = draft();
    sharedId.configuration.right[0]!.elementId = 'left-a';
    sharedId.solution.pairs[0]!.rightId = 'left-a';

    expect(() => parseMatchingQuestionDraft(sharedId)).toThrow(
      new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT),
    );
  });

  it('should_reject_reusing_a_right_element_in_the_draft_solution', () => {
    expect(() =>
      parseMatchingQuestionDraft({
        ...draft(),
        solution: {
          pairs: [
            { leftId: 'left-a', rightId: 'right-a' },
            { leftId: 'left-b', rightId: 'right-a' },
          ],
        },
      }),
    ).toThrow(new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT));
  });
});
