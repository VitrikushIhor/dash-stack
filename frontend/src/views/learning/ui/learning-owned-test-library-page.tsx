'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedTestLibrary } from '../api/queries/use-learning-owned-test-library'
import { clampOwnedLibraryPage } from '../model/learning-owned-library-search-params'
import { useLearningOwnedLibrarySearchParams } from '../model/use-learning-owned-library-search-params'
import {
  OwnedLibraryAccessState,
  OwnedLibraryCard,
  OwnedLibraryResults,
} from './learning-owned-library'

const NOUN = 'test'

function LearningOwnedTestLibrarySession({
  actorId,
}: {
  readonly actorId: string
}) {
  const [filters, setFilters] = useLearningOwnedLibrarySearchParams()
  const currentPage = clampOwnedLibraryPage(filters.page)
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
      <OwnedLibraryResults
        noun={NOUN}
        library={library}
        currentPage={currentPage}
        setPage={setFilters}
        emptyState={
          <EmptyState
            title='No tests yet'
            description='Create a test to start building your library.'
            action={
              <Button asChild variant='outline'>
                <Link href={ROUTES.learningTestNew}>Create a test</Link>
              </Button>
            }
          />
        }
      >
        <ul className='grid gap-4 md:grid-cols-2'>
          {library.data?.items.map((test) => (
            <li key={test.testId}>
              <OwnedLibraryCard
                item={test}
                untitledLabel='Untitled test'
                editHref={ROUTES.learningTestEdit(test.testId)}
                editLabel='Edit test'
              />
            </li>
          ))}
        </ul>
      </OwnedLibraryResults>
    </main>
  )
}

export function LearningOwnedTestLibraryPage() {
  const session = useCurrentUserState()
  const { authState } = session
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED) {
    return (
      <OwnedLibraryAccessState
        noun={NOUN}
        authState={authState}
        onRetry={() => void session.refetch()}
        title='My tests'
        signInDescription='Sign in to view and edit the tests you created.'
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
