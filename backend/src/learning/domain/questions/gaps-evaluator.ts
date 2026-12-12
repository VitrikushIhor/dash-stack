import {
  BadRequestException,
  InternalErrorException,
} from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { QUESTION_TYPE } from '../enums/question-type';
import { normalizeTextAnswer } from './normalize-text-answer';
import {
  GAPS_LIMITS,
  type GapAnswer,
  type GapResult,
  type GapsAnswer,
  type GapsResult,
  type GapsScoringDefinition,
  type GapsScoringQuestion,
  type PublishedGapSolution,
} from './gaps.types';
import { TEXT_ANSWER_LIMITS } from './text-answer.types';
import { CHOICE_LIMITS } from './choice-limits';
import { GAP_MODE } from '../enums/gap-mode';

export class GapsEvaluator {
  evaluate(question: GapsScoringQuestion, answer: GapsAnswer | undefined): GapsResult {
    assertPublishedGapsQuestionIsConsistent(question);
    if (
      answer !== undefined &&
      (answer.questionId !== question.questionId || answer.kind !== QUESTION_TYPE.GAPS)
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
    }

    const definitionsById = new Map(
      question.configuration.gaps.map((definition) => [definition.gapId, definition]),
    );
    const solutionsById = new Map(
      question.solution.gaps.map((solution) => [solution.gapId, solution]),
    );
    const answersById = new Map<string, GapAnswer>();
    for (const gapAnswer of answer?.gaps ?? []) {
      const definition = definitionsById.get(gapAnswer.gapId);
      if (
        definition === undefined ||
        definition.mode !== gapAnswer.mode ||
        answersById.has(gapAnswer.gapId) ||
        !isAnswerValidForDefinition(gapAnswer, definition)
      ) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      answersById.set(gapAnswer.gapId, gapAnswer);
    }

    const gaps = question.configuration.gaps.map((definition) => {
      const solution = solutionsById.get(definition.gapId);
      if (solution === undefined) {
        throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
      }
      return evaluateGap(definition, solution, answersById.get(definition.gapId));
    });
    const earnedPoints = gaps.reduce((total, gap) => total + gap.earnedPoints, 0);

    return {
      questionId: question.questionId,
      kind: QUESTION_TYPE.GAPS,
      gaps,
      earnedPoints,
      maxPoints: gaps.length,
    };
  }
}

function evaluateGap(
  definition: GapsScoringDefinition,
  solution: PublishedGapSolution,
  answer: GapAnswer | undefined,
): GapResult {
  if (definition.mode === GAP_MODE.TEXT && solution.mode === GAP_MODE.TEXT) {
    const response = answer?.mode === GAP_MODE.TEXT ? answer.text : '';
    const normalizedResponse = normalizeTextAnswer(response);
    const isCorrect =
      normalizedResponse !== '' &&
      solution.acceptedAnswers.some(
        (acceptedAnswer) => normalizeTextAnswer(acceptedAnswer) === normalizedResponse,
      );
    return {
      gapId: definition.gapId,
      mode: GAP_MODE.TEXT,
      text: normalizedResponse === '' ? null : response,
      acceptedAnswers: solution.acceptedAnswers,
      isCorrect,
      earnedPoints: isCorrect ? 1 : 0,
      maxPoints: 1,
    };
  }

  if (definition.mode === GAP_MODE.SELECT && solution.mode === GAP_MODE.SELECT) {
    const selectedOptionId = answer?.mode === GAP_MODE.SELECT ? answer.selectedOptionId : null;
    const isCorrect = selectedOptionId === solution.correctOptionId;
    return {
      gapId: definition.gapId,
      mode: GAP_MODE.SELECT,
      selectedOptionId,
      correctOptionId: solution.correctOptionId,
      isCorrect,
      earnedPoints: isCorrect ? 1 : 0,
      maxPoints: 1,
    };
  }

  throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
}

function assertPublishedGapsQuestionIsConsistent(question: GapsScoringQuestion): void {
  const definitionsById = new Map<string, GapsScoringDefinition>();
  for (const definition of question.configuration.gaps) {
    if (
      !definition.gapId.trim() ||
      definitionsById.has(definition.gapId) ||
      !isDefinitionValid(definition)
    ) {
      throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
    }
    definitionsById.set(definition.gapId, definition);
  }

  const solutionsById = new Map<string, PublishedGapSolution>();
  for (const solution of question.solution.gaps) {
    const definition = definitionsById.get(solution.gapId);
    if (
      definition === undefined ||
      definition.mode !== solution.mode ||
      solutionsById.has(solution.gapId) ||
      !isSolutionValid(solution, definition)
    ) {
      throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
    }
    solutionsById.set(solution.gapId, solution);
  }

  if (
    question.kind !== QUESTION_TYPE.GAPS ||
    !question.questionId.trim() ||
    definitionsById.size === 0 ||
    definitionsById.size > GAPS_LIMITS.MAX_GAPS ||
    solutionsById.size !== definitionsById.size
  ) {
    throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
  }
}

function isDefinitionValid(definition: GapsScoringDefinition): boolean {
  if (definition.mode === GAP_MODE.TEXT) return true;
  const optionIds = definition.optionIds;
  return (
    optionIds.length >= 2 &&
    optionIds.length <= CHOICE_LIMITS.MAX_OPTIONS &&
    optionIds.every((id) => id.trim().length > 0) &&
    new Set(optionIds).size === optionIds.length
  );
}

function isSolutionValid(
  solution: PublishedGapSolution,
  definition: GapsScoringDefinition,
): boolean {
  if (solution.mode === GAP_MODE.TEXT && definition.mode === GAP_MODE.TEXT) {
    const normalizedAnswers = solution.acceptedAnswers.map(normalizeTextAnswer);
    return (
      normalizedAnswers.length > 0 &&
      normalizedAnswers.length <= TEXT_ANSWER_LIMITS.MAX_ACCEPTED_ANSWERS &&
      normalizedAnswers.every((answer) => answer.length > 0) &&
      new Set(normalizedAnswers).size === normalizedAnswers.length
    );
  }

  return (
    solution.mode === GAP_MODE.SELECT &&
    definition.mode === GAP_MODE.SELECT &&
    definition.optionIds.includes(solution.correctOptionId)
  );
}

function isAnswerValidForDefinition(answer: GapAnswer, definition: GapsScoringDefinition): boolean {
  if (answer.mode === GAP_MODE.TEXT && definition.mode === GAP_MODE.TEXT) return true;
  return (
    answer.mode === GAP_MODE.SELECT &&
    definition.mode === GAP_MODE.SELECT &&
    (answer.selectedOptionId === null || definition.optionIds.includes(answer.selectedOptionId))
  );
}
