'use client'

import { Button } from '@/shared/ui/core/button'
import { CATALOG_PAGING } from '@/entities/learning'
import { type SetPage } from '../model/owned-library-types'

export function LibraryPagination({
  noun,
  currentPage,
  pageCount,
  setPage,
}: {
  readonly noun: string
  readonly currentPage: number
  readonly pageCount: number
  readonly setPage: SetPage
}) {
  return (
    <nav
      aria-label={`Your ${noun}s pages`}
      className='flex items-center justify-between gap-4'
    >
      <Button
        variant='outline'
        disabled={currentPage <= CATALOG_PAGING.FIRST_PAGE}
        onClick={() => void setPage({ page: currentPage - 1 })}
      >
        Previous
      </Button>
      <span className='text-muted-foreground text-sm' aria-current='page'>
        Page {currentPage} of {pageCount}
      </span>
      <Button
        variant='outline'
        disabled={currentPage >= pageCount}
        onClick={() => void setPage({ page: currentPage + 1 })}
      >
        Next
      </Button>
    </nav>
  )
}
