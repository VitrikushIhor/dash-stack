import type { LearningTestDraftContent } from '../../../domain/tests/learning-test-content.types';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { cloneLearningTestDraftContent } from '../../../domain/tests/clone-learning-test-draft-content';
import { extractDocumentGapIds } from '../../../domain/documents/extract-document-text';
import { GAP_MODE } from '../../../domain/enums/gap-mode';
import type {
  GapLearningDocument,
  LearningDocument,
  TextNode,
} from '../../../domain/documents/learning-document.types';

function document(...nodes: TextNode[]): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: nodes }],
  };
}

function gapPromptWithListedGap(inlineGapId: string, listedGapId: string): GapLearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Gap ' },
          { type: 'gap', gapId: inlineGapId },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'gap', gapId: listedGapId }] }],
          },
        ],
      },
    ],
  };
}

function expectFreshIds(sourceIds: readonly string[], copiedIds: readonly string[]): void {
  const sourceIdSet = new Set(sourceIds);
  expect(copiedIds.every((id) => !sourceIdSet.has(id))).toBe(true);
  expect(new Set(copiedIds).size).toBe(copiedIds.length);
}

describe('cloneLearningTestDraftContent', () => {
  it('should_assign_fresh_ids_and_rewrite_all_question_references_when_cloning', () => {
    const source: LearningTestDraftContent = {
      schemaVersion: 1,
      title: 'Source',
      description: 'Description',
      groups: [
        {
          groupId: 'group-source',
          title: 'Group',
          instruction: document({ type: 'text', text: 'Instruction' }),
          material: document({ type: 'text', text: 'Material' }),
          questions: [
            {
              questionId: 'single-source',
              kind: QUESTION_TYPE.SINGLE_CHOICE,
              prompt: document({ type: 'text', text: 'Single' }),
              options: [{ optionId: 'single-a', label: document({ type: 'text', text: 'A' }) }],
              solution: { correctOptionId: 'single-a' },
              explanation: document({ type: 'text', text: 'Explanation' }),
            },
            {
              questionId: 'multiple-source',
              kind: QUESTION_TYPE.MULTIPLE_CHOICE,
              prompt: document({ type: 'text', text: 'Multiple' }),
              configuration: {
                options: [
                  { optionId: 'multiple-a', label: document({ type: 'text', text: 'A' }) },
                  { optionId: 'multiple-b', label: document({ type: 'text', text: 'B' }) },
                ],
              },
              solution: { correctOptionIds: ['multiple-a', 'multiple-b'] },
              explanation: document({ type: 'text', text: 'Explanation' }),
            },
            {
              questionId: 'text-source',
              kind: QUESTION_TYPE.TEXT,
              prompt: document({ type: 'text', text: 'Text' }),
              configuration: {},
              solution: { acceptedAnswers: ['answer'] },
              explanation: document({ type: 'text', text: 'Explanation' }),
            },
            {
              questionId: 'gaps-source',
              kind: QUESTION_TYPE.GAPS,
              prompt: gapPromptWithListedGap('gap-text', 'gap-select'),
              configuration: {
                gaps: [
                  { gapId: 'gap-text', mode: GAP_MODE.TEXT },
                  {
                    gapId: 'gap-select',
                    mode: GAP_MODE.SELECT,
                    options: [
                      { optionId: 'gap-option-a', label: document({ type: 'text', text: 'A' }) },
                      { optionId: 'gap-option-b', label: document({ type: 'text', text: 'B' }) },
                    ],
                  },
                ],
              },
              solution: {
                gaps: [
                  { gapId: 'gap-text', mode: GAP_MODE.TEXT, acceptedAnswers: ['answer'] },
                  { gapId: 'gap-select', mode: GAP_MODE.SELECT, correctOptionId: 'gap-option-a' },
                ],
              },
              explanation: document({ type: 'text', text: 'Explanation' }),
            },
            {
              questionId: 'matching-source',
              kind: QUESTION_TYPE.MATCHING,
              prompt: document({ type: 'text', text: 'Matching' }),
              configuration: {
                left: [
                  { elementId: 'left-a', label: document({ type: 'text', text: 'A' }) },
                  { elementId: 'left-b', label: document({ type: 'text', text: 'B' }) },
                ],
                right: [
                  { elementId: 'right-a', label: document({ type: 'text', text: '1' }) },
                  { elementId: 'right-b', label: document({ type: 'text', text: '2' }) },
                ],
              },
              solution: {
                pairs: [
                  { leftId: 'left-a', rightId: 'right-b' },
                  { leftId: 'left-b', rightId: 'right-a' },
                ],
              },
              explanation: document({ type: 'text', text: 'Explanation' }),
            },
          ],
        },
      ],
    };
    let sequence = 0;

    const copy = cloneLearningTestDraftContent(source, () => `copy-${++sequence}`);

    expectFreshIds(
      source.groups.map((group) => group.groupId),
      copy.groups.map((group) => group.groupId),
    );
    expectFreshIds(
      source.groups.flatMap((group) => group.questions.map((question) => question.questionId)),
      copy.groups.flatMap((group) => group.questions.map((question) => question.questionId)),
    );
    const [single, multiple, text, gaps, matching] = copy.groups[0]!.questions;
    if (single?.kind !== QUESTION_TYPE.SINGLE_CHOICE) throw new Error('Expected single choice');
    expectFreshIds(
      ['single-a'],
      single.options.map((option) => option.optionId),
    );
    expect(single.solution.correctOptionId).toBe(single.options[0]?.optionId);
    if (multiple?.kind !== QUESTION_TYPE.MULTIPLE_CHOICE) {
      throw new Error('Expected multiple choice');
    }
    expectFreshIds(
      ['multiple-a', 'multiple-b'],
      multiple.configuration.options.map((option) => option.optionId),
    );
    expect(multiple.solution.correctOptionIds).toEqual(
      multiple.configuration.options.map((option) => option.optionId),
    );
    expect(text?.questionId).not.toBe('text-source');
    if (gaps?.kind !== QUESTION_TYPE.GAPS) throw new Error('Expected gaps question');
    expectFreshIds(
      ['gap-text', 'gap-select'],
      gaps.configuration.gaps.map((gap) => gap.gapId),
    );
    const configuredGapIds = gaps.configuration.gaps.map((gap) => gap.gapId);
    expect(extractDocumentGapIds(gaps.prompt)).toEqual(configuredGapIds);
    expect(gaps.solution.gaps.map((gap) => gap.gapId)).toEqual(configuredGapIds);
    const selectGap = gaps.configuration.gaps[1];
    const selectSolution = gaps.solution.gaps[1];
    if (selectGap?.mode !== GAP_MODE.SELECT || selectSolution?.mode !== GAP_MODE.SELECT) {
      throw new Error('Expected matching select gap and solution');
    }
    expectFreshIds(
      ['gap-option-a', 'gap-option-b'],
      selectGap.options.map((option) => option.optionId),
    );
    expect(selectSolution.correctOptionId).toBe(selectGap.options[0]?.optionId);
    if (matching.kind !== QUESTION_TYPE.MATCHING) throw new Error('Expected matching question');
    expectFreshIds(
      ['left-a', 'left-b'],
      matching.configuration.left.map(({ elementId }) => elementId),
    );
    expectFreshIds(
      ['right-a', 'right-b'],
      matching.configuration.right.map(({ elementId }) => elementId),
    );
    expect(matching.solution.pairs).toEqual([
      {
        leftId: matching.configuration.left[0]?.elementId,
        rightId: matching.configuration.right[1]?.elementId,
      },
      {
        leftId: matching.configuration.left[1]?.elementId,
        rightId: matching.configuration.right[0]?.elementId,
      },
    ]);
    expect(source.groups[0]?.questions[0]?.questionId).toBe('single-source');
  });
});
