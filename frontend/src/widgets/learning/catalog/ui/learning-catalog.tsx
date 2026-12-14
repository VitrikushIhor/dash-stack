'use client'

import {
  CATALOG_PAGING,
  type LearningCatalogFilters,
} from '@/entities/learning'
import {
  type CatalogProps,
  type LearningCatalogQuery,
} from '../model/learning-catalog-query'
import { CatalogFilters } from './catalog-filters'
import { CatalogResults } from './catalog-results'

export function LearningCatalog({
  resource,
  filters,
  setFilters,
  catalog,
}: CatalogProps & {
  readonly filters: LearningCatalogFilters
  readonly catalog: LearningCatalogQuery
}) {
  return (
    <>
      <CatalogFilters
        resource={resource}
        filters={filters}
        setFilters={setFilters}
      />
      <CatalogResults
        resource={resource}
        catalog={catalog}
        currentPage={Math.max(CATALOG_PAGING.FIRST_PAGE, filters.page)}
        setFilters={setFilters}
      />
    </>
  )
}
