import { parseAsInteger } from 'nuqs/server'
import { CATALOG_PAGING } from '@/entities/learning'

export const learningOwnedLibrarySearchParams = {
  page: parseAsInteger.withDefault(CATALOG_PAGING.FIRST_PAGE),
}
