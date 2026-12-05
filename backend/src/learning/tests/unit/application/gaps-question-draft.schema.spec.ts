import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { parseGapsQuestionDraft } from '../../../application/validation/gaps-question-draft.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';

function document(text = '') {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function gapsDocument(gapIds: readonly string[]) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'I ' },
          ...gapIds.flatMap((gapId) => [
            { type: 'gap', gapId },
            { type: 'text', text: ' ' },
          ]),
          { type: 'text', text: 'tomorrow.' },
        ],
      },
    ],
  };
}

function draft(overrides: Record<string, unknown> = {}) {
  return {
    questionId: 'question-1',
    kind: QUESTION_TYPE.GAPS,
    prompt: gapsDocument(['text-gap', 'select-gap']),
    configuration: {
      gaps: [
        { gapId: 'text-gap', mode: 'TEXT' },
        {
          gapId: 'select-gap',
          mode: 'SELECT',
          options: [
            { optionId: 'when', label: document('when') },
            { optionId: 'until', label: document('until') },
          ],
        },
      ],
    },
    solution: {
      gaps: [
        { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: [] },
        { gapId: 'select-gap', mode: 'SELECT', correctOptionId: null },
      ],
    },
    explanation: document(),
    ...overrides,
  };
}

describe('parseGapsQuestionDraft', () => {
  it('should_preserve_incomplete_text_and_select_gaps_in_draft_order', () => {
    const input = draft();

    expect(parseGapsQuestionDraft(input)).toMatchObject({
      kind: QUESTION_TYPE.GAPS,
      configuration: { gaps: [{ gapId: 'text-gap' }, { gapId: 'select-gap' }] },
      solution: {
        gaps: [
          { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: [] },
          { gapId: 'select-gap', mode: 'SELECT', correctOptionId: null },
        ],
      },
    });
  });

  it.each([
    {
      reason: 'a_prompt_gap_without_a_definition',
      value: draft({ prompt: gapsDocument(['text-gap']) }),
      expectedError: LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT,
    },
    {
      reason: 'a_duplicate_prompt_gap_node',
      value: draft({ prompt: gapsDocument(['text-gap', 'text-gap']) }),
      expectedError: LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT,
    },
    {
      reason: 'a_solution_with_a_different_mode',
      value: draft({
        solution: {
          gaps: [
            { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: [] },
            { gapId: 'select-gap', mode: 'TEXT', acceptedAnswers: [] },
          ],
        },
      }),
      expectedError: LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT,
    },
    {
      reason: 'a_select_solution_referencing_another_gaps_options',
      value: draft({
        solution: {
          gaps: [
            { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: [] },
            { gapId: 'select-gap', mode: 'SELECT', correctOptionId: 'missing' },
          ],
        },
      }),
      expectedError: LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT,
    },
    {
      reason: 'duplicate_option_ids_within_a_select_gap',
      value: draft({
        configuration: {
          gaps: [
            { gapId: 'text-gap', mode: 'TEXT' },
            {
              gapId: 'select-gap',
              mode: 'SELECT',
              options: [
                { optionId: 'same', label: document('when') },
                { optionId: 'same', label: document('until') },
              ],
            },
          ],
        },
      }),
      expectedError: LEARNING_ERRORS.OPTION_IDS_MUST_BE_UNIQUE,
    },
  ])('should_reject_$reason', ({ value, expectedError }) => {
    expect(() => parseGapsQuestionDraft(value)).toThrow(BadRequestException);
    expect(() => parseGapsQuestionDraft(value)).toThrow(expectedError);
  });

  it('should_reject_more_than_20_gaps', () => {
    const gapIds = Array.from({ length: 21 }, (_, index) => `gap-${index}`);
    const gaps = gapIds.map((gapId) => ({ gapId, mode: 'TEXT' }));
    const solutions = gapIds.map((gapId) => ({ gapId, mode: 'TEXT', acceptedAnswers: [] }));

    expect(() =>
      parseGapsQuestionDraft(
        draft({
          prompt: gapsDocument(gapIds),
          configuration: { gaps },
          solution: { gaps: solutions },
        }),
      ),
    ).toThrow(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  });
});
