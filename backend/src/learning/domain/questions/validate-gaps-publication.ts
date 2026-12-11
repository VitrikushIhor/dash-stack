import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { extractDocumentGapIds, extractDocumentText } from '../documents/extract-document-text';
import { countTextGraphemes } from '../documents/count-text-graphemes';
import { normalizeChoiceLabel } from './normalize-choice-label';
import { normalizeTextAnswer } from './normalize-text-answer';
import { GAPS_LIMITS, type GapOption, type GapsDraftContent, type GapSolution } from './gaps.types';
import { CHOICE_LIMITS } from './choice-limits';
import { TEXT_ANSWER_LIMITS } from './text-answer.types';
import {
  validateChoiceLabelContentLimits,
  validateLearningQuestionContentLimits,
} from './validate-learning-question-content-limits';
import { GAP_MODE } from '../enums/gap-mode';

export function validateGapsPublication(question: GapsDraftContent): void {
  validateLearningQuestionContentLimits(question);
  if (!extractDocumentText(question.prompt).trim()) {
    throw new BadRequestException(LEARNING_ERRORS.PROMPT_CANNOT_BE_EMPTY);
  }

  const definitions = question.configuration.gaps;
  const promptGapIds = extractDocumentGapIds(question.prompt);
  if (
    definitions.length === 0 ||
    definitions.length > GAPS_LIMITS.MAX_GAPS ||
    new Set(promptGapIds).size !== promptGapIds.length ||
    new Set(definitions.map((gap) => gap.gapId)).size !== definitions.length ||
    !sameIds(
      promptGapIds,
      definitions.map((gap) => gap.gapId),
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  }

  const solutionsById = new Map<string, GapSolution>();
  for (const solution of question.solution.gaps) {
    if (solutionsById.has(solution.gapId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
    }
    solutionsById.set(solution.gapId, solution);
  }
  if (
    !sameIds(
      [...solutionsById.keys()],
      definitions.map((gap) => gap.gapId),
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  }

  for (const definition of definitions) {
    const solution = solutionsById.get(definition.gapId);
    if (solution === undefined || solution.mode !== definition.mode) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
    }
    if (definition.mode === GAP_MODE.TEXT && solution.mode === GAP_MODE.TEXT) {
      validateTextGapSolution(solution);
      continue;
    }
    if (definition.mode === GAP_MODE.SELECT && solution.mode === GAP_MODE.SELECT) {
      validateChoiceLabelContentLimits(definition.options);
      validateSelectGap(definition.options, solution.correctOptionId);
      continue;
    }
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  }
}

function validateTextGapSolution(
  solution: Extract<GapSolution, { mode: typeof GAP_MODE.TEXT }>,
): void {
  if (
    solution.acceptedAnswers.length === 0 ||
    solution.acceptedAnswers.length > TEXT_ANSWER_LIMITS.MAX_ACCEPTED_ANSWERS
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_CANNOT_BE_EMPTY);
  }
  const normalized = solution.acceptedAnswers.map(normalizeTextAnswer);
  if (normalized.some((answer) => answer.length === 0)) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ACCEPTED_ANSWER_CANNOT_BE_EMPTY);
  }
  if (new Set(normalized).size !== normalized.length) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ACCEPTED_ANSWERS_MUST_BE_UNIQUE);
  }
  if (
    solution.acceptedAnswers.some(
      (answer) => countTextGraphemes(answer) > TEXT_ANSWER_LIMITS.MAX_ANSWER_GRAPHEMES,
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_LENGTH_LIMIT_EXCEEDED);
  }
}

function validateSelectGap(options: readonly GapOption[], correctOptionId: string | null): void {
  if (options.length < 2 || options.length > CHOICE_LIMITS.MAX_OPTIONS) {
    throw new BadRequestException(LEARNING_ERRORS.OPTIONS_MUST_BE_BETWEEN_2_AND_10);
  }
  const optionIds = new Set<string>();
  const labels = new Set<string>();
  for (const option of options) {
    if (!option.optionId.trim() || optionIds.has(option.optionId)) {
      throw new BadRequestException(LEARNING_ERRORS.OPTION_IDS_MUST_BE_UNIQUE);
    }
    const label = normalizeChoiceLabel(option.label);
    if (!label) throw new BadRequestException(LEARNING_ERRORS.OPTION_LABEL_CANNOT_BE_EMPTY);
    if (labels.has(label)) {
      throw new BadRequestException(LEARNING_ERRORS.OPTION_LABELS_MUST_BE_UNIQUE);
    }
    optionIds.add(option.optionId);
    labels.add(label);
  }
  if (!correctOptionId?.trim()) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_ID_IS_REQUIRED);
  }
  if (!optionIds.has(correctOptionId)) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_ID_MUST_BE_VALID);
  }
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id) => right.includes(id));
}
