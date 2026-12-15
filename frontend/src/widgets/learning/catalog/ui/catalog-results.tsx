'use client'

import { Button } from '@/shared/ui/core/button'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
import { PAGINATION_BAR_ALIGN, PaginationBar } from '@/shared/ui/pagination-bar'
import {
  CATALOG_PAGING,
  CATALOG_SORT,
  LearningCatalogSkeleton,
  pluralizeCount,
} from '@/entities/learning'
import { CATALOG_RESOURCE } from '../model/catalog-resource'
import {
  type CatalogProps,
  type LearningCatalogQuery,
} from '../model/learning-catalog-query'
import { CatalogCard } from './catalog-card'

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
  if (items.length === 0 && totalCount > 0) {
    return (
      <EmptyState
        title={`No ${resource} on this page`}
        description='The catalog changed after this page was opened.'
        action={
          <Button
            variant='outline'
            onClick={() => void setFilters({ page: pageCount })}
          >
            Go to last page
          </Button>
        }
      />
    )
  }
  if (items.length === 0) {
    return (
      <EmptyState
        title={`No ${resource} found`}
        description='Try another search or clear the selected filters.'
        action={
          <Button
            variant='outline'
            onClick={() =>
              void setFilters({
                search: '',
                englishLevel: null,
                sort: CATALOG_SORT.NEWEST,
                page: CATALOG_PAGING.FIRST_PAGE,
              })
            }
          >
            Clear filters
          </Button>
        }
      />
    )
  }
  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {pluralizeCount(totalCount, CATALOG_RESOURCE[resource].singular)}
      </p>
      <ul className='grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4'>
        {items.map((item) => (
          <li key={item.id}>
            <CatalogCard resource={resource} item={item} />
          </li>
        ))}
      </ul>
      <PaginationBar
        ariaLabel={`${CATALOG_RESOURCE[resource].label} catalog pages`}
        align={PAGINATION_BAR_ALIGN.CENTER}
        currentPage={currentPage}
        pageCount={pageCount}
        onPageChange={(page) => void setFilters({ page })}
      />
    </>
  )
}
