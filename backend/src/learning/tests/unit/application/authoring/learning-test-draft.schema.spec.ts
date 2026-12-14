import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { parseLearningTestDraft } from '../../../../application/validation/authoring/learning-test-draft.schema';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';

function document(text = '') {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function question(questionId: string) {
  return {
    questionId,
    kind: QUESTION_TYPE.SINGLE_CHOICE,
    prompt: document(),
    options: [],
    solution: { correctOptionId: null },
    explanation: document(),
  };
}

function multipleChoiceQuestion(
  overrides: {
    readonly questionId?: string;
    readonly prompt?: ReturnType<typeof document>;
    readonly options?: readonly {
      readonly optionId: string;
      readonly label: ReturnType<typeof document>;
    }[];
    readonly solution?: { readonly correctOptionIds: readonly string[] };
    readonly explanation?: ReturnType<typeof document>;
  } = {},
) {
  return {
    questionId: overrides.questionId ?? 'q-multiple',
    kind: QUESTION_TYPE.MULTIPLE_CHOICE,
    prompt: overrides.prompt ?? document('Select all future forms.'),
    configuration: {
      options: overrides.options ?? [
        { optionId: 'option-a', label: document('A') },
        { optionId: 'option-b', label: document('B') },
      ],
    },
    solution: overrides.solution ?? { correctOptionIds: [] },
    explanation: overrides.explanation ?? document(),
  };
}

function group(groupId: string, questionIds: readonly string[] = []) {
  return {
    groupId,
    title: '',
    instruction: document(),
    material: document(),
    questions: questionIds.map(question),
  };
}

describe('parseLearningTestDraft', () => {
  const emptyDraft = { schemaVersion: 1, title: '', description: '', groups: [] };

  it('should_accept_the_draft_when_content_is_incomplete', () => {
    const input = { ...emptyDraft, groups: [group('g1', ['q1'])] };

    expect(parseLearningTestDraft(input)).toEqual(input);
    expect(parseLearningTestDraft(emptyDraft)).toEqual(emptyDraft);
  });

  it('should_parse_an_incomplete_multiple_choice_draft_without_repairing_it', () => {
    const multipleChoiceQuestion = {
      questionId: 'q-multiple',
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      prompt: document('Select all future forms.'),
      configuration: {
        options: [
          { optionId: 'a', label: document('will') },
          { optionId: 'b', label: document('went') },
        ],
      },
      solution: { correctOptionIds: [] },
      explanation: document(),
    };
    const input = {
      ...emptyDraft,
      groups: [{ ...group('g'), questions: [multipleChoiceQuestion] }],
    };

    expect(parseLearningTestDraft(input).groups[0]?.questions[0]).toEqual(multipleChoiceQuestion);
  });

  it('should_reject_a_multiple_choice_draft_with_more_than_10_options', () => {
    const multipleChoiceQuestion = {
      questionId: 'q-multiple',
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      prompt: document('Select all future forms.'),
      configuration: {
        options: Array.from({ length: 11 }, (_, index) => ({
          optionId: `option-${index}`,
          label: document(`Option ${index}`),
        })),
      },
      solution: { correctOptionIds: [] },
      explanation: document(),
    };
    const input = {
      ...emptyDraft,
      groups: [{ ...group('g'), questions: [multipleChoiceQuestion] }],
    };

    expect(() => parseLearningTestDraft(input)).toThrow(
      LEARNING_ERRORS.INVALID_MULTIPLE_CHOICE_DRAFT,
    );
  });

  it.each([
    {
      reason: 'duplicate_correct_option_ids',
      solution: { correctOptionIds: ['a', 'a'] },
      expectedError: LEARNING_ERRORS.CORRECT_OPTION_IDS_MUST_BE_UNIQUE,
    },
    {
      reason: 'unknown_correct_option_id',
      solution: { correctOptionIds: ['missing'] },
      expectedError: LEARNING_ERRORS.CORRECT_OPTION_IDS_MUST_REFERENCE_OPTIONS,
    },
  ])(
    'should_reject_a_malformed_multiple_choice_draft_with_$reason',
    ({ solution, expectedError }) => {
      const multipleChoiceQuestion = {
        questionId: 'q-multiple',
        kind: QUESTION_TYPE.MULTIPLE_CHOICE,
        prompt: document('Select all future forms.'),
        configuration: {
          options: [
            { optionId: 'a', label: document('will') },
            { optionId: 'b', label: document('went') },
          ],
        },
        solution,
        explanation: document(),
      };

      expect(() =>
        parseLearningTestDraft({
          ...emptyDraft,
          groups: [{ ...group('g'), questions: [multipleChoiceQuestion] }],
        }),
      ).toThrow(expectedError);
    },
  );

  it.each([
    {
      reason: 'an_overlong_prompt',
      prompt: document('p'.repeat(10_001)),
      explanation: document(),
      labels: ['one', 'two'],
      expectedError: LEARNING_ERRORS.PROMPT_TEXT_LIMIT_EXCEEDED,
    },
    {
      reason: 'an_overlong_explanation',
      prompt: document('Prompt'),
      explanation: document('e'.repeat(10_001)),
      labels: ['one', 'two'],
      expectedError: LEARNING_ERRORS.EXPLANATION_TEXT_LIMIT_EXCEEDED,
    },
    {
      reason: 'an_overlong_choice_label',
      prompt: document('Prompt'),
      explanation: document(),
      labels: ['l'.repeat(1_001), 'two'],
      expectedError: LEARNING_ERRORS.OPTION_LABEL_TEXT_LIMIT_EXCEEDED,
    },
  ])(
    'should_reject_a_multiple_choice_draft_with_$reason',
    ({ prompt, explanation, labels, expectedError }) => {
      const multipleChoiceQuestion = {
        questionId: 'q-multiple',
        kind: QUESTION_TYPE.MULTIPLE_CHOICE,
        prompt,
        configuration: {
          options: labels.map((label, index) => ({
            optionId: `option-${index}`,
            label: document(label),
          })),
        },
        solution: { correctOptionIds: [] },
        explanation,
      };

      expect(() =>
        parseLearningTestDraft({
          ...emptyDraft,
          groups: [{ ...group('g'), questions: [multipleChoiceQuestion] }],
        }),
      ).toThrow(expectedError);
    },
  );

  it.each([
    { reason: 'nul_in_prompt', text: '\u0000' },
    { reason: 'unpaired_surrogate_in_prompt', text: '\ud800' },
  ])('should_reject_unpersistable_multiple_choice_document_text_$reason', ({ text }) => {
    const invalidQuestion = multipleChoiceQuestion({ prompt: document(text) });

    expect(() =>
      parseLearningTestDraft({
        ...emptyDraft,
        groups: [{ ...group('g'), questions: [invalidQuestion] }],
      }),
    ).toThrow(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  });

  it('should_reject_unpersistable_multiple_choice_ids_before_saving', () => {
    const invalidQuestion = multipleChoiceQuestion({
      prompt: document('Select all.'),
      options: [
        { optionId: 'option-\u0000', label: document('A') },
        { optionId: 'option-b', label: document('B') },
      ],
    });

    expect(() =>
      parseLearningTestDraft({
        ...emptyDraft,
        groups: [{ ...group('g'), questions: [invalidQuestion] }],
      }),
    ).toThrow(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  });

  it('should_reject_unpersistable_question_and_group_ids_before_saving', () => {
    const invalidQuestion = {
      questionId: 'q-\u0000',
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      prompt: document('Select all.'),
      configuration: {
        options: [
          { optionId: 'option-a', label: document('A') },
          { optionId: 'option-b', label: document('B') },
        ],
      },
      solution: { correctOptionIds: [] },
      explanation: document(),
    };
    const invalidQuestionDraft = {
      ...emptyDraft,
      groups: [{ ...group('g'), questions: [invalidQuestion] }],
    };

    expect(() => parseLearningTestDraft(invalidQuestionDraft)).toThrow(
      LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE,
    );
    expect(() =>
      parseLearningTestDraft({
        ...emptyDraft,
        groups: [{ ...group('g-\u0000'), questions: [] }],
      }),
    ).toThrow(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  });

  it('should_reject_unpersistable_title_text_before_saving', () => {
    expect(() => parseLearningTestDraft({ ...emptyDraft, title: 'title\u0000' })).toThrow(
      LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE,
    );
  });

  it('should_preserve_incomplete_text_answers_and_normalized_duplicates_in_a_draft', () => {
    const textQuestion = {
      questionId: 'q-text',
      kind: QUESTION_TYPE.TEXT,
      prompt: document('Write the negative form.'),
      configuration: {},
      solution: { acceptedAnswers: ['', 'Will', ' will '] },
      explanation: document(),
    };
    const input = {
      ...emptyDraft,
      groups: [{ ...group('g'), questions: [textQuestion] }],
    };

    expect(parseLearningTestDraft(input).groups[0]?.questions[0]).toEqual(textQuestion);
  });

  it('should_allow_up_to_20_text_answer_alternatives_in_a_draft', () => {
    const textQuestion = {
      questionId: 'q-text',
      kind: QUESTION_TYPE.TEXT,
      prompt: document('Write the answer.'),
      configuration: {},
      solution: { acceptedAnswers: Array.from({ length: 20 }, (_, index) => `answer ${index}`) },
      explanation: document(),
    };

    expect(() =>
      parseLearningTestDraft({
        ...emptyDraft,
        groups: [{ ...group('g'), questions: [textQuestion] }],
      }),
    ).not.toThrow();
  });

  it('should_reject_more_than_20_text_answer_alternatives_in_a_draft', () => {
    const textQuestion = {
      questionId: 'q-text',
      kind: QUESTION_TYPE.TEXT,
      prompt: document('Write the answer.'),
      configuration: {},
      solution: { acceptedAnswers: Array.from({ length: 21 }, (_, index) => `answer ${index}`) },
      explanation: document(),
    };

    expect(() =>
      parseLearningTestDraft({
        ...emptyDraft,
        groups: [{ ...group('g'), questions: [textQuestion] }],
      }),
    ).toThrow(LEARNING_ERRORS.TOO_MANY_TEXT_ACCEPTED_ANSWERS);
  });

  it.each([
    { reason: 'nul', text: '\u0000' },
    { reason: 'unpaired_high_surrogate', text: '\ud800' },
    { reason: 'unpaired_low_surrogate', text: '\udfff' },
  ])('should_reject_unpersistable_text_alternative_$reason', ({ text }) => {
    const textQuestion = {
      questionId: 'q-text',
      kind: QUESTION_TYPE.TEXT,
      prompt: document('Write the answer.'),
      configuration: {},
      solution: { acceptedAnswers: [text] },
      explanation: document(),
    };

    expect(() =>
      parseLearningTestDraft({
        ...emptyDraft,
        groups: [{ ...group('g'), questions: [textQuestion] }],
      }),
    ).toThrow(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  });

  it('should_count_text_answer_limits_in_graphemes_and_reject_overflow', () => {
    const textQuestion = {
      questionId: 'q-text',
      kind: QUESTION_TYPE.TEXT,
      prompt: document('Write the answer.'),
      configuration: {},
      solution: { acceptedAnswers: ['😀'.repeat(501)] },
      explanation: document(),
    };
    const input = {
      ...emptyDraft,
      groups: [{ ...group('g'), questions: [textQuestion] }],
    };

    expect(() => parseLearningTestDraft(input)).toThrow(BadRequestException);
  });

  it('should_preserve_order_and_return_decoded_objects_when_groups_contain_questions', () => {
    const input = { ...emptyDraft, groups: [group('g2', ['q2', 'q1']), group('g1', ['q3'])] };

    const parsed = parseLearningTestDraft(input);
    input.groups[0].instruction.content[0].content[0].text = 'Changed';
    input.groups[0].questions[0].prompt.content[0].content[0].text = 'Changed';

    expect(parsed.groups.map((item) => item.groupId)).toEqual(['g2', 'g1']);
    expect(parsed.groups[0].questions.map((item) => item.questionId)).toEqual(['q2', 'q1']);
    expect(parsed.groups[0].instruction).toEqual(document());
    expect(parsed.groups[0].questions[0].prompt).toEqual(document());
  });

  it('should_accept_the_draft_when_group_and_total_question_limits_are_exact', () => {
    const input = {
      ...emptyDraft,
      groups: Array.from({ length: 20 }, (_, i) =>
        group(
          `g${i}`,
          Array.from({ length: 5 }, (_, j) => `q${i}-${j}`),
        ),
      ),
    };

    expect(parseLearningTestDraft(input)).toEqual(input);
  });

  const invalid: ReadonlyArray<{ reason: string; input: unknown }> = [
    { reason: 'input_is_null', input: null },
    { reason: 'title_is_missing', input: { schemaVersion: 1, description: '', groups: [] } },
    { reason: 'title_is_not_a_string', input: { ...emptyDraft, title: 42 } },
    { reason: 'description_is_not_a_string', input: { ...emptyDraft, description: null } },
    { reason: 'version_is_unsupported', input: { ...emptyDraft, schemaVersion: 2 } },
    { reason: 'root_has_extra_fields', input: { ...emptyDraft, ownerId: 'forged' } },
    { reason: 'groups_is_not_an_array', input: { ...emptyDraft, groups: {} } },
    { reason: 'group_is_null', input: { ...emptyDraft, groups: [null] } },
    { reason: 'group_id_is_whitespace', input: { ...emptyDraft, groups: [group(' ')] } },
    {
      reason: 'group_ids_are_duplicated',
      input: { ...emptyDraft, groups: [group('g'), group('g')] },
    },
    {
      reason: 'group_title_is_not_a_string',
      input: { ...emptyDraft, groups: [{ ...group('g'), title: 42 }] },
    },
    {
      reason: 'group_has_extra_fields',
      input: { ...emptyDraft, groups: [{ ...group('g'), hidden: true }] },
    },
    {
      reason: 'questions_is_not_an_array',
      input: { ...emptyDraft, groups: [{ ...group('g'), questions: null }] },
    },
    {
      reason: 'too_many_groups_exist',
      input: { ...emptyDraft, groups: Array.from({ length: 21 }, (_, i) => group(`g${i}`)) },
    },
    {
      reason: 'total_questions_exceed_limit_across_groups',
      input: {
        ...emptyDraft,
        groups: [
          group(
            'g1',
            Array.from({ length: 60 }, (_, i) => `a${i}`),
          ),
          group(
            'g2',
            Array.from({ length: 41 }, (_, i) => `b${i}`),
          ),
        ],
      },
    },
    {
      reason: 'questions_exceed_limit_in_one_group',
      input: {
        ...emptyDraft,
        groups: [
          group(
            'g',
            Array.from({ length: 101 }, (_, i) => `q${i}`),
          ),
        ],
      },
    },
    {
      reason: 'question_ids_repeat_within_group',
      input: { ...emptyDraft, groups: [group('g', ['q', 'q'])] },
    },
    {
      reason: 'question_ids_repeat_across_groups',
      input: { ...emptyDraft, groups: [group('g1', ['q']), group('g2', ['q'])] },
    },
    {
      reason: 'question_is_malformed',
      input: { ...emptyDraft, groups: [{ ...group('g'), questions: [null] }] },
    },
    {
      reason: 'instruction_is_missing',
      input: {
        ...emptyDraft,
        groups: [{ groupId: 'g', title: '', material: document(), questions: [] }],
      },
    },
    {
      reason: 'material_is_invalid',
      input: { ...emptyDraft, groups: [{ ...group('g'), material: { type: 'html' } }] },
    },
  ];

  it.each(invalid)('should_reject_with_a_domain_error_when_$reason', ({ input }) => {
    expect(() => parseLearningTestDraft(input)).toThrow(BadRequestException);
  });
});
