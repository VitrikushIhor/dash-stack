import { LEARNING_IDENTIFIER_LIMITS } from '../../domain/constant/learning-identifier-limits';

const OPERATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidLearningId(id: string): boolean {
  return id.length > 0 && id.length <= LEARNING_IDENTIFIER_LIMITS.MAX_ID_LENGTH;
}

export function isNonNegativeRevision(revision: number): boolean {
  return Number.isSafeInteger(revision) && revision >= 0;
}

export function isLearningOperationId(operationId: string): boolean {
  return OPERATION_ID_PATTERN.test(operationId);
}
