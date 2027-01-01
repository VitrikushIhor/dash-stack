import { createSearchParamsCache } from 'nuqs/server'
import { partnerSearchParams } from './search-params'

export const partnerSearchParamsCache =
  createSearchParamsCache(partnerSearchParams)
