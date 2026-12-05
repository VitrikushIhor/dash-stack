import { parseLearningOperationKeyRing } from './learning-operation-key-ring';

export function validateLearningEnvironment(environment: Record<string, unknown>): void {
  if (
    environment.NODE_ENV !== 'production' &&
    environment.LEARNING_OPERATION_SIGNING_KEYS === undefined &&
    environment.LEARNING_OPERATION_ACTIVE_KEY_VERSION === undefined
  )
    return;
  parseLearningOperationKeyRing(
    environment.LEARNING_OPERATION_SIGNING_KEYS,
    environment.LEARNING_OPERATION_ACTIVE_KEY_VERSION,
  );
}
