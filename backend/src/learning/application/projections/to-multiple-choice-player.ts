import type { PublishedMultipleChoiceContent } from '../../domain/questions/multiple-choice.types';
import type { MultipleChoicePlayerContent } from '../dto/player/learning-test-player-content';

export function toMultipleChoicePlayer(
  question: PublishedMultipleChoiceContent,
): MultipleChoicePlayerContent {
  return {
    questionId: question.questionId,
    kind: question.kind,
    prompt: question.prompt,
    options: question.configuration.options.map(({ optionId, label }) => ({ optionId, label })),
  };
}
