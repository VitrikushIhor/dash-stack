import { z } from 'zod'
import { FieldErrorReason } from '@/shared/api/social-api'
import { countCharacters } from '@/shared/lib'
import { REQUEST_LIMITS } from '@/entities/chat-request'

const { minIntro: MIN_INTRO, maxIntro: MAX_INTRO } = REQUEST_LIMITS

const INTRO_MESSAGES: Partial<Record<string, string>> = {
  [FieldErrorReason.REQUIRED]: 'Write a short introduction.',
  [FieldErrorReason.TOO_SHORT]: `Write at least ${MIN_INTRO} characters.`,
  [FieldErrorReason.TOO_LONG]: `Use up to ${MAX_INTRO} characters.`,
  [FieldErrorReason.NOT_SUPPORTED]:
    'This text has characters we can’t save. Type it again.',
}

export function getIntroErrorMessage(reason: string): string {
  // A newer service can send a reason that this version of the app does not know.
  return INTRO_MESSAGES[reason] ?? 'Check this field.'
}

export const IntroductionSchema = z.object({
  intro: z
    .string()
    .trim()
    .min(1, {
      error: getIntroErrorMessage(FieldErrorReason.REQUIRED),
      abort: true,
    })
    .refine((text) => countCharacters(text) >= MIN_INTRO, {
      error: getIntroErrorMessage(FieldErrorReason.TOO_SHORT),
    })
    .refine((text) => countCharacters(text) <= MAX_INTRO, {
      error: getIntroErrorMessage(FieldErrorReason.TOO_LONG),
    }),
})

export type IntroductionValues = z.infer<typeof IntroductionSchema>
