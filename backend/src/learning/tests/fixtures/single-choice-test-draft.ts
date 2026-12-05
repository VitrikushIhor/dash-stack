import type { LearningTestDraftContent } from '../../domain/tests/learning-test-content.types';
import { QUESTION_TYPE } from '../../domain/enums/question-type';

export type SingleChoiceTestDraftOptions = {
  readonly title: string;
  readonly description: string;
  readonly groupTitle: string;
  readonly instruction: string;
  readonly material: string;
  readonly prompt: string;
  readonly correctAnswer: string;
  readonly incorrectAnswer: string;
  readonly explanation: string;
};

export function learningTestDocument(text: string) {
  return {
    schemaVersion: 1 as const,
    type: 'doc' as const,
    content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
  };
}

export function singleChoiceTestDraft(
  options: SingleChoiceTestDraftOptions,
): LearningTestDraftContent {
  return {
    schemaVersion: 1,
    title: options.title,
    description: options.description,
    groups: [
      {
        groupId: 'group-1',
        title: options.groupTitle,
        instruction: learningTestDocument(options.instruction),
        material: learningTestDocument(options.material),
        questions: [
          {
            questionId: 'question-1',
            kind: QUESTION_TYPE.SINGLE_CHOICE,
            prompt: learningTestDocument(options.prompt),
            options: [
              { optionId: 'option-a', label: learningTestDocument(options.correctAnswer) },
              { optionId: 'option-b', label: learningTestDocument(options.incorrectAnswer) },
            ],
            solution: { correctOptionId: 'option-a' },
            explanation: learningTestDocument(options.explanation),
          },
        ],
      },
    ],
  };
}
