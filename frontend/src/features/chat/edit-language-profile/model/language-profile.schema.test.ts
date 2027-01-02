import { z } from 'zod'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { INTERESTS } from '@/entities/language-profile'
import { toAvatarKey } from './avatar-key'
import { LANGUAGE_PROFILE_LIMITS } from './language-profile-limits'
import {
  type LanguageProfileFormInput,
  LanguageProfileSchema,
} from './language-profile.schema'

const VALID: LanguageProfileFormInput = {
  displayName: 'Olena',
  nativeLanguages: ['uk'],
  learningLanguage: 'en',
  learningLevel: 'B1',
  interests: [],
  about: '',
  isDiscoverable: true,
  showsPresence: true,
}

function getErrors(values: Partial<Record<keyof typeof VALID, unknown>>) {
  const result = LanguageProfileSchema.safeParse({ ...VALID, ...values })

  return result.success ? {} : z.flattenError(result.error).fieldErrors
}

describe('LanguageProfileSchema', () => {
  it('should remove spaces around the texts', () => {
    expect(
      LanguageProfileSchema.parse({
        ...VALID,
        displayName: ' Olena ',
        about: ' Hi\nthere ',
      })
    ).toMatchObject({ displayName: 'Olena', about: 'Hi\nthere' })
  })

  it('should name every missing field', () => {
    expect(
      getErrors({
        displayName: '  ',
        nativeLanguages: [],
        learningLanguage: undefined,
        learningLevel: undefined,
      })
    ).toEqual({
      displayName: ['Enter your name.'],
      nativeLanguages: ['Choose your native language.'],
      learningLanguage: ['Choose the language you are learning.'],
      learningLevel: ['Choose your level.'],
    })
  })

  it('should reject a native language as the learned one together with other errors', () => {
    expect(
      getErrors({ learningLevel: undefined, learningLanguage: 'uk' })
    ).toEqual({
      learningLevel: ['Choose your level.'],
      learningLanguage: ['Choose a language that is not your native one.'],
    })
  })

  it('should count Unicode characters and not UTF-16 units', () => {
    expect(
      getErrors({ displayName: '😀'.repeat(80), about: '😀'.repeat(300) })
    ).toEqual({})
    expect(
      getErrors({ displayName: '😀'.repeat(81), about: '😀'.repeat(301) })
    ).toEqual({
      displayName: ['Use up to 80 characters.'],
      about: ['Use up to 300 characters.'],
    })
  })

  it('should limit languages and interests', () => {
    expect(
      getErrors({
        nativeLanguages: ['uk', 'pl', 'de'],
        interests: INTERESTS.slice(0, 8),
      })
    ).toEqual({})
    expect(
      getErrors({
        nativeLanguages: ['uk', 'pl', 'de', 'fr'],
        interests: INTERESTS.slice(0, 9),
      })
    ).toEqual({
      nativeLanguages: ['Choose up to 3 languages.'],
      interests: ['Choose up to 8 interests.'],
    })
  })
})

describe('contract of social-chat', () => {
  const contractSchema = z.object({
    components: z.object({
      schemas: z.object({
        ProfileRequest: z.object({
          properties: z.object({
            displayName: z.object({ maxLength: z.number() }),
            about: z.object({ maxLength: z.number() }),
            nativeLanguages: z.object({ maxItems: z.number() }),
            interests: z.object({ maxItems: z.number() }),
            avatarKey: z.object({ pattern: z.string() }),
          }),
        }),
      }),
    }),
  })
  const { properties } = contractSchema.parse(
    JSON.parse(readFileSync('../social-chat/openapi/social-chat.json', 'utf8'))
  ).components.schemas.ProfileRequest

  it('should have the same limits as the form', () => {
    expect({
      displayName: properties.displayName.maxLength,
      about: properties.about.maxLength,
      nativeLanguages: properties.nativeLanguages.maxItems,
      interests: properties.interests.maxItems,
    }).toEqual(LANGUAGE_PROFILE_LIMITS)
  })

  it.each([
    'images/123.webp',
    'avatars/a_b-c.png',
    'https://example.test/images/a.png',
    'images/a/b.png',
    'other/a.png',
    '',
  ])('should agree with toAvatarKey about "%s"', (avatar) => {
    const isAccepted = new RegExp(properties.avatarKey.pattern).test(avatar)

    expect(toAvatarKey(avatar)).toBe(isAccepted ? avatar : null)
  })
})
