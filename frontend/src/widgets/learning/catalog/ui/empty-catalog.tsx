'use client'

import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import { CATALOG_PAGING, CATALOG_SORT } from '@/entities/learning'
import { type CatalogProps } from '../model/learning-catalog-query'

// An empty page with a non-zero total means the catalog shrank after the page
// was opened, so the learner is offered the last page instead of a reset.
export function EmptyCatalog({
  resource,
  totalCount,
  pageCount,
  setFilters,
}: CatalogProps & {
  readonly totalCount: number
  readonly pageCount: number
}) {
  if (totalCount > 0) {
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
