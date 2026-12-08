import { z } from 'zod';

function hasNoControlCharacters(value: string): boolean {
  return !Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0);
    return (
      codePoint !== undefined && (codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f))
    );
  });
}

const learningPlatformBootstrapEnvironmentSchema = z.object({
  DATABASE_URL: z
    .string()
    .url()
    .refine((value) => value.startsWith('postgres://') || value.startsWith('postgresql://'), {
      message: 'DATABASE_URL must use the PostgreSQL protocol',
    }),
  LEARNING_FIRST_PLATFORM_ADMIN_USER_ID: z.string().trim().min(1).max(128),
  LEARNING_FIRST_PLATFORM_ADMIN_REASON: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(hasNoControlCharacters),
  LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION: z.literal('BOOTSTRAP_FIRST_PLATFORM_ADMIN'),
});

export type LearningPlatformBootstrapEnvironment = z.infer<
  typeof learningPlatformBootstrapEnvironmentSchema
>;

export function parseLearningPlatformBootstrapEnvironment(
  environment: NodeJS.ProcessEnv,
): LearningPlatformBootstrapEnvironment {
  return learningPlatformBootstrapEnvironmentSchema.parse(environment);
}
