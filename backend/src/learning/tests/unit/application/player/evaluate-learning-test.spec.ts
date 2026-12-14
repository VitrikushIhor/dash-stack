import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { evaluateLearningTest } from '../../../../application/evaluation/player/evaluate-learning-test';
import type { LearningDocument } from '../../../../domain/documents/learning-document.types';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import type { SingleChoiceAnswer } from '../../../../domain/questions/single-choice.types';
import type { PublishedLearningTestContent } from '../../../../domain/tests/learning-test-content.types';
import { parseLearningTestDraft } from '../../../../application/validation/authoring/learning-test-draft.schema';
import { parseLearningTestAnswers } from '../../../../application/validation/player/learning-test-answers.schema';
import { publishLearningTestContent } from '../../../../domain/tests/publish-learning-test-content';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';

function document(text = ''): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function answer(questionId: string, selectedOptionId: string | null = 'a'): SingleChoiceAnswer {
  return { questionId, kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId };
}

const test: PublishedLearningTestContent = {
  schemaVersion: 1,
  title: 'Test',
  description: '',
  groups: [
    {
      groupId: 'g2',
      title: '',
      instruction: document(),
      material: document(),
      questions: ['q2', 'q1'].map((questionId) => ({
        questionId,
        kind: QUESTION_TYPE.SINGLE_CHOICE,
        prompt: document('Choose'),
        options: [
          { optionId: 'a', label: document('yes') },
          { optionId: 'b', label: document('no') },
        ],
        solution: { correctOptionId: 'a' },
        explanation: document(),
      })),
    },
    { groupId: 'empty', title: '', instruction: document(), material: document(), questions: [] },
    {
      groupId: 'g1',
      title: '',
      instruction: document(),
      material: document(),
      questions: [
        {
          questionId: 'q3',
          kind: QUESTION_TYPE.SINGLE_CHOICE,
          prompt: document('Choose'),
          options: [
            { optionId: 'a', label: document('yes') },
            { optionId: 'b', label: document('no') },
          ],
          solution: { correctOptionId: 'b' },
          explanation: document(),
        },
      ],
    },
  ],
};

describe('evaluateLearningTest', () => {
  it('should_match_answers_by_id_and_preserve_question_order_when_answers_are_reordered', () => {
    const result = evaluateLearningTest(test, [answer('q3', 'b'), answer('q1', 'b'), answer('q2')]);

    expect(
      result.questions.map((item) => [
        item.questionId,
        item.kind === QUESTION_TYPE.SINGLE_CHOICE ? item.selectedOptionId : null,
        item.earnedPoints,
      ]),
    ).toEqual([
      ['q2', 'a', 1],
      ['q1', 'b', 0],
      ['q3', 'b', 1],
    ]);
    expect(result.score).toEqual({ earnedPoints: 2, maxPoints: 3, percentage: 67 });
  });

  it('should_keep_maximum_points_when_some_questions_are_omitted', () => {
    const result = evaluateLearningTest(test, [answer('q1')]);

    expect(result.questions.map((item) => item.earnedPoints)).toEqual([0, 1, 0]);
    expect(
      result.questions.map((item) =>
        item.kind === QUESTION_TYPE.SINGLE_CHOICE ? item.selectedOptionId : null,
      ),
    ).toEqual([null, 'a', null]);
    expect(result.score).toEqual({ earnedPoints: 1, maxPoints: 3, percentage: 33 });
  });

  it('should_return_zero_with_full_maximum_when_no_answers_are_submitted', () => {
    const result = evaluateLearningTest(test, []);

    expect(result.questions).toHaveLength(3);
    expect(
      result.questions.every(
        (item) =>
          item.kind === QUESTION_TYPE.SINGLE_CHOICE &&
          item.selectedOptionId === null &&
          item.earnedPoints === 0,
      ),
    ).toBe(true);
    expect(result.score).toEqual({ earnedPoints: 0, maxPoints: 3, percentage: 0 });
  });

  it('should_return_full_score_when_every_answer_is_correct', () => {
    expect(
      evaluateLearningTest(test, [answer('q1'), answer('q2'), answer('q3', 'b')]).score,
    ).toEqual({ earnedPoints: 3, maxPoints: 3, percentage: 100 });
  });

  it('should_treat_null_selection_as_unanswered', () => {
    const result = evaluateLearningTest(test, [answer('q1', null)]);

    expect(result.score).toEqual({ earnedPoints: 0, maxPoints: 3, percentage: 0 });
  });

  it.each([
    { reason: 'question_id_is_repeated', answers: [answer('q1'), answer('q1', 'b')] },
    { reason: 'question_id_is_unknown', answers: [answer('missing')] },
    { reason: 'option_belongs_to_no_question', answers: [answer('q1', 'missing-option')] },
  ])('should_reject_submission_when_$reason', ({ answers }) => {
    expect(() => evaluateLearningTest(test, answers)).toThrow(BadRequestException);
  });

  it('should_score_a_text_answer_after_only_case_and_edge_whitespace_normalization', () => {
    const published = textTest(['do not', "don't"]);
    const answer = parseLearningTestAnswers([
      { questionId: 'text-1', kind: QUESTION_TYPE.TEXT, text: '  DO NOT  ' },
    ]);

    expect(evaluateLearningTest(published, answer)).toEqual({
      questions: [
        {
          questionId: 'text-1',
          kind: QUESTION_TYPE.TEXT,
          text: '  DO NOT  ',
          acceptedAnswers: ['do not', "don't"],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
      ],
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
    });
  });

  it.each(['do  not', 'don’t', 'do not.'])('should_score_text_as_incorrect_when_%s', (text) => {
    const result = evaluateLearningTest(
      textTest(['do not', "don't"]),
      parseLearningTestAnswers([{ questionId: 'text-1', kind: QUESTION_TYPE.TEXT, text }]),
    );

    expect(result.questions[0]).toMatchObject({ isCorrect: false, earnedPoints: 0 });
    expect(result.score).toEqual({ earnedPoints: 0, maxPoints: 1, percentage: 0 });
  });

  it('should_treat_omitted_or_whitespace_only_text_as_unanswered', () => {
    const published = textTest(['correct']);

    expect(evaluateLearningTest(published, []).questions[0]).toMatchObject({
      text: null,
      isCorrect: false,
      earnedPoints: 0,
      maxPoints: 1,
    });
    expect(
      evaluateLearningTest(
        published,
        parseLearningTestAnswers([
          { questionId: 'text-1', kind: QUESTION_TYPE.TEXT, text: '  \t ' },
        ]),
      ).questions[0],
    ).toMatchObject({ text: null, isCorrect: false, earnedPoints: 0 });
  });

  it('should_accept_canonical_unicode_equivalence_without_removing_accents', () => {
    const result = evaluateLearningTest(
      textTest(['é']),
      parseLearningTestAnswers([
        { questionId: 'text-1', kind: QUESTION_TYPE.TEXT, text: 'e\u0301' },
      ]),
    );

    expect(result.score).toEqual({ earnedPoints: 1, maxPoints: 1, percentage: 100 });
    expect(result.questions[0]).toMatchObject({ text: 'e\u0301', isCorrect: true });
  });

  it('should_reject_an_answer_kind_that_does_not_match_the_question', () => {
    const answer = parseLearningTestAnswers([
      { questionId: 'text-1', kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId: null },
    ]);

    expect(() => evaluateLearningTest(textTest(['correct']), answer)).toThrow(
      LEARNING_ERRORS.INVALID_ANSWER,
    );
  });
});

function textTest(acceptedAnswers: readonly string[]): PublishedLearningTestContent {
  const draft = parseLearningTestDraft({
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
            questionId: 'text-1',
            kind: QUESTION_TYPE.TEXT,
            prompt: document('Write the answer'),
            configuration: {},
            solution: { acceptedAnswers: [...acceptedAnswers] },
            explanation: document(),
          },
        ],
      },
    ],
  });
  return publishLearningTestContent(draft);
}
