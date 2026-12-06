import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { countDocumentGraphemes } from '../documents/count-document-graphemes';
import { countTextGraphemes } from '../documents/count-text-graphemes';
import { extractDocumentText } from '../documents/extract-document-text';
import { normalizeTextAnswer } from './normalize-text-answer';
import { TEXT_ANSWER_LIMITS, type TextQuestionDraftContent } from './text-answer.types';
import { LEARNING_QUESTION_LIMITS } from './learning-question-limits';

export function validateTextQuestionPublication(question: TextQuestionDraftContent): void {
  if (!extractDocumentText(question.prompt).trim()) {
    throw new BadRequestException(LEARNING_ERRORS.PROMPT_CANNOT_BE_EMPTY);
  }
  if (countDocumentGraphemes(question.prompt) > LEARNING_QUESTION_LIMITS.MAX_PROMPT_GRAPHEMES) {
    throw new BadRequestException(LEARNING_ERRORS.PROMPT_TEXT_LIMIT_EXCEEDED);
  }
  if (
    countDocumentGraphemes(question.explanation) >
    LEARNING_QUESTION_LIMITS.MAX_EXPLANATION_GRAPHEMES
  ) {
    throw new BadRequestException(LEARNING_ERRORS.EXPLANATION_TEXT_LIMIT_EXCEEDED);
  }
  if (question.solution.acceptedAnswers.length === 0) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_CANNOT_BE_EMPTY);
  }
  if (question.solution.acceptedAnswers.length > TEXT_ANSWER_LIMITS.MAX_ACCEPTED_ANSWERS) {
    throw new BadRequestException(LEARNING_ERRORS.TOO_MANY_TEXT_ACCEPTED_ANSWERS);
  }

  const normalizedAnswers = new Set<string>();
  for (const answer of question.solution.acceptedAnswers) {
    const normalized = normalizeTextAnswer(answer);
    if (!normalized) {
      throw new BadRequestException(LEARNING_ERRORS.TEXT_ACCEPTED_ANSWER_CANNOT_BE_EMPTY);
    }
    if (countTextGraphemes(answer) > TEXT_ANSWER_LIMITS.MAX_ANSWER_GRAPHEMES) {
      throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_LENGTH_LIMIT_EXCEEDED);
    }
    if (normalizedAnswers.has(normalized)) {
      throw new BadRequestException(LEARNING_ERRORS.TEXT_ACCEPTED_ANSWERS_MUST_BE_UNIQUE);
    }
    normalizedAnswers.add(normalized);
  }
}
