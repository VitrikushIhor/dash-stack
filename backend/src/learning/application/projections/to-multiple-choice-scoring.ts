import type {
  PublishedMultipleChoiceContent,
  PublishedMultipleChoiceQuestion,
} from '../../domain/questions/multiple-choice.types';

export function toMultipleChoiceScoring(
  question: PublishedMultipleChoiceContent,
): PublishedMultipleChoiceQuestion {
  return {
    questionId: question.questionId,
    kind: question.kind,
    optionIds: question.configuration.options.map((option) => option.optionId),
    correctOptionIds: question.solution.correctOptionIds,
  };
}
