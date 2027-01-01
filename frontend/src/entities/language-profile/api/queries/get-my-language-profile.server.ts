import { cache } from 'react'
import 'server-only'
import { ApiError } from '@/shared/api'
import { socialServerApi } from '@/shared/api/server'
import { ErrorCode } from '@/shared/api/social-api'
import { createServerQuery } from '@/shared/lib/server'
import type { LanguageProfile } from '../../model/types'
import { createLanguageProfileApi } from '../language-profile-api'

const languageProfileServerApi = createLanguageProfileApi(socialServerApi)

/** The data is null when the person has no language profile yet. */
export const getMyLanguageProfile = cache(
  createServerQuery(
    'getMyLanguageProfile',
    async (): Promise<LanguageProfile | null> => {
      try {
        return await languageProfileServerApi.getMine()
      } catch (error) {
        const hasNoProfile =
          error instanceof ApiError && error.code === ErrorCode.PROFILE_REQUIRED
        if (hasNoProfile) return null

        throw error
      }
    }
  )
)
