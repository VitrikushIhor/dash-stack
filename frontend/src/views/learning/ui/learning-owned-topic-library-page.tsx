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
import { useLearningOwnedTopics } from '../api/queries/use-learning-owned-topics'
import { useLearningOwnedTopicLibrarySearchParams } from '../model/use-learning-owned-topic-library-search-params'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningOwnedTopicLibrarySkeleton } from './skeletons/learning-owned-topic-library-skeleton'

const PAGE_SIZE = 20

function formatVisibility(visibility: string | null): string {
  if (visibility === 'PUBLIC') return 'Public'
  if (visibility === 'UNLISTED') return 'Unlisted'
  if (visibility === 'PRIVATE') return 'Private'
  return 'Visibility unavailable'
}

export function LearningOwnedTopicLibraryPage() {
  const session = useCurrentUserState()
  if (session.authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningOwnedTopicLibrarySkeleton />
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
        title='My topics'
        description='Sign in to view and edit the topics you created.'
      />
    )

  return (
    <LearningOwnedTopicLibrarySession
      key={session.authState.user.id}
      actorId={session.authState.user.id}
    />
  )
}

function LearningOwnedTopicLibrarySession({ actorId }: { actorId: string }) {
  const [filters, setFilters] = useLearningOwnedTopicLibrarySearchParams()
  const currentPage = Number.isSafeInteger(filters.page)
    ? Math.min(
        Math.max(1, filters.page),
        Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE) + 1
      )
    : 1
  const library = useLearningOwnedTopics(actorId, currentPage)
  const totalCount = library.data?.totalCount ?? 0
  const pageSize = library.data?.pageSize ?? PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>My topics</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Manage the topics you created. Topic exercises are managed inside each
          topic.
        </p>
        <div className='flex flex-wrap gap-2 pt-2'>
          <Button asChild>
            <Link href='/learning/topics/new'>Create a topic</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href='/learning/tests'>Browse tests</Link>
          </Button>
        </div>
      </header>

      {library.isPending ? (
        <LearningOwnedTopicLibrarySkeleton />
      ) : library.isError ? (
        <WidgetErrorState
          title='Could not load your topics'
          description={library.error.message}
          onRetry={() => void library.refetch()}
        />
      ) : library.data.items.length === 0 ? (
        <EmptyState
          title={totalCount > 0 ? 'No topics on this page' : 'No topics yet'}
          description={
            totalCount > 0
              ? 'Your topic library changed after this page was opened.'
              : 'Create a topic to start building your library.'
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
                <Link href='/learning/topics/new'>Create a topic</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <p className='text-muted-foreground text-sm' aria-live='polite'>
            {totalCount.toLocaleString()}{' '}
            {totalCount === 1 ? 'topic' : 'topics'}
          </p>
          <ul className='grid gap-4 md:grid-cols-2'>
            {library.data.items.map((topic) => (
              <li key={topic.topicId}>
                <Card className='h-full gap-0 py-0'>
                  <CardHeader className='gap-2 p-5'>
                    <h2 className='text-lg font-semibold'>
                      {topic.title.trim() || 'Untitled topic'}
                    </h2>
                    {topic.description && (
                      <p className='text-muted-foreground text-sm'>
                        {topic.description}
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className='flex flex-wrap gap-2 px-5 pb-4'>
                    <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                      {formatVisibility(topic.visibility)}
                    </span>
                    <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                      {topic.publishedAt ? 'Published' : 'Draft'}
                    </span>
                    {topic.englishLevel && (
                      <span className='bg-muted rounded-full px-2.5 py-1 text-xs font-medium'>
                        {topic.englishLevel}
                      </span>
                    )}
                    <span className='text-muted-foreground px-1 py-1 text-xs'>
                      {topic.pageOpenCount.toLocaleString()}{' '}
                      {topic.pageOpenCount === 1 ? 'view' : 'views'}
                    </span>
                  </CardContent>
                  <CardFooter className='border-t p-4'>
                    <Button asChild variant='outline'>
                      <Link
                        href={`/learning/topics/${encodeURIComponent(topic.topicId)}/edit`}
                      >
                        Edit topic
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>
          <nav
            aria-label='Your topics pages'
            className='flex items-center justify-between gap-4'
          >
            <Button
              variant='outline'
              disabled={currentPage <= 1}
              onClick={() => void setFilters({ page: currentPage - 1 })}
            >
              Previous
            </Button>
            <span aria-current='page' className='text-muted-foreground text-sm'>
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
