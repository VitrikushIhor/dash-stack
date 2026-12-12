import { z } from 'zod';
import { LEARNING_PLATFORM_BOOTSTRAP } from '../domain/platform/learning-platform-bootstrap';

const POSTGRES_PROTOCOLS = ['postgres://', 'postgresql://'] as const;

// C0 controls, then DEL and the C1 controls.
const CONTROL_CODE_POINT_RANGES = [
  { first: 0x00, last: 0x1f },
  { first: 0x7f, last: 0x9f },
] as const;

function isControlCharacter(character: string): boolean {
  const codePoint = character.codePointAt(0) ?? 0;
  return CONTROL_CODE_POINT_RANGES.some(
    (range) => codePoint >= range.first && codePoint <= range.last,
  );
}

const learningPlatformBootstrapEnvironmentSchema = z.object({
  DATABASE_URL: z
    .string()
    .url()
    .refine((value) => POSTGRES_PROTOCOLS.some((protocol) => value.startsWith(protocol)), {
      message: 'DATABASE_URL must use the PostgreSQL protocol',
    }),
  LEARNING_FIRST_PLATFORM_ADMIN_USER_ID: z
    .string()
    .trim()
    .min(1)
    .max(LEARNING_PLATFORM_BOOTSTRAP.MAX_USER_ID_LENGTH),
  LEARNING_FIRST_PLATFORM_ADMIN_REASON: z
    .string()
    .trim()
    .min(1)
    .max(LEARNING_PLATFORM_BOOTSTRAP.MAX_REASON_LENGTH)
    .refine((value) => !Array.from(value).some(isControlCharacter)),
  LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION: z.literal(LEARNING_PLATFORM_BOOTSTRAP.CONFIRMATION),
});

export type LearningPlatformBootstrapEnvironment = z.infer<
  typeof learningPlatformBootstrapEnvironmentSchema
>;

export function parseLearningPlatformBootstrapEnvironment(
  environment: NodeJS.ProcessEnv,
): LearningPlatformBootstrapEnvironment {
  return learningPlatformBootstrapEnvironmentSchema.parse(environment);
}
