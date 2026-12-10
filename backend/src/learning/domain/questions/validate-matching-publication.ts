import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import type { LearningDocument } from '../documents/learning-document.types';
import { normalizeChoiceLabel } from './normalize-choice-label';
import { MATCHING_LIMITS, type MatchingDraftContent } from './matching.types';
import {
  validateChoiceLabelContentLimits,
  validateLearningQuestionContentLimits,
} from './validate-learning-question-content-limits';

export function validateMatchingPublication(question: MatchingDraftContent): void {
  validateLearningQuestionContentLimits(question);
  const { left, right } = question.configuration;
  if (
    left.length < MATCHING_LIMITS.MIN_PAIRS ||
    left.length > MATCHING_LIMITS.MAX_PAIRS ||
    right.length !== left.length
  ) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }

  validateChoiceLabelContentLimits([...left, ...right]);
  validateSide(
    left.map(({ elementId }) => elementId),
    left.map(({ label }) => label),
  );
  validateSide(
    right.map(({ elementId }) => elementId),
    right.map(({ label }) => label),
  );

  const leftIds = new Set(left.map(({ elementId }) => elementId));
  const rightIds = new Set(right.map(({ elementId }) => elementId));
  if ([...leftIds].some((elementId) => rightIds.has(elementId))) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }
  const pairsByLeft = new Map<string, string>();
  const assignedRightIds = new Set<string>();
  for (const pair of question.solution.pairs) {
    if (
      !leftIds.has(pair.leftId) ||
      !rightIds.has(pair.rightId) ||
      pairsByLeft.has(pair.leftId) ||
      assignedRightIds.has(pair.rightId)
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
    }
    pairsByLeft.set(pair.leftId, pair.rightId);
    assignedRightIds.add(pair.rightId);
  }
  if (pairsByLeft.size !== left.length || assignedRightIds.size !== right.length) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }
}

function validateSide(ids: readonly string[], labels: readonly LearningDocument[]): void {
  const uniqueIds = new Set(ids);
  if (uniqueIds.size !== ids.length) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }
  const normalizedLabels = labels.map((label) => normalizeChoiceLabel(label));
  if (normalizedLabels.some((label) => label.length === 0)) {
    throw new BadRequestException(LEARNING_ERRORS.OPTION_LABEL_CANNOT_BE_EMPTY);
  }
  if (new Set(normalizedLabels).size !== normalizedLabels.length) {
    throw new BadRequestException(LEARNING_ERRORS.OPTION_LABELS_MUST_BE_UNIQUE);
  }
}
