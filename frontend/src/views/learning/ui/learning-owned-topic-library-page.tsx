'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedTopicLibrary } from '../api/queries/use-learning-owned-topic-library'
import { clampOwnedLibraryPage } from '../model/learning-owned-library-search-params'
import { useLearningOwnedLibrarySearchParams } from '../model/use-learning-owned-library-search-params'
import {
  OwnedLibraryAccessState,
  OwnedLibraryCard,
  OwnedLibraryResults,
} from './learning-owned-library'

const NOUN = 'topic'

function LearningOwnedTopicLibrarySession({
  actorId,
}: {
  readonly actorId: string
}) {
  const [filters, setFilters] = useLearningOwnedLibrarySearchParams()
  const currentPage = clampOwnedLibraryPage(filters.page)
  const library = useLearningOwnedTopicLibrary(actorId, currentPage)

  return (
    <main className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning</p>
        <h1 className='text-3xl font-semibold'>My topics</h1>
        <p className='text-muted-foreground max-w-2xl'>
          Manage the topics you created, their materials and exercises.
        </p>
        <div className='flex flex-wrap gap-2 pt-2'>
          <Button asChild>
            <Link href={ROUTES.learningTopicNew}>Create a topic</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopics}>Browse topics</Link>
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
            title='No topics yet'
            description='Create a topic to start building your library.'
            action={
              <Button asChild variant='outline'>
                <Link href={ROUTES.learningTopicNew}>Create a topic</Link>
              </Button>
            }
          />
        }
      >
        <ul className='grid gap-4 md:grid-cols-2'>
          {library.data?.items.map((topic) => (
            <li key={topic.topicId}>
              <OwnedLibraryCard
                item={topic}
                untitledLabel='Untitled topic'
                editHref={ROUTES.learningTopicEdit(topic.topicId)}
                editLabel='Edit topic'
              />
            </li>
          ))}
        </ul>
      </OwnedLibraryResults>
    </main>
  )
}

export function LearningOwnedTopicLibraryPage() {
  const session = useCurrentUserState()
  const { authState } = session
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED) {
    return (
      <OwnedLibraryAccessState
        noun={NOUN}
        authState={authState}
        onRetry={() => void session.refetch()}
        title='My topics'
        signInDescription='Sign in to view and edit the topics you created.'
      />
    )
  }
  return (
    <LearningOwnedTopicLibrarySession
      key={authState.user.id}
      actorId={authState.user.id}
    />
  )
}
