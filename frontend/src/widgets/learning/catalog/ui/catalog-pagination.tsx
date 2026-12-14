'use client'

import { Button } from '@/shared/ui/core/button'
import { CATALOG_PAGING } from '@/entities/learning'
import { CATALOG_RESOURCE } from '../model/catalog-resource'
import { type CatalogProps } from '../model/learning-catalog-query'

export function CatalogPagination({
  resource,
  currentPage,
  pageCount,
  setFilters,
}: CatalogProps & {
  readonly currentPage: number
  readonly pageCount: number
}) {
  return (
    <nav
      aria-label={`${CATALOG_RESOURCE[resource].label} catalog pages`}
      className='flex items-center justify-between gap-4'
    >
      <Button
        variant='outline'
        disabled={currentPage <= CATALOG_PAGING.FIRST_PAGE}
        onClick={() => void setFilters({ page: currentPage - 1 })}
      >
        Previous page
      </Button>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        Page {currentPage} of {pageCount}
      </p>
      <Button
        variant='outline'
        disabled={currentPage >= pageCount}
        onClick={() => void setFilters({ page: currentPage + 1 })}
      >
        Next page
      </Button>
    </nav>
  )
}
