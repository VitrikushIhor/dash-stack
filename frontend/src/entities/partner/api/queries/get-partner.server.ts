import { cache } from 'react'
import 'server-only'
import { ApiError, type QueryResult } from '@/shared/api'
import { socialServerApi } from '@/shared/api/server'
import { ErrorCode } from '@/shared/api/social-api'
import { createServerQuery } from '@/shared/lib/server'
import type { Partner } from '../../model/types'
import { createPartnerApi } from '../partner-api'

const partnerServerApi = createPartnerApi(socialServerApi)

/** Why there is no partner: nobody I may see has this ID, or I have no profile of my own. */
export const MISSING_PARTNER = {
  NOT_FOUND: ErrorCode.NOT_FOUND,
  PROFILE_REQUIRED: ErrorCode.PROFILE_REQUIRED,
} as const

type MissingPartner = (typeof MISSING_PARTNER)[keyof typeof MISSING_PARTNER]

type PartnerLookup =
  | { partner: Partner; missing: null }
  | { partner: null; missing: MissingPartner }

function toMissingPartner(error: unknown): MissingPartner | undefined {
  if (!(error instanceof ApiError)) return undefined

  return Object.values(MISSING_PARTNER).find((code) => code === error.code)
}

export const getPartner = cache(
  (userId: string): Promise<QueryResult<PartnerLookup>> =>
    createServerQuery('getPartner', async (): Promise<PartnerLookup> => {
      try {
        return {
          partner: await partnerServerApi.getOne(userId),
          missing: null,
        }
      } catch (error) {
        const missing = toMissingPartner(error)
        if (missing) return { partner: null, missing }

        throw error
      }
    })()
)
