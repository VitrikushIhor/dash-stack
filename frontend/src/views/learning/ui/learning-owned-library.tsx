'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import { ErrorFallback } from '@/shared/ui/error-state'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
import { AUTH_STATE_STATUS, type AuthState } from '@/entities/user'
import { CATALOG_PAGING } from '../model/learning-catalog-search-params'
import {
  LEARNING_TEST_VISIBILITY_LABEL,
  type LearningTestVisibility,
} from '../model/learning-test-visibility'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningCatalogSkeleton } from './skeletons/learning-catalog-skeleton'

const BADGE_CLASS = 'bg-muted rounded-full px-2.5 py-1 text-xs font-medium'

type SetPage = (update: { page: number }) => Promise<unknown>

type OwnedLibraryItem = {
  readonly title: string
  readonly description: string
  readonly englishLevel: string | null
  readonly visibility: LearningTestVisibility | null
  readonly publishedAt: string | null
  readonly pageOpenCount: number
}

type OwnedLibraryQuery = {
  readonly isPending: boolean
  readonly isError: boolean
  readonly error: Error | null
  readonly data:
    | {
        readonly totalCount: number
        readonly pageSize: number
        readonly items: readonly unknown[]
      }
    | undefined
  readonly refetch: () => Promise<unknown>
}

function pluralize(count: number, singular: string): string {
  const noun = count === 1 ? singular : `${singular}s`
  return `${count.toLocaleString()} ${noun}`
}

export function OwnedLibraryCard({
  item,
  untitledLabel,
  editHref,
  editLabel,
}: {
  readonly item: OwnedLibraryItem
  readonly untitledLabel: string
  readonly editHref: string
  readonly editLabel: string
}) {
  return (
    <Card className='h-full gap-0 py-0'>
      <CardHeader className='gap-2 p-5'>
        <h2 className='text-lg font-semibold'>
          {item.title.trim() || untitledLabel}
        </h2>
        {item.description && (
          <p className='text-muted-foreground text-sm'>{item.description}</p>
        )}
      </CardHeader>
      <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
        <span className={BADGE_CLASS}>
          {item.visibility === null
            ? 'Visibility unavailable'
            : LEARNING_TEST_VISIBILITY_LABEL[item.visibility]}
        </span>
        <span className={BADGE_CLASS}>
          {item.publishedAt ? 'Published' : 'Draft'}
        </span>
        {item.englishLevel && (
          <span className={BADGE_CLASS}>{item.englishLevel}</span>
        )}
        <span className='text-muted-foreground px-1 py-1 text-xs'>
          {pluralize(item.pageOpenCount, 'view')}
        </span>
      </CardContent>
      <CardFooter className='border-t p-4'>
        <Button asChild variant='outline'>
          <Link href={editHref}>{editLabel}</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

function LibraryPagination({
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
          {pluralize(totalCount, noun)}
        </p>
        {children}
        <LibraryPagination
          noun={noun}
          currentPage={currentPage}
          pageCount={pageCount}
          setPage={setPage}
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

export function OwnedLibraryAccessState({
  noun,
  authState,
  onRetry,
  title,
  signInDescription,
}: {
  readonly noun: string
  readonly authState: Exclude<
    AuthState,
    { status: typeof AUTH_STATE_STATUS.AUTHENTICATED }
  >
  readonly onRetry: () => void
  readonly title: string
  readonly signInDescription: string
}) {
  if (authState.status === AUTH_STATE_STATUS.LOADING) {
    return <LearningCatalogSkeleton resource={`your ${noun}s`} />
  }
  if (authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={authState.message}
          reset={onRetry}
        />
      </main>
    )
  }
  return <LearningSignInState title={title} description={signInDescription} />
}
