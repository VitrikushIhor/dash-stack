import { toLearningTestPlayer } from '../../../application/projections/to-learning-test-player';
import type { LearningDocument } from '../../../domain/documents/learning-document.types';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { PublishedSingleChoiceContent } from '../../../domain/questions/single-choice.types';
import type { PublishedLearningTestContent } from '../../../domain/tests/learning-test-content.types';

function document(text: string): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function question(questionId: string): PublishedSingleChoiceContent {
  return {
    questionId,
    kind: QUESTION_TYPE.SINGLE_CHOICE,
    prompt: document(`Prompt ${questionId}`),
    options: [
      { optionId: 'b', label: document('is') },
      { optionId: 'a', label: document('will') },
    ],
    solution: { correctOptionId: 'a' },
    explanation: document('Private explanation'),
  };
}

describe('toLearningTestPlayer', () => {
  const published = {
    schemaVersion: 1,
    title: 'Future forms',
    description: 'Practice',
    groups: [
      {
        groupId: 'g2',
        title: 'Reading',
        instruction: document('Read first'),
        material: document('Shared text'),
        questions: [question('q2'), question('q1')],
      },
      {
        groupId: 'g1',
        title: '',
        instruction: document('Choose'),
        material: document(''),
        questions: [question('q3')],
      },
    ],
  } satisfies PublishedLearningTestContent;

  const expected = {
    schemaVersion: 1,
    title: 'Future forms',
    description: 'Practice',
    groups: [
      {
        groupId: 'g2',
        title: 'Reading',
        instruction: document('Read first'),
        material: document('Shared text'),
        questions: ['q2', 'q1'].map((questionId) => ({
          questionId,
          kind: QUESTION_TYPE.SINGLE_CHOICE,
          prompt: document(`Prompt ${questionId}`),
          options: [
            { optionId: 'b', label: document('is') },
            { optionId: 'a', label: document('will') },
          ],
        })),
      },
      {
        groupId: 'g1',
        title: '',
        instruction: document('Choose'),
        material: document(''),
        questions: [
          {
            questionId: 'q3',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: document('Prompt q3'),
            options: [
              { optionId: 'b', label: document('is') },
              { optionId: 'a', label: document('will') },
            ],
          },
        ],
      },
    ],
  };

  it('should_preserve_visible_content_and_order_when_projecting_multiple_groups', () => {
    const result = toLearningTestPlayer(published);

    expect(result).toEqual(expected);
  });

  it('should_exclude_solutions_and_explanations_from_every_question', () => {
    const result = toLearningTestPlayer(published);

    expect(result).toEqual(expected);
    for (const group of result.groups) {
      for (const item of group.questions) {
        expect(item).not.toHaveProperty('solution');
        expect(item).not.toHaveProperty('explanation');
      }
    }
  });

  it('should_exclude_extra_metadata_when_runtime_objects_contain_private_fields', () => {
    const input = {
      ...published,
      ownerNotes: 'Private notes',
      groups: published.groups.map((group) => ({
        ...group,
        authorNotes: 'Private group notes',
        questions: group.questions.map((item) => ({
          ...item,
          internalFeedback: 'Private feedback',
          options: item.options.map((option) => ({
            ...option,
            isCorrect: option.optionId === 'a',
          })),
        })),
      })),
    };

    const result = toLearningTestPlayer(input);

    expect(result).toEqual(expected);
  });
});
