import type {
  PublishedTextQuestionContent,
  TextQuestionContent,
} from '../../domain/questions/text-answer.types';

export function toTextQuestionPlayer(question: PublishedTextQuestionContent): TextQuestionContent {
  return {
    questionId: question.questionId,
    kind: question.kind,
    prompt: question.prompt,
  };
}
