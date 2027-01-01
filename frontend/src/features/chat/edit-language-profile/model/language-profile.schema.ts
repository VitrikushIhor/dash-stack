import { z } from 'zod'
import {
  CefrLevel,
  FieldErrorReason,
  Interest,
  Language,
} from '@/shared/api/social-api'
import { countCharacters } from '@/shared/lib'
import { getFieldErrorMessage } from './language-profile-errors'
import { LANGUAGE_PROFILE_LIMITS } from './language-profile-limits'

const { REQUIRED, TOO_LONG, TOO_MANY, SAME_AS_NATIVE } = FieldErrorReason

const languageChoiceSchema = z.object({
  nativeLanguages: z
    .array(z.enum(Language))
    .min(1, getFieldErrorMessage('nativeLanguages', REQUIRED))
    .max(
      LANGUAGE_PROFILE_LIMITS.nativeLanguages,
      getFieldErrorMessage('nativeLanguages', TOO_MANY)
    ),
  learningLanguage: z.enum(
    Language,
    getFieldErrorMessage('learningLanguage', REQUIRED)
  ),
})

export const LanguageProfileSchema = languageChoiceSchema
  .extend({
    displayName: z
      .string()
      .trim()
      .min(1, getFieldErrorMessage('displayName', REQUIRED))
      .refine(
        (name) => countCharacters(name) <= LANGUAGE_PROFILE_LIMITS.displayName,
        getFieldErrorMessage('displayName', TOO_LONG)
      ),
    learningLevel: z.enum(
      CefrLevel,
      getFieldErrorMessage('learningLevel', REQUIRED)
    ),
    interests: z
      .array(z.enum(Interest))
      .max(
        LANGUAGE_PROFILE_LIMITS.interests,
        getFieldErrorMessage('interests', TOO_MANY)
      ),
    about: z
      .string()
      .trim()
      .refine(
        (text) => countCharacters(text) <= LANGUAGE_PROFILE_LIMITS.about,
        getFieldErrorMessage('about', TOO_LONG)
      ),
    isDiscoverable: z.boolean(),
    showsPresence: z.boolean(),
  })
  .refine(
    ({ nativeLanguages, learningLanguage }) =>
      !nativeLanguages.includes(learningLanguage),
    {
      path: ['learningLanguage'],
      error: getFieldErrorMessage('learningLanguage', SAME_AS_NATIVE),
      // Without this, an error in another field would hide this one.
      when: ({ value }) => languageChoiceSchema.safeParse(value).success,
    }
  )

export type LanguageProfileFormInput = z.input<typeof LanguageProfileSchema>
export type LanguageProfileFormValues = z.output<typeof LanguageProfileSchema>
