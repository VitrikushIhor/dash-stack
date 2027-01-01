import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { socialServerApi } from '@/shared/api/server'
import type { LanguageProfile } from '../../model/types'
import { getMyLanguageProfile } from './get-my-language-profile.server'

vi.mock('@/shared/api/server', () => ({
  socialServerApi: { get: vi.fn(), put: vi.fn() },
}))

const PROFILE: LanguageProfile = {
  displayName: 'Olena',
  avatarKey: null,
  about: null,
  timeZone: null,
  nativeLanguages: ['uk'],
  learningLanguage: 'en',
  learningLevel: 'B1',
  interests: [],
  isDiscoverable: true,
  showsPresence: true,
}

function failWith(statusCode: number, code: string) {
  vi.mocked(socialServerApi.get).mockRejectedValue(
    new ApiError(statusCode, 'Failed', {
      statusCode,
      message: 'Failed',
      error: 'Failed',
      code,
    })
  )
}

describe('getMyLanguageProfile', () => {
  beforeEach(() => vi.clearAllMocks())

  it('should return the profile', async () => {
    vi.mocked(socialServerApi.get).mockResolvedValue(PROFILE)

    await expect(getMyLanguageProfile()).resolves.toEqual({
      ok: true,
      data: PROFILE,
    })
    expect(socialServerApi.get).toHaveBeenCalledWith('/v1/me/profile')
  })

  it('should return null when the person has no profile yet', async () => {
    failWith(404, 'PROFILE_REQUIRED')

    await expect(getMyLanguageProfile()).resolves.toEqual({
      ok: true,
      data: null,
    })
  })

  it.each([
    [404, 'NOT_FOUND', 'NOT_FOUND'],
    [502, 'UPSTREAM_UNAVAILABLE', 'UNKNOWN'],
    [401, 'UNAUTHENTICATED', 'UNAUTHORIZED'],
  ])('should fail on %i %s', async (statusCode, code, queryCode) => {
    failWith(statusCode, code)

    await expect(getMyLanguageProfile()).resolves.toMatchObject({
      ok: false,
      error: { code: queryCode },
    })
  })
})
