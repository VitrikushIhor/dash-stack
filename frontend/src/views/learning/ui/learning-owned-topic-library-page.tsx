'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import {
  clampOwnedLibraryPage,
  useLearningOwnedTopicLibrary,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedLibrarySearchParams } from '@/features/learning/catalog-filters'
import {
  OwnedLibraryAccessState,
  OwnedLibraryCard,
  OwnedLibraryResults,
} from '@/widgets/learning/owned-library'
import { LearningListPage } from '@/widgets/learning/page-shell'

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
    <LearningListPage
      title='My topics'
      description='Manage the topics you created, their materials and exercises.'
      actions={
        <>
          <Button asChild>
            <Link href={ROUTES.learningTopicNew}>Create a topic</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTopics}>Browse topics</Link>
          </Button>
        </>
      }
    >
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
    </LearningListPage>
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
