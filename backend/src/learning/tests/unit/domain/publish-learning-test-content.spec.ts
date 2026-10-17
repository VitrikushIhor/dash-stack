import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { publishLearningTestContent } from '../../../domain/tests/publish-learning-test-content';
import type { LearningTestDraftContent } from '../../../domain/tests/learning-test-content.types';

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
});
