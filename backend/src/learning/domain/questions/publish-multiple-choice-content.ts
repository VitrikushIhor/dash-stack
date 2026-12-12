import type {
  MultipleChoiceDraftContent,
  PublishedMultipleChoiceContent,
} from './multiple-choice.types';
import { validateMultipleChoicePublication } from './validate-multiple-choice-publication';

export function publishMultipleChoiceContent(
  draft: MultipleChoiceDraftContent,
): PublishedMultipleChoiceContent {
  validateMultipleChoicePublication(draft);

  return structuredClone({
    questionId: draft.questionId,
    kind: draft.kind,
    prompt: draft.prompt,
    configuration: {
      options: draft.configuration.options.map((option) => ({
        optionId: option.optionId,
        label: option.label,
      })),
    },
    solution: { correctOptionIds: draft.solution.correctOptionIds },
    explanation: draft.explanation,
  });
}
