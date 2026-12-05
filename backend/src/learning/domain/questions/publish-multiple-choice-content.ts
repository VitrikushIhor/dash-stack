import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import type {
  MultipleChoiceDraftContent,
  PublishedMultipleChoiceContent,
} from './multiple-choice.types';
import { validateMultipleChoicePublication } from './validate-multiple-choice-publication';

export function publishMultipleChoiceContent(
  draft: MultipleChoiceDraftContent,
): PublishedMultipleChoiceContent {
  validateMultipleChoicePublication(draft);
  const correctOptionIds = draft.solution.correctOptionIds;
  if (correctOptionIds.length === 0) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_IDS_ARE_REQUIRED);
  }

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
    solution: { correctOptionIds },
    explanation: draft.explanation,
  });
}
