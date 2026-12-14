import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { evaluateLearningTest } from '../../../../application/evaluation/player/evaluate-learning-test';
import { toLearningTestPlayer } from '../../../../application/projections/player/to-learning-test-player';
import { parseLearningTestDraft } from '../../../../application/validation/authoring/learning-test-draft.schema';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import { publishLearningTestContent } from '../../../../domain/tests/publish-learning-test-content';

function document(text: string) {
  return {
    schemaVersion: 1 as const,
    type: 'doc' as const,
    content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
  };
}

function draft(
  correctOptionIds: readonly string[] = ['a', 'c'],
  labels = ['will', 'went', 'is going to'],
) {
  return {
    schemaVersion: 1,
    title: 'Future forms',
    description: '',
    groups: [
      {
        groupId: 'group-1',
        title: '',
        instruction: document(''),
        material: document(''),
        questions: [
          {
            questionId: 'question-1',
            kind: QUESTION_TYPE.MULTIPLE_CHOICE,
            prompt: document('Select all future forms.'),
            configuration: {
              options: labels.map((label, index) => ({
                optionId: ['a', 'b', 'c'][index] ?? `option-${index}`,
                label: document(label),
              })),
            },
            solution: { correctOptionIds: [...correctOptionIds] },
            explanation: document('The first and third forms refer to the future.'),
          },
        ],
      },
    ],
  };
}

describe('multiple choice vertical flow', () => {
  it('should_publish_and_score_exact_selected_sets_without_exposing_solutions_to_the_player', () => {
    const parsedDraft = parseLearningTestDraft(draft());
    const published = publishLearningTestContent(parsedDraft);

    expect(
      toLearningTestPlayer(published, 'multiple-choice-flow-seed').groups[0]?.questions[0],
    ).toEqual({
      questionId: 'question-1',
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      prompt: document('Select all future forms.'),
      options: [
        { optionId: 'a', label: document('will') },
        { optionId: 'b', label: document('went') },
        { optionId: 'c', label: document('is going to') },
      ],
    });

    expect(
      evaluateLearningTest(published, [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.MULTIPLE_CHOICE,
          selectedOptionIds: ['c', 'a'],
        },
      ]).questions[0],
    ).toMatchObject({ isCorrect: true, earnedPoints: 1, maxPoints: 1 });

    expect(
      evaluateLearningTest(published, [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.MULTIPLE_CHOICE,
          selectedOptionIds: ['a'],
        },
      ]).questions[0],
    ).toMatchObject({ isCorrect: false, earnedPoints: 0, maxPoints: 1 });
  });

  it.each([
    {
      reason: 'no_correct_options',
      correctOptionIds: [] as readonly string[],
      labels: ['a', 'b'],
      expectedError: LEARNING_ERRORS.CORRECT_OPTION_IDS_ARE_REQUIRED,
    },
    {
      reason: 'duplicate_visible_labels',
      correctOptionIds: ['a'],
      labels: ['same', ' same '],
      expectedError: LEARNING_ERRORS.OPTION_LABELS_MUST_BE_UNIQUE,
    },
  ])('should_reject_publication_with_$reason', ({ correctOptionIds, labels, expectedError }) => {
    const parsedDraft = parseLearningTestDraft(draft(correctOptionIds, labels));

    expect(() => publishLearningTestContent(parsedDraft)).toThrow(BadRequestException);
    expect(() => publishLearningTestContent(parsedDraft)).toThrow(expectedError);
  });
});
