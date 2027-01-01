import type {
  Language,
  MyProfile,
  ProfileRequest,
} from '@/shared/api/social-api'

export type LanguageProfile = MyProfile

/** Saving replaces the whole profile and erases what is missing, so every field is required. */
export type LanguageProfileInput = Required<ProfileRequest>

export type LanguageOption = { code: Language; name: string }
