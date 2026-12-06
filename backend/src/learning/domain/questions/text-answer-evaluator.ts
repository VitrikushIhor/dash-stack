import { BadRequestException, InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { QUESTION_TYPE } from '../enums/question-type';
import { normalizeTextAnswer } from './normalize-text-answer';
import type { LearningQuestionAnswer } from './learning-question-answer.types';
import type { PublishedTextQuestionContent, TextAnswerResult } from './text-answer.types';

export class TextAnswerEvaluator {
  evaluate(
    question: PublishedTextQuestionContent,
    answer: LearningQuestionAnswer | undefined,
  ): TextAnswerResult {
    assertPublishedTextQuestionIsConsistent(question);

    if (answer !== undefined && answer.questionId !== question.questionId) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
    }
    if (answer !== undefined && answer.kind !== QUESTION_TYPE.TEXT) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
    }

    const response = answer?.kind === QUESTION_TYPE.TEXT ? answer.text : '';
    const normalizedResponse = normalizeTextAnswer(response);
    const text = normalizedResponse ? response : null;
    const isCorrect =
      normalizedResponse !== '' &&
      question.solution.acceptedAnswers.some(
        (accepted) => normalizeTextAnswer(accepted) === normalizedResponse,
      );

    return {
      questionId: question.questionId,
      kind: QUESTION_TYPE.TEXT,
      text,
      acceptedAnswers: question.solution.acceptedAnswers,
      isCorrect,
      earnedPoints: isCorrect ? 1 : 0,
      maxPoints: 1,
    };
  }
}

function assertPublishedTextQuestionIsConsistent(question: PublishedTextQuestionContent): void {
  const normalizedAnswers = question.solution.acceptedAnswers.map(normalizeTextAnswer);
  if (
    question.kind !== QUESTION_TYPE.TEXT ||
    question.questionId.length === 0 ||
    question.configuration === null ||
    Object.keys(question.configuration).length !== 0 ||
    normalizedAnswers.length === 0 ||
    normalizedAnswers.some((answer) => answer.length === 0) ||
    new Set(normalizedAnswers).size !== normalizedAnswers.length
  ) {
    throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
  }
}
