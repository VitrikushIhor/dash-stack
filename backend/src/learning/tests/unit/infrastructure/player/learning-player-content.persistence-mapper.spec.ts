import { InternalErrorException } from '../../../../../common/exceptions/domain.exception';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { parseStoredLearningTestPlayerContent } from '../../../../infrastructure/persistence/mappers/learning-player-content.persistence-mapper';
import type { LearningTestPlayerContent } from '../../../../application/dto/player/learning-test-player-content';
import { GAP_MODE } from '../../../../domain/enums/gap-mode';
import type {
  GapLearningDocument,
  LearningDocument,
} from '../../../../domain/documents/learning-document.types';

function document(text = ''): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
  };
}

function presentation(): LearningTestPlayerContent {
  return {
    schemaVersion: 1,
    title: 'Matching',
    description: '',
    groups: [
      {
        groupId: 'group-1',
        title: '',
        instruction: document(),
        material: document(),
        questions: [
          {
            questionId: 'q1',
            kind: QUESTION_TYPE.MATCHING,
            prompt: document(),
            configuration: {
              left: [
                { elementId: 'l1', label: document('left 1') },
                { elementId: 'l2', label: document('left 2') },
              ],
              right: [
                { elementId: 'r3', label: document('third') },
                { elementId: 'r1', label: document('first') },
              ],
            },
          },
        ],
      },
    ],
  };
}

describe('parseStoredLearningTestPlayerContent', () => {
  it('should_preserve_the_saved_matching_right_order_instead_of_recomputing_it', () => {
    const stored = presentation();

    expect(parseStoredLearningTestPlayerContent(stored)).toEqual(stored);
  });

  it('should_reject_author_only_fields_and_invalid_persisted_documents', () => {
    const base = presentation();
    const privateData = {
      ...base,
      groups: base.groups.map((group) => ({
        ...group,
        questions: group.questions.map((question) => ({ ...question, solution: { pairs: [] } })),
      })),
    };
    expect(() => parseStoredLearningTestPlayerContent(privateData)).toThrow(
      new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT),
    );

    const malformed = {
      ...base,
      groups: base.groups.map((group) => ({
        ...group,
        questions: group.questions.map((question) => ({
          ...question,
          prompt: { schemaVersion: 1, type: 'doc', content: [{ type: 'script' }] },
        })),
      })),
    };
    expect(() => parseStoredLearningTestPlayerContent(malformed)).toThrow(
      new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT),
    );
  });

  it('should_reject_persisted_content_that_exceeds_group_and_question_limits', () => {
    const base = presentation();
    const group = base.groups[0]!;
    const tooManyGroups = {
      ...base,
      groups: Array.from({ length: 21 }, (_, index) => ({ ...group, groupId: `group-${index}` })),
    };
    const firstQuestion = group.questions[0]!;
    const manyQuestions = Array.from({ length: 101 }, (_, index) => ({
      ...firstQuestion,
      questionId: `question-${index}`,
    }));
    const tooManyQuestions = {
      ...base,
      groups: [
        { ...group, questions: manyQuestions.slice(0, 100) },
        { ...group, groupId: 'group-2', questions: manyQuestions.slice(100) },
      ],
    };

    expect(() => parseStoredLearningTestPlayerContent(tooManyGroups)).toThrow(
      new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT),
    );
    expect(() => parseStoredLearningTestPlayerContent(tooManyQuestions)).toThrow(
      new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT),
    );
  });

  it('should_reject_duplicate_question_ids_and_invalid_matching_sides', () => {
    const base = presentation();
    const group = base.groups[0]!;
    const question = group.questions[0]!;
    const duplicateQuestionIds = {
      ...base,
      groups: [{ ...group, questions: [question, question] }],
    };
    const duplicateLeftIds = {
      ...base,
      groups: base.groups.map((item) => ({
        ...item,
        questions: item.questions.map((itemQuestion) =>
          itemQuestion.kind !== QUESTION_TYPE.MATCHING
            ? itemQuestion
            : {
                ...itemQuestion,
                configuration: {
                  ...itemQuestion.configuration,
                  left: [
                    itemQuestion.configuration.left[0]!,
                    { ...itemQuestion.configuration.left[1]!, elementId: 'l1' },
                  ],
                },
              },
        ),
      })),
    };
    const mismatchedSides = {
      ...base,
      groups: base.groups.map((item) => ({
        ...item,
        questions: item.questions.map((itemQuestion) =>
          itemQuestion.kind !== QUESTION_TYPE.MATCHING
            ? itemQuestion
            : {
                ...itemQuestion,
                configuration: {
                  ...itemQuestion.configuration,
                  right: itemQuestion.configuration.right.slice(1),
                },
              },
        ),
      })),
    };
    const sharedMatchingIds = {
      ...base,
      groups: base.groups.map((item) => ({
        ...item,
        questions: item.questions.map((itemQuestion) =>
          itemQuestion.kind !== QUESTION_TYPE.MATCHING
            ? itemQuestion
            : {
                ...itemQuestion,
                configuration: {
                  ...itemQuestion.configuration,
                  right: itemQuestion.configuration.right.map((element, index) =>
                    index === 0 ? { ...element, elementId: 'l1' } : element,
                  ),
                },
              },
        ),
      })),
    };

    for (const invalid of [
      duplicateQuestionIds,
      duplicateLeftIds,
      mismatchedSides,
      sharedMatchingIds,
    ]) {
      expect(() => parseStoredLearningTestPlayerContent(invalid)).toThrow(
        new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT),
      );
    }
  });

  it('should_keep_gap_nodes_in_a_stored_gaps_prompt', () => {
    const gapsPrompt: GapLearningDocument = {
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'I ' },
            { type: 'gap', gapId: 'gap-1' },
            { type: 'text', text: ' go.' },
          ],
        },
      ],
    };
    const stored: LearningTestPlayerContent = {
      ...presentation(),
      groups: presentation().groups.map((group) => ({
        ...group,
        questions: [
          {
            questionId: 'q-gaps',
            kind: QUESTION_TYPE.GAPS,
            prompt: gapsPrompt,
            configuration: { gaps: [{ gapId: 'gap-1', mode: GAP_MODE.TEXT }] },
          },
        ],
      })),
    };

    expect(parseStoredLearningTestPlayerContent(stored)).toEqual(stored);
  });
});
