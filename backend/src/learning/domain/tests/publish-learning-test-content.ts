import { publishSingleChoiceContent } from '../questions/publish-single-choice-content';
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
      questions: group.questions.map(publishSingleChoiceContent),
    })),
  };
}
