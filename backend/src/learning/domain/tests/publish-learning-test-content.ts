import { publishSingleChoiceContent } from '../questions/publish-single-choice-content';
import { publishTextQuestionContent } from '../questions/publish-text-question-content';
import { QUESTION_TYPE } from '../enums/question-type';
import { publishMultipleChoiceContent } from '../questions/publish-multiple-choice-content';
import { publishGapsContent } from '../questions/publish-gaps-content';
import { publishMatchingContent } from '../questions/publish-matching-content';
import type {
  LearningTestDraftContent,
  PublishedLearningTestContent,
} from './learning-test-content.types';
import { validateLearningTestPublication } from './validate-learning-test-publication';

export function publishLearningTestContent(
  draft: LearningTestDraftContent,
): PublishedLearningTestContent {
  validateLearningTestPublication(draft);

  return {
    schemaVersion: draft.schemaVersion,
    title: draft.title,
    description: draft.description,
    groups: draft.groups.map((group) => ({
      groupId: group.groupId,
      title: group.title,
      instruction: structuredClone(group.instruction),
      material: structuredClone(group.material),
      questions: group.questions.map((question) => {
        switch (question.kind) {
          case QUESTION_TYPE.SINGLE_CHOICE:
            return publishSingleChoiceContent(question);
          case QUESTION_TYPE.MULTIPLE_CHOICE:
            return publishMultipleChoiceContent(question);
          case QUESTION_TYPE.TEXT:
            return publishTextQuestionContent(question);
          case QUESTION_TYPE.GAPS:
            return publishGapsContent(question);
          case QUESTION_TYPE.MATCHING:
            return publishMatchingContent(question);
        }
      }),
    })),
  };
}
