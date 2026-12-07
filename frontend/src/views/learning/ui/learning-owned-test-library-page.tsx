'use client'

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
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedTestLibrary } from '../api/queries/use-learning-owned-test-library'
import { useLearningOwnedTestLibrarySearchParams } from '../model/use-learning-owned-test-library-search-params'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'

const PAGE_SIZE = 20

function formatVisibility(visibility: string | null): string {
  if (visibility === 'PUBLIC') return 'Public'
  if (visibility === 'UNLISTED') return 'Unlisted'
  if (visibility === 'PRIVATE') return 'Private'
  return 'Visibility unavailable'
}

export function LearningOwnedTestLibraryPage() {
  const session = useCurrentUserState()
  if (session.authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningTopicCatalogSkeleton label='your tests' />
  if (session.authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={session.authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  if (session.authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title='My tests'
        description='Sign in to view and edit the tests you created.'
      />
    )

  return (
    <LearningOwnedTestLibrarySession
      key={session.authState.user.id}
      actorId={session.authState.user.id}
    />
  )
}

function LearningOwnedTestLibrarySession({ actorId }: { actorId: string }) {
  const [filters, setFilters] = useLearningOwnedTestLibrarySearchParams()
  const currentPage = Number.isSafeInteger(filters.page)
    ? Math.min(
        Math.max(1, filters.page),
        Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE) + 1
      )
    : 1
  const library = useLearningOwnedTestLibrary(actorId, currentPage)
  const totalCount = library.data?.totalCount ?? 0
  const pageSize = library.data?.pageSize ?? PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))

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
            <Link href='/learning/tests/new'>Create a test</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href='/learning/topics/new'>Add tests to a topic</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href='/learning/tests'>Browse tests</Link>
          </Button>
        </div>
      </header>

      {library.isPending ? (
        <LearningTopicCatalogSkeleton label='your tests' />
      ) : library.isError ? (
        <WidgetErrorState
          title='Could not load your tests'
          description={library.error.message}
          onRetry={() => void library.refetch()}
        />
      ) : library.data.items.length === 0 ? (
        <EmptyState
          title={totalCount > 0 ? 'No tests on this page' : 'No tests yet'}
          description={
            totalCount > 0
              ? 'Your test library changed after this page was opened.'
              : 'Create a test to start building your library.'
          }
          action={
            totalCount > 0 ? (
              <Button
                variant='outline'
                onClick={() => void setFilters({ page: pageCount })}
              >
                Go to last page
              </Button>
            ) : (
              <Button asChild variant='outline'>
                <Link href='/learning/tests/new'>Create a test</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <p className='text-muted-foreground text-sm' aria-live='polite'>
            {totalCount.toLocaleString()} {totalCount === 1 ? 'test' : 'tests'}
          </p>
          <ul className='grid gap-4 md:grid-cols-2'>
            {library.data.items.map((test) => (
              <li key={test.testId}>
                <Card className='h-full gap-0 py-0'>
                  <CardHeader className='gap-2 p-5'>
                    <h2 className='text-lg font-semibold'>
                      {test.title.trim() || 'Untitled test'}
                    </h2>
                    {test.description && (
                      <p className='text-muted-foreground text-sm'>
                        {test.description}
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
                    <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                      {formatVisibility(test.visibility)}
                    </span>
                    <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                      {test.publishedAt ? 'Published' : 'Draft'}
                    </span>
                    {test.englishLevel && (
                      <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                        {test.englishLevel}
                      </span>
                    )}
                    <span className='text-muted-foreground px-1 py-1 text-xs'>
                      {test.pageOpenCount.toLocaleString()}{' '}
                      {test.pageOpenCount === 1 ? 'view' : 'views'}
                    </span>
                  </CardContent>
                  <CardFooter className='border-t p-4'>
                    <Button asChild variant='outline'>
                      <Link
                        href={`/learning/tests/${encodeURIComponent(test.testId)}/edit`}
                      >
                        Edit test
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>
          <nav
            aria-label='Your tests pages'
            className='flex items-center justify-between gap-4'
          >
            <Button
              variant='outline'
              disabled={currentPage <= 1}
              onClick={() => void setFilters({ page: currentPage - 1 })}
            >
              Previous
            </Button>
            <span className='text-muted-foreground text-sm'>
              Page {currentPage} of {pageCount}
            </span>
            <Button
              variant='outline'
              disabled={currentPage >= pageCount}
              onClick={() => void setFilters({ page: currentPage + 1 })}
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </main>
  )
}
