'use client'

import { WidgetErrorState } from '@/shared/ui/feedback'
import {
  CATALOG_PAGING,
  LearningCatalogSkeleton,
  pluralizeCount,
} from '@/entities/learning'
import { CATALOG_RESOURCE } from '../model/catalog-resource'
import {
  type CatalogProps,
  type LearningCatalogQuery,
} from '../model/learning-catalog-query'
import { CatalogCard } from './catalog-card'
import { CatalogPagination } from './catalog-pagination'
import { EmptyCatalog } from './empty-catalog'

export function CatalogResults({
  resource,
  catalog,
  currentPage,
  setFilters,
}: CatalogProps & {
  readonly catalog: LearningCatalogQuery
  readonly currentPage: number
}) {
  if (catalog.isPending) return <LearningCatalogSkeleton resource={resource} />
  if (catalog.isError || !catalog.data) {
    return (
      <WidgetErrorState
        title={`Could not load ${resource}`}
        description={catalog.error?.message ?? `Could not load ${resource}.`}
        onRetry={() => void catalog.refetch()}
      />
    )
  }
  const { items, totalCount, pageSize } = catalog.data
  const pageCount = Math.max(
    CATALOG_PAGING.FIRST_PAGE,
    Math.ceil(totalCount / pageSize)
  )
  if (items.length === 0) {
    return (
      <EmptyCatalog
        resource={resource}
        totalCount={totalCount}
        pageCount={pageCount}
        setFilters={setFilters}
      />
    )
  }
  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {pluralizeCount(totalCount, CATALOG_RESOURCE[resource].singular)}
      </p>
      <ul className='grid gap-4 md:grid-cols-2'>
        {items.map((item) => (
          <li key={item.id}>
            <CatalogCard resource={resource} item={item} />
          </li>
        ))}
      </ul>
      <CatalogPagination
        resource={resource}
        currentPage={currentPage}
        pageCount={pageCount}
        setFilters={setFilters}
      />
    </>
  )
}
