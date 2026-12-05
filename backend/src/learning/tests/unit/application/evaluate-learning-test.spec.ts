import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { evaluateLearningTest } from '../../../application/evaluation/evaluate-learning-test';
import type { LearningDocument } from '../../../domain/documents/learning-document.types';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { SingleChoiceAnswer } from '../../../domain/questions/single-choice.types';
import type { PublishedLearningTestContent } from '../../../domain/tests/learning-test-content.types';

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
      result.questions.map((item) => [item.questionId, item.selectedOptionId, item.earnedPoints]),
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
    expect(result.questions.map((item) => item.selectedOptionId)).toEqual([null, 'a', null]);
    expect(result.score).toEqual({ earnedPoints: 1, maxPoints: 3, percentage: 33 });
  });

  it('should_return_zero_with_full_maximum_when_no_answers_are_submitted', () => {
    const result = evaluateLearningTest(test, []);

    expect(result.questions).toHaveLength(3);
    expect(
      result.questions.every((item) => item.selectedOptionId === null && item.earnedPoints === 0),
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
});
