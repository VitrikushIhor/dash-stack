'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import { ErrorFallback } from '@/shared/ui/error-state'
import { EmptyState, WidgetErrorState } from '@/shared/ui/feedback'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import type { LearningOwnedTestLibraryPage as LibraryPage } from '../api/owned-test-library-api'
import { useLearningOwnedTestLibrary } from '../api/queries/use-learning-owned-test-library'
import { CATALOG_PAGING } from '../model/learning-catalog-search-params'
import { clampOwnedTestLibraryPage } from '../model/learning-owned-test-library-search-params'
import { LEARNING_TEST_VISIBILITY_LABEL } from '../model/learning-test-visibility'
import { useLearningOwnedTestLibrarySearchParams } from '../model/use-learning-owned-test-library-search-params'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningCatalogSkeleton } from './skeletons/learning-catalog-skeleton'

const SKELETON_LABEL = 'your tests'
const BADGE_CLASS = 'bg-muted rounded-full px-2.5 py-1 text-xs font-medium'

type OwnedTest = LibraryPage['items'][number]
type SetPage = (update: { page: number }) => Promise<unknown>

function pluralize(count: number, singular: string): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : `${singular}s`}`
}

function OwnedTestCard({ test }: { readonly test: OwnedTest }) {
  return (
    <Card className='h-full gap-0 py-0'>
      <CardHeader className='gap-2 p-5'>
        <h2 className='text-lg font-semibold'>
          {test.title.trim() || 'Untitled test'}
        </h2>
        {test.description && (
          <p className='text-muted-foreground text-sm'>{test.description}</p>
        )}
      </CardHeader>
      <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
        <span className={BADGE_CLASS}>
          {test.visibility === null
            ? 'Visibility unavailable'
            : LEARNING_TEST_VISIBILITY_LABEL[test.visibility]}
        </span>
        <span className={BADGE_CLASS}>
          {test.publishedAt ? 'Published' : 'Draft'}
        </span>
        {test.englishLevel && (
          <span className={BADGE_CLASS}>{test.englishLevel}</span>
        )}
        <span className='text-muted-foreground px-1 py-1 text-xs'>
          {pluralize(test.pageOpenCount, 'view')}
        </span>
      </CardContent>
      <CardFooter className='border-t p-4'>
        <Button asChild variant='outline'>
          <Link href={ROUTES.learningTestEdit(test.testId)}>Edit test</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

// An empty page with tests in the library means the library shrank after the
// page was opened, so the owner is offered the last page.
function EmptyLibrary({
  totalCount,
  pageCount,
  setPage,
}: {
  readonly totalCount: number
  readonly pageCount: number
  readonly setPage: SetPage
}) {
  if (totalCount > 0) {
    return (
      <EmptyState
        title='No tests on this page'
        description='Your test library changed after this page was opened.'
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
  return (
    <EmptyState
      title='No tests yet'
      description='Create a test to start building your library.'
      action={
        <Button asChild variant='outline'>
          <Link href={ROUTES.learningTestNew}>Create a test</Link>
        </Button>
      }
    />
  )
}

function LibraryPagination({
  currentPage,
  pageCount,
  setPage,
}: {
  readonly currentPage: number
  readonly pageCount: number
  readonly setPage: SetPage
}) {
  return (
    <nav
      aria-label='Your tests pages'
      className='flex items-center justify-between gap-4'
    >
      <Button
        variant='outline'
        disabled={currentPage <= CATALOG_PAGING.FIRST_PAGE}
        onClick={() => void setPage({ page: currentPage - 1 })}
      >
        Previous
      </Button>
      <span className='text-muted-foreground text-sm'>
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

function LibraryResults({
  library,
  currentPage,
  setPage,
}: {
  readonly library: ReturnType<typeof useLearningOwnedTestLibrary>
  readonly currentPage: number
  readonly setPage: SetPage
}) {
  if (library.isPending) {
    return <LearningCatalogSkeleton resource={SKELETON_LABEL} />
  }
  if (library.isError) {
    return (
      <WidgetErrorState
        title='Could not load your tests'
        description={library.error.message}
        onRetry={() => void library.refetch()}
      />
    )
  }
  const { items, totalCount, pageSize } = library.data
  const pageCount = Math.max(
    CATALOG_PAGING.FIRST_PAGE,
    Math.ceil(totalCount / pageSize)
  )
  if (items.length === 0) {
    return (
      <EmptyLibrary
        totalCount={totalCount}
        pageCount={pageCount}
        setPage={setPage}
      />
    )
  }
  return (
    <>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {pluralize(totalCount, 'test')}
      </p>
      <ul className='grid gap-4 md:grid-cols-2'>
        {items.map((test) => (
          <li key={test.testId}>
            <OwnedTestCard test={test} />
          </li>
        ))}
      </ul>
      <LibraryPagination
        currentPage={currentPage}
        pageCount={pageCount}
        setPage={setPage}
      />
    </>
  )
}

function LearningOwnedTestLibrarySession({
  actorId,
}: {
  readonly actorId: string
}) {
  const [filters, setFilters] = useLearningOwnedTestLibrarySearchParams()
  const currentPage = clampOwnedTestLibraryPage(filters.page)
  const library = useLearningOwnedTestLibrary(actorId, currentPage)

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>My tests</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Manage your standalone tests. Topic exercises are listed with their
          topic.
        </p>
        <div className='flex flex-wrap gap-2 pt-2'>
          <Button asChild>
            <Link href={ROUTES.learningTestNew}>Create a test</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTests}>Browse tests</Link>
          </Button>
        </div>
      </header>
      <LibraryResults
        library={library}
        currentPage={currentPage}
        setPage={setFilters}
      />
    </main>
  )
}

export function LearningOwnedTestLibraryPage() {
  const session = useCurrentUserState()
  const { authState } = session
  if (authState.status === AUTH_STATE_STATUS.LOADING) {
    return <LearningCatalogSkeleton resource={SKELETON_LABEL} />
  }
  if (authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  }
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED) {
    return (
      <LearningSignInState
        title='My tests'
        description='Sign in to view and edit the tests you created.'
      />
    )
  }
  return (
    <LearningOwnedTestLibrarySession
      key={authState.user.id}
      actorId={authState.user.id}
    />
  )
}
