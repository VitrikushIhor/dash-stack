'use client'

import type { ReactNode } from 'react'
import { Button } from '@/shared/ui/core/button'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
import { PAGINATION_BAR_ALIGN, PaginationBar } from '@/shared/ui/pagination-bar'
import {
  CATALOG_PAGING,
  LearningCatalogSkeleton,
  pluralizeCount,
} from '@/entities/learning'
import {
  type OwnedLibraryQuery,
  type SetPage,
} from '../model/owned-library-types'

// An empty page with items in the library means the library shrank after the
// page was opened, so the owner is offered the last page; otherwise the
// library itself is empty.
export function OwnedLibraryResults({
  noun,
  library,
  currentPage,
  setPage,
  emptyState,
  children,
}: {
  readonly noun: string
  readonly library: OwnedLibraryQuery
  readonly currentPage: number
  readonly setPage: SetPage
  readonly emptyState: ReactNode
  readonly children: ReactNode
}) {
  if (library.isPending) {
    return <LearningCatalogSkeleton resource={`your ${noun}s`} />
  }
  if (library.isError || !library.data) {
    return (
      <WidgetErrorState
        title={`Could not load your ${noun}s`}
        description={library.error?.message}
        onRetry={() => void library.refetch()}
      />
    )
  }
  const { items, totalCount, pageSize } = library.data
  const pageCount = Math.max(
    CATALOG_PAGING.FIRST_PAGE,
    Math.ceil(totalCount / pageSize)
  )
  if (items.length > 0) {
    return (
      <>
        <p className='text-muted-foreground text-sm' aria-live='polite'>
          {pluralizeCount(totalCount, noun)}
        </p>
        {children}
        <PaginationBar
          ariaLabel={`Your ${noun}s pages`}
          align={PAGINATION_BAR_ALIGN.CENTER}
          currentPage={currentPage}
          pageCount={pageCount}
          onPageChange={(page) => void setPage({ page })}
        />
      </>
    )
  }
  if (totalCount === 0) return emptyState
  return (
    <EmptyState
      title={`No ${noun}s on this page`}
      description={`Your ${noun} library changed after this page was opened.`}
      action={
        <Button
          variant='outline'
          onClick={() => void setPage({ page: pageCount })}
        >
          Go to last page
        </Button>
      }
    />
  )
}
