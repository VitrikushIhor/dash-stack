import { validateAuthEnvironment } from './common/configs/auth-environment.validator';
import { validateLearningEnvironment } from './learning/infrastructure/security/learning-environment.validator';

export function validateAppEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  validateAuthEnvironment(environment);
  validateLearningEnvironment(environment);
  return environment;
}
