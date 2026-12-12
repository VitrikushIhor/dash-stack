import { parseAsInteger, parseAsString, parseAsStringEnum } from 'nuqs/server'
import {
  CATALOG_LEVEL_FILTERS,
  CATALOG_PAGING,
  CATALOG_SORT,
  CATALOG_SORTS,
} from '@/entities/learning'

export const learningCatalogSearchParams = {
  search: parseAsString.withDefault(''),
  englishLevel: parseAsStringEnum([...CATALOG_LEVEL_FILTERS]),
  sort: parseAsStringEnum(CATALOG_SORTS).withDefault(CATALOG_SORT.NEWEST),
  page: parseAsInteger.withDefault(CATALOG_PAGING.FIRST_PAGE),
}
