import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { evaluateLearningTest } from '../../../../application/evaluation/player/evaluate-learning-test';
import { toLearningTestPlayer } from '../../../../application/projections/player/to-learning-test-player';
import { parseLearningTestDraft } from '../../../../application/validation/authoring/learning-test-draft.schema';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import { publishLearningTestContent } from '../../../../domain/tests/publish-learning-test-content';

type MatchingElementFixture = readonly [elementId: string, label: string];

function document(text = '') {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
  };
}

function matchingElements(elements: readonly MatchingElementFixture[]) {
  return elements.map(([elementId, label]) => ({ elementId, label: document(label) }));
}

function matchingDraft() {
  return {
    schemaVersion: 1,
    title: 'Animals',
    description: '',
    groups: [
      {
        groupId: 'group-1',
        title: '',
        instruction: document(),
        material: document(),
        questions: [
          {
            questionId: 'question-1',
            kind: QUESTION_TYPE.MATCHING,
            prompt: document(),
            configuration: {
              left: matchingElements([
                ['l1', 'cat'],
                ['l2', 'dog'],
                ['l3', 'bird'],
                ['l4', 'fish'],
              ]),
              right: matchingElements([
                ['r1', 'кіт'],
                ['r2', 'собака'],
                ['r3', 'птах'],
                ['r4', 'риба'],
              ]),
            },
            solution: {
              pairs: [
                { leftId: 'l1', rightId: 'r1' },
                { leftId: 'l2', rightId: 'r2' },
                { leftId: 'l3', rightId: 'r3' },
                { leftId: 'l4', rightId: 'r4' },
              ],
            },
            explanation: document('Match each animal to its translation.'),
          },
        ],
      },
    ],
  };
}

describe('matching vertical flow', () => {
  it('should_publish_without_pair_keys_and_shuffle_only_the_right_side_per_opening', () => {
    const published = publishLearningTestContent(parseLearningTestDraft(matchingDraft()));
    const firstOpen = toLearningTestPlayer(published, 'opening-seed-1').groups[0]?.questions[0];
    const retry = toLearningTestPlayer(published, 'opening-seed-1').groups[0]?.questions[0];
    const anotherOpen = toLearningTestPlayer(published, 'opening-seed-2').groups[0]?.questions[0];

    expect(firstOpen).toEqual(retry);
    expect(firstOpen).toMatchObject({
      kind: QUESTION_TYPE.MATCHING,
      configuration: {
        left: [{ elementId: 'l1' }, { elementId: 'l2' }, { elementId: 'l3' }, { elementId: 'l4' }],
      },
    });
    expect(JSON.stringify(firstOpen)).not.toContain('rightId');
    expect(JSON.stringify(firstOpen)).not.toContain('explanation');

    const rightIds = (question: typeof firstOpen) =>
      question?.kind === QUESTION_TYPE.MATCHING
        ? question.configuration.right.map(({ elementId }) => elementId)
        : [];
    expect(rightIds(firstOpen)).not.toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(rightIds(anotherOpen)).not.toEqual(rightIds(firstOpen));
  });

  it('should_keep_version_one_matching_order_stable_and_reject_unknown_versions', () => {
    const published = publishLearningTestContent(parseLearningTestDraft(matchingDraft()));
    const question = toLearningTestPlayer(published, 'v1:opening-seed-1').groups[0]?.questions[0];

    expect(question?.kind).toBe(QUESTION_TYPE.MATCHING);
    if (question?.kind !== QUESTION_TYPE.MATCHING) throw new Error('Expected matching question');
    expect(question.configuration.right.map(({ elementId }) => elementId)).toEqual([
      'r1',
      'r2',
      'r3',
      'r4',
    ]);
    expect(() => toLearningTestPlayer(published, 'v2:opening-seed-1')).toThrow(
      'Learning presentation version is not supported',
    );
  });

  it('should_shuffle_matching_questions_independently_when_element_ids_are_reused', () => {
    const draft = matchingDraft();
    const firstQuestion = draft.groups[0]!.questions[0]!;
    draft.groups[0]!.questions.push({ ...firstQuestion, questionId: 'question-2' });
    const published = publishLearningTestContent(parseLearningTestDraft(draft));
    const playerContent = toLearningTestPlayer(published, 'opening-seed-1');
    const firstQuestionPlayer = playerContent.groups[0]!.questions[0]!;
    const secondQuestionPlayer = playerContent.groups[0]!.questions[1]!;

    const rightIds = (question: typeof firstQuestionPlayer) => {
      if (question.kind !== QUESTION_TYPE.MATCHING) throw new Error('Expected matching question');
      return question.configuration.right.map(({ elementId }) => elementId);
    };

    expect(rightIds(firstQuestionPlayer)).not.toEqual(rightIds(secondQuestionPlayer));
  });

  it('should_score_correct_wrong_and_unanswered_left_mappings_independently', () => {
    const published = publishLearningTestContent(parseLearningTestDraft(matchingDraft()));
    expect(
      evaluateLearningTest(published, [
        {
          questionId: 'question-1',
          kind: QUESTION_TYPE.MATCHING,
          pairs: [
            { leftId: 'l1', rightId: 'r1' },
            { leftId: 'l2', rightId: 'r4' },
          ],
        },
      ]),
    ).toMatchObject({
      score: { earnedPoints: 1, maxPoints: 4, percentage: 25 },
      questions: [
        {
          kind: QUESTION_TYPE.MATCHING,
          pairs: [
            { leftId: 'l1', selectedRightId: 'r1', correctRightId: 'r1', isCorrect: true },
            { leftId: 'l2', selectedRightId: 'r4', correctRightId: 'r2', isCorrect: false },
            { leftId: 'l3', selectedRightId: null, correctRightId: 'r3', isCorrect: false },
            { leftId: 'l4', selectedRightId: null, correctRightId: 'r4', isCorrect: false },
          ],
          earnedPoints: 1,
          maxPoints: 4,
        },
      ],
    });
  });

  it('should_reject_publication_with_duplicate_labels_on_one_side_or_incomplete_pairs', () => {
    const duplicate = matchingDraft();
    duplicate.groups[0]!.questions[0]!.configuration.left[1]!.label = document('cat');
    expect(() => publishLearningTestContent(parseLearningTestDraft(duplicate))).toThrow(
      new BadRequestException(LEARNING_ERRORS.OPTION_LABELS_MUST_BE_UNIQUE),
    );

    const incomplete = matchingDraft();
    incomplete.groups[0]!.questions[0]!.solution.pairs.pop();
    expect(() => publishLearningTestContent(parseLearningTestDraft(incomplete))).toThrow(
      new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT),
    );
  });
});
