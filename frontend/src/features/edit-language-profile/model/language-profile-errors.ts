import { type ApiFieldError } from '@/shared/api'
import { FieldErrorReason } from '@/shared/api/social-api'
import { type LanguageProfileInput } from '@/entities/language-profile'
import { LANGUAGE_PROFILE_LIMITS } from './language-profile-limits'

/** The form does not show the avatar key and the time zone. */
export type LanguageProfileField = Exclude<
  keyof LanguageProfileInput,
  'avatarKey' | 'timeZone'
>

/** In the order of the form, so focus goes to the first error. */
const FIELDS_IN_ORDER = [
  'displayName',
  'nativeLanguages',
  'learningLanguage',
  'learningLevel',
  'interests',
  'about',
  'isDiscoverable',
  'showsPresence',
] as const satisfies readonly LanguageProfileField[]

const UNKNOWN_REASON_MESSAGE = 'Check this field.'

const DEFAULT_MESSAGES: Record<FieldErrorReason, string> = {
  REQUIRED: 'Fill in this field.',
  TOO_SHORT: 'This text is too short.',
  TOO_LONG: 'This text is too long.',
  TOO_MANY: 'You have chosen too many.',
  DUPLICATE: 'Choose each item once.',
  NOT_SUPPORTED: 'Choose from the list.',
  SAME_AS_NATIVE: 'Choose a language that is not your native one.',
}

const UNSUPPORTED_TEXT_MESSAGE =
  'This text has characters we can’t save. Type it again.'

const FIELD_MESSAGES: Partial<
  Record<LanguageProfileField, Partial<Record<FieldErrorReason, string>>>
> = {
  displayName: {
    REQUIRED: 'Enter your name.',
    TOO_LONG: `Use up to ${LANGUAGE_PROFILE_LIMITS.displayName} characters.`,
    NOT_SUPPORTED: UNSUPPORTED_TEXT_MESSAGE,
  },
  nativeLanguages: {
    REQUIRED: 'Choose your native language.',
    TOO_MANY: `Choose up to ${LANGUAGE_PROFILE_LIMITS.nativeLanguages} languages.`,
  },
  learningLanguage: { REQUIRED: 'Choose the language you are learning.' },
  learningLevel: { REQUIRED: 'Choose your level.' },
  interests: {
    TOO_MANY: `Choose up to ${LANGUAGE_PROFILE_LIMITS.interests} interests.`,
  },
  about: {
    TOO_LONG: `Use up to ${LANGUAGE_PROFILE_LIMITS.about} characters.`,
    NOT_SUPPORTED: UNSUPPORTED_TEXT_MESSAGE,
  },
}

function isKnownReason(reason: string): reason is FieldErrorReason {
  return Object.hasOwn(FieldErrorReason, reason)
}

export function getFieldErrorMessage(
  field: LanguageProfileField,
  reason: string
): string {
  // A newer service can send a reason that this version of the app does not know.
  if (!isKnownReason(reason)) return UNKNOWN_REASON_MESSAGE

  return FIELD_MESSAGES[field]?.[reason] ?? DEFAULT_MESSAGES[reason]
}

export type LanguageProfileFormError = {
  field: LanguageProfileField
  message: string
}

/** Splits the errors of the service into the ones the form can show and the rest. */
export function toFormErrors(errors: readonly ApiFieldError[]): {
  formErrors: LanguageProfileFormError[]
  hasOtherErrors: boolean
} {
  const formErrors = FIELDS_IN_ORDER.flatMap((field) => {
    const error = errors.find((candidate) => candidate.field === field)

    return error
      ? [{ field, message: getFieldErrorMessage(field, error.reason) }]
      : []
  })

  return { formErrors, hasOtherErrors: formErrors.length < errors.length }
}
