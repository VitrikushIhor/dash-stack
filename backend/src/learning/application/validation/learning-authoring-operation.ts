import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_IDENTIFIER_LIMITS } from '../../domain/constant/learning-identifier-limits';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import type { LearningAuthoringOperation } from '../ports/authoring/learning-authoring-ticket.port';
import { LEARNING_OPERATION_NAME } from '../ports/learning-operation-ticket.port';

const TOPIC_RESOURCE_ERRORS = {
  missing: LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED,
  invalid: LEARNING_ERRORS.INVALID_TOPIC_ID,
} as const;

const TEST_RESOURCE_ERRORS = {
  missing: LEARNING_ERRORS.TEST_ID_IS_REQUIRED,
  invalid: LEARNING_ERRORS.INVALID_TEST_ID,
} as const;

const TEST_VISIBILITIES: readonly string[] = Object.values(LEARNING_TEST_VISIBILITY);

type LearningTopicAuthoringOperation = Extract<LearningAuthoringOperation, { topicId: string }>;

export function isTopicAuthoringOperation(
  operation: LearningAuthoringOperation,
): operation is LearningTopicAuthoringOperation {
  return 'topicId' in operation;
}

export function learningAuthoringResourceId(operation: LearningAuthoringOperation): string {
  return isTopicAuthoringOperation(operation) ? operation.topicId : operation.testId;
}

function resourceErrorsOf(operation: LearningAuthoringOperation) {
  return isTopicAuthoringOperation(operation) ? TOPIC_RESOURCE_ERRORS : TEST_RESOURCE_ERRORS;
}

function visibilityErrorOf(operation: LearningAuthoringOperation): string | null {
  switch (operation.operationName) {
    case LEARNING_OPERATION_NAME.CHANGE_TEST_VISIBILITY:
      return TEST_VISIBILITIES.includes(operation.visibility)
        ? null
        : LEARNING_ERRORS.INVALID_TEST_VISIBILITY;
    case LEARNING_OPERATION_NAME.CHANGE_TOPIC_VISIBILITY:
      return TEST_VISIBILITIES.includes(operation.visibility)
        ? null
        : LEARNING_ERRORS.INVALID_TOPIC_VISIBILITY;
    default:
      return null;
  }
}

export function validateLearningAuthoringOperation(
  operation: LearningAuthoringOperation,
  actorUserId: string,
): void {
  if (!actorUserId) throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  const resourceId = learningAuthoringResourceId(operation);
  const resourceErrors = resourceErrorsOf(operation);
  if (!resourceId) throw new BadRequestException(resourceErrors.missing);
  if (resourceId.length > LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH) {
    throw new BadRequestException(resourceErrors.invalid);
  }
  if (!Number.isSafeInteger(operation.revision) || operation.revision < 0)
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  const visibilityError = visibilityErrorOf(operation);
  if (visibilityError) throw new BadRequestException(visibilityError);
}
