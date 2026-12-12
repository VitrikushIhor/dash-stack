export const LEARNING_PLATFORM_ROLE = {
  MODERATOR: 'MODERATOR',
  SENIOR_MODERATOR: 'SENIOR_MODERATOR',
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
} as const;

export type LearningPlatformRole =
  (typeof LEARNING_PLATFORM_ROLE)[keyof typeof LEARNING_PLATFORM_ROLE];

export const LEARNING_PLATFORM_ROLES = Object.values(LEARNING_PLATFORM_ROLE);

export const LEARNING_PLATFORM_ROLE_CHANGE = {
  CONFIRMATION: 'CONFIRM_PLATFORM_ROLE_CHANGE',
  MAX_USER_ID_LENGTH: 128,
  MIN_REASON_LENGTH: 8,
  MAX_REASON_LENGTH: 500,
  DEFAULT_PAGE_SIZE: 50,
  MAX_PAGE_SIZE: 100,
  INITIAL_REVISION: 0,
} as const;

export function isLearningPlatformRole(value: unknown): value is LearningPlatformRole {
  return LEARNING_PLATFORM_ROLES.some((role) => role === value);
}
