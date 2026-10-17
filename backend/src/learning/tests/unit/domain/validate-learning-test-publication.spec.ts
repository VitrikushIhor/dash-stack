import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import type { LearningDocument } from '../../../domain/documents/learning-document.types';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { SingleChoiceDraftContent } from '../../../domain/questions/single-choice.types';
import type {
  LearningTestDraftContent,
  LearningTestDraftGroup,
} from '../../../domain/tests/learning-test-content.types';
import { validateLearningTestPublication } from '../../../domain/tests/validate-learning-test-publication';

function document(text = ''): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function question(): SingleChoiceDraftContent {
  return {
    questionId: 'q1',
    kind: QUESTION_TYPE.SINGLE_CHOICE,
    prompt: document('Choose'),
    options: [
      { optionId: 'a', label: document('will') },
      { optionId: 'b', label: document('is') },
    ],
    solution: { correctOptionId: 'a' },
    explanation: document(),
  };
}

function group(
  groupId: string,
  questions: readonly SingleChoiceDraftContent[] = [],
): LearningTestDraftGroup {
  return { groupId, title: '', instruction: document(), material: document(), questions };
}

function draft(groups: readonly LearningTestDraftGroup[]): LearningTestDraftContent {
  return { schemaVersion: 1, title: 'Future forms', description: '', groups };
}

describe('validateLearningTestPublication', () => {
  it('should_accept_publication_when_optional_content_and_one_group_are_empty', () => {
    const input = draft([group('g1'), group('g2', [question()])]);

    expect(() => validateLearningTestPublication(input)).not.toThrow();
  });

  it.each(['', ' \t\n '])(
    'should_reject_publication_when_title_is_empty_or_whitespace_%j',
    (title) => {
      const input = { ...draft([group('g1', [question()])]), title };

      expect(() => validateLearningTestPublication(input)).toThrow(BadRequestException);
      expect(() => validateLearningTestPublication(input)).toThrow('Test title cannot be empty');
    },
  );

  it.each([{ groups: [] }, { groups: [group('g1')] }, { groups: [group('g1'), group('g2')] }])(
    'should_reject_publication_when_all_groups_have_no_questions_%j',
    ({ groups }) => {
      const input = draft(groups);

      expect(() => validateLearningTestPublication(input)).toThrow(BadRequestException);
      expect(() => validateLearningTestPublication(input)).toThrow(
        'Test must contain at least one question',
      );
    },
  );

  it('should_reject_publication_when_a_question_in_a_later_group_is_incomplete', () => {
    const incomplete = { ...question(), questionId: 'q2', solution: { correctOptionId: null } };
    const input = draft([group('g1', [question()]), group('g2', [incomplete])]);

    expect(() => validateLearningTestPublication(input)).toThrow('Correct option id is required');
  });

  it('should_reject_publication_when_a_later_question_in_the_same_group_is_invalid', () => {
    const invalid = { ...question(), questionId: 'q2', prompt: document('') };
    const input = draft([group('g1', [question(), invalid])]);

    expect(() => validateLearningTestPublication(input)).toThrow('Prompt cannot be empty');
  });
});
