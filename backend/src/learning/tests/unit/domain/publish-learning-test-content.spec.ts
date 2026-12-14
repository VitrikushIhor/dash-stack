import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { publishLearningTestContent } from '../../../domain/tests/publish-learning-test-content';
import type { LearningTestDraftContent } from '../../../domain/tests/learning-test-content.types';
import { parseLearningTestDraft } from '../../../application/validation/authoring/learning-test-draft.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { validateTextQuestionPublication } from '../../../domain/questions/validate-text-question-publication';
import type { TextQuestionDraftContent } from '../../../domain/questions/text-answer.types';

function document(text = '') {
  return {
    schemaVersion: 1 as const,
    type: 'doc' as const,
    content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
  };
}

function question(questionId: string) {
  return {
    questionId,
    kind: QUESTION_TYPE.SINGLE_CHOICE,
    prompt: document('Choose'),
    options: [
      { optionId: 'a', label: document('yes') },
      { optionId: 'b', label: document('no') },
    ],
    solution: { correctOptionId: 'a' },
    explanation: document('Explanation'),
  };
}

function draft() {
  return {
    schemaVersion: 1 as const,
    title: 'Test',
    description: 'Description',
    groups: [
      {
        groupId: 'g2',
        title: 'Second',
        instruction: document('Instruction'),
        material: document('Material'),
        questions: [question('q2'), question('q1')],
      },
      { groupId: 'g1', title: '', instruction: document(), material: document(), questions: [] },
    ],
  } satisfies LearningTestDraftContent;
}

describe('publishLearningTestContent', () => {
  it('should_publish_content_and_preserve_order_when_the_draft_is_valid', () => {
    const input = draft();

    const result = publishLearningTestContent(input);

    expect(result).toEqual(input);
    expect(result.groups.map((group) => group.groupId)).toEqual(['g2', 'g1']);
    expect(result.groups[0].questions.map((item) => item.questionId)).toEqual(['q2', 'q1']);
  });

  it('should_preserve_the_snapshot_when_the_original_draft_is_edited', () => {
    const input = draft();
    const expected = structuredClone(input);

    const published = publishLearningTestContent(input);
    input.title = 'Edited';
    input.description = 'Edited';
    input.groups[0].title = 'Edited';
    input.groups[0].instruction.content[0].content[0].text = 'Edited';
    input.groups[0].material.content[0].content[0].text = 'Edited';
    input.groups[0].questions[0].prompt.content[0].content[0].text = 'Edited';
    input.groups[0].questions[0].options[0].label.content[0].content[0].text = 'Edited';
    input.groups[0].questions[0].solution.correctOptionId = 'b';
    input.groups[0].questions[0].explanation.content[0].content[0].text = 'Edited';
    input.groups[0].questions.reverse();
    input.groups.reverse();

    expect(published).toEqual(expected);
  });

  it('should_reject_publication_when_the_title_is_empty', () => {
    expect(() => publishLearningTestContent({ ...draft(), title: '' })).toThrow(
      BadRequestException,
    );
  });

  it('should_reject_publication_when_no_question_exists', () => {
    expect(() => publishLearningTestContent({ ...draft(), groups: [] })).toThrow(
      BadRequestException,
    );
  });

  it('should_reject_publication_when_a_question_has_no_correct_option', () => {
    const input = draft();
    const incomplete = {
      ...input,
      groups: [
        {
          ...input.groups[0],
          questions: [{ ...question('q1'), solution: { correctOptionId: null } }],
        },
      ],
    };

    expect(() => publishLearningTestContent(incomplete)).toThrow(BadRequestException);
  });

  it('should_omit_extra_root_and_group_metadata_when_constructing_the_snapshot', () => {
    const input = draft();
    const withMetadata = {
      ...input,
      temporaryEditorState: true,
      groups: input.groups.map((group) => ({ ...group, editorSelection: 'private' })),
    };

    expect(publishLearningTestContent(withMetadata)).toEqual(input);
  });

  it('should_publish_text_question_and_preserve_author_entered_alternatives', () => {
    const input = textDraft(['Will', 'be going to']);

    const result = publishLearningTestContent(input);

    expect(result.groups[0]?.questions[0]).toMatchObject({
      kind: QUESTION_TYPE.TEXT,
      configuration: {},
      solution: { acceptedAnswers: ['Will', 'be going to'] },
    });
  });

  it('should_reject_publication_when_text_answer_alternatives_exceed_the_limit', () => {
    const validDraft = textDraft(['answer']);
    const group = validDraft.groups[0];
    const question = group?.questions[0];
    if (!question || question.kind !== QUESTION_TYPE.TEXT) {
      throw new Error('Expected a text question fixture');
    }
    const overLimitDraft = {
      ...validDraft,
      groups: [
        {
          ...group,
          questions: [
            {
              ...question,
              solution: {
                acceptedAnswers: Array.from({ length: 21 }, (_, index) => `answer ${index}`),
              },
            },
          ],
        },
      ],
    } satisfies LearningTestDraftContent;

    expect(() => publishLearningTestContent(overLimitDraft)).toThrow(
      LEARNING_ERRORS.TOO_MANY_TEXT_ACCEPTED_ANSWERS,
    );
  });

  it.each([
    {
      field: 'prompt',
      question: textQuestion('x'.repeat(10_001), 'Explanation', ['answer']),
      error: LEARNING_ERRORS.PROMPT_TEXT_LIMIT_EXCEEDED,
    },
    {
      field: 'explanation',
      question: textQuestion('Write an answer', 'x'.repeat(10_001), ['answer']),
      error: LEARNING_ERRORS.EXPLANATION_TEXT_LIMIT_EXCEEDED,
    },
  ])('should_enforce_text_question_$field_limits', ({ question, error }) => {
    expect(() => validateTextQuestionPublication(question)).toThrow(error);
  });

  it.each([
    {
      reason: 'no_accepted_answer',
      acceptedAnswers: [],
      error: LEARNING_ERRORS.TEXT_ANSWER_CANNOT_BE_EMPTY,
    },
    {
      reason: 'blank_accepted_answer',
      acceptedAnswers: ['  '],
      error: LEARNING_ERRORS.TEXT_ACCEPTED_ANSWER_CANNOT_BE_EMPTY,
    },
    {
      reason: 'normalized_duplicates',
      acceptedAnswers: ['Will', ' will '],
      error: LEARNING_ERRORS.TEXT_ACCEPTED_ANSWERS_MUST_BE_UNIQUE,
    },
    {
      reason: 'canonical_duplicates',
      acceptedAnswers: ['é', 'e\u0301'],
      error: LEARNING_ERRORS.TEXT_ACCEPTED_ANSWERS_MUST_BE_UNIQUE,
    },
  ])('should_reject_text_publication_when_$reason', ({ acceptedAnswers, error }) => {
    expect(() => publishLearningTestContent(textDraft(acceptedAnswers))).toThrow(
      BadRequestException,
    );
    expect(() => publishLearningTestContent(textDraft(acceptedAnswers))).toThrow(error);
  });
});

function textDraft(acceptedAnswers: readonly string[]): LearningTestDraftContent {
  return parseLearningTestDraft({
    schemaVersion: 1,
    title: 'Text test',
    description: '',
    groups: [
      {
        groupId: 'g-text',
        title: '',
        instruction: document(),
        material: document(),
        questions: [
          {
            questionId: 'q-text',
            kind: QUESTION_TYPE.TEXT,
            prompt: document('Write an answer'),
            configuration: {},
            solution: { acceptedAnswers: [...acceptedAnswers] },
            explanation: document('Explanation'),
          },
        ],
      },
    ],
  });
}

function textQuestion(
  prompt: string,
  explanation: string,
  acceptedAnswers: readonly string[],
): TextQuestionDraftContent {
  return {
    questionId: 'q-text',
    kind: QUESTION_TYPE.TEXT,
    prompt: document(prompt),
    configuration: {},
    solution: { acceptedAnswers },
    explanation: document(explanation),
  };
}
