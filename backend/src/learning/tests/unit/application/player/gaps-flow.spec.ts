import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { evaluateLearningTest } from '../../../../application/evaluation/player/evaluate-learning-test';
import { toLearningTestPlayer } from '../../../../application/projections/player/to-learning-test-player';
import { parseLearningTestDraft } from '../../../../application/validation/authoring/learning-test-draft.schema';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import { publishLearningTestContent } from '../../../../domain/tests/publish-learning-test-content';
import { validateGapsPublication } from '../../../../domain/questions/validate-gaps-publication';

function document(text: string) {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function gapsDocument() {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'I ' },
          { type: 'gap', gapId: 'typed' },
          { type: 'text', text: ' call you ' },
          { type: 'gap', gapId: 'selected' },
          { type: 'text', text: ' I arrive.' },
        ],
      },
    ],
  };
}

function draft(acceptedAnswers: readonly string[] = ['will', 'shall']) {
  return {
    schemaVersion: 1,
    title: 'Future time clauses',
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
            kind: QUESTION_TYPE.GAPS,
            prompt: gapsDocument(),
            configuration: {
              gaps: [
                { gapId: 'typed', mode: 'TEXT' },
                {
                  gapId: 'selected',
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
                { gapId: 'typed', mode: 'TEXT', acceptedAnswers },
                { gapId: 'selected', mode: 'SELECT', correctOptionId: 'when' },
              ],
            },
            explanation: document('Use the present simple in future time clauses.'),
          },
        ],
      },
    ],
  };
}

describe('gaps vertical flow', () => {
  it('should_publish_mixed_gaps_hide_solutions_and_score_each_gap', () => {
    const published = publishLearningTestContent(parseLearningTestDraft(draft()));

    expect(toLearningTestPlayer(published, 'gaps-flow-seed').groups[0]?.questions[0]).toEqual({
      questionId: 'question-1',
      kind: QUESTION_TYPE.GAPS,
      prompt: gapsDocument(),
      configuration: {
        gaps: [
          { gapId: 'typed', mode: 'TEXT' },
          {
            gapId: 'selected',
            mode: 'SELECT',
            options: [
              { optionId: 'when', label: document('when') },
              { optionId: 'until', label: document('until') },
            ],
          },
        ],
      },
    });

    expect(
      evaluateLearningTest(published, [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.GAPS,
          gaps: [
            { gapId: 'selected', mode: 'SELECT', selectedOptionId: 'until' },
            { gapId: 'typed', mode: 'TEXT', text: ' WILL ' },
          ],
        },
      ]),
    ).toMatchObject({
      score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
      questions: [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.GAPS,
          gaps: [
            { gapId: 'typed', text: ' WILL ', isCorrect: true, earnedPoints: 1 },
            {
              gapId: 'selected',
              selectedOptionId: 'until',
              correctOptionId: 'when',
              isCorrect: false,
              earnedPoints: 0,
            },
          ],
          earnedPoints: 1,
          maxPoints: 2,
        },
      ],
    });
  });

  it('should_reject_publication_when_text_gap_answers_are_blank_or_duplicates', () => {
    const incomplete = parseLearningTestDraft(draft([]));
    expect(() => publishLearningTestContent(incomplete)).toThrow(
      LEARNING_ERRORS.TEXT_ANSWER_CANNOT_BE_EMPTY,
    );

    const duplicate = parseLearningTestDraft(draft(['Will', ' will ']));
    expect(() => publishLearningTestContent(duplicate)).toThrow(
      LEARNING_ERRORS.TEXT_ACCEPTED_ANSWERS_MUST_BE_UNIQUE,
    );
  });

  it('should_reject_a_gaps_answer_that_uses_a_foreign_gap_id', () => {
    const published = publishLearningTestContent(parseLearningTestDraft(draft()));
    expect(() =>
      evaluateLearningTest(published, [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.GAPS,
          gaps: [{ gapId: 'typed', mode: 'SELECT', selectedOptionId: 'when' }],
        },
      ]),
    ).toThrow(new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER));
  });

  it('should_reject_publication_when_prompt_repeats_a_gap_and_omits_another', () => {
    const content = parseLearningTestDraft(draft());
    const question = content.groups[0]?.questions[0];
    if (question?.kind !== QUESTION_TYPE.GAPS) {
      throw new Error('Expected the fixture to contain a gaps question.');
    }

    const malformedPrompt = {
      ...question.prompt,
      content: [
        {
          type: 'paragraph' as const,
          content: [
            { type: 'text' as const, text: 'I ' },
            { type: 'gap' as const, gapId: 'typed' },
            { type: 'text' as const, text: ' will call again ' },
            { type: 'gap' as const, gapId: 'typed' },
          ],
        },
      ],
    };

    expect(() => validateGapsPublication({ ...question, prompt: malformedPrompt })).toThrow(
      LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT,
    );
  });
});
