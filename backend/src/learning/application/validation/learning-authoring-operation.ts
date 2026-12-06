import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import type { LearningAuthoringOperation } from '../ports/learning-authoring-ticket.port';

export function validateLearningAuthoringOperation(
  operation: LearningAuthoringOperation,
  actorUserId: string,
): void {
  if (!actorUserId) throw new BadRequestException(LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED);
  const isTopicOperation =
    operation.operationName === 'PUBLISH_TOPIC' ||
    operation.operationName === 'CHANGE_TOPIC_VISIBILITY';
  const resourceId = isTopicOperation ? operation.topicId : operation.testId;
  if (!resourceId) {
    throw new BadRequestException(
      isTopicOperation ? LEARNING_ERRORS.TOPIC_ID_IS_REQUIRED : LEARNING_ERRORS.TEST_ID_IS_REQUIRED,
    );
  }
  if (resourceId.length > 256) {
    throw new BadRequestException(
      isTopicOperation ? LEARNING_ERRORS.INVALID_TOPIC_ID : LEARNING_ERRORS.INVALID_TEST_ID,
    );
  }
  if (!Number.isSafeInteger(operation.revision) || operation.revision < 0)
    throw new BadRequestException(LEARNING_ERRORS.EXPECTED_REVISION_MUST_BE_NON_NEGATIVE);
  if (
    (operation.operationName === 'CHANGE_TEST_VISIBILITY' ||
      operation.operationName === 'CHANGE_TOPIC_VISIBILITY') &&
    !Object.values(LEARNING_TEST_VISIBILITY).includes(operation.visibility)
  )
    throw new BadRequestException(
      operation.operationName === 'CHANGE_TOPIC_VISIBILITY'
        ? LEARNING_ERRORS.INVALID_TOPIC_VISIBILITY
        : LEARNING_ERRORS.INVALID_TEST_VISIBILITY,
    );
}
