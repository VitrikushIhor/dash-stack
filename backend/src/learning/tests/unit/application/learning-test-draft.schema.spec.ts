import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { parseLearningTestDraft } from '../../../application/validation/learning-test-draft.schema';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';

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
