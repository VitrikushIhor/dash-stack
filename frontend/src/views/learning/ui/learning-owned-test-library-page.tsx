'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import {
  clampOwnedLibraryPage,
  useLearningOwnedTestLibrary,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedLibrarySearchParams } from '@/features/learning/catalog-filters'
import {
  OwnedLibraryAccessState,
  OwnedLibraryCard,
  OwnedLibraryResults,
} from '@/widgets/learning/owned-library'
import { LearningListPage } from '@/widgets/learning/page-shell'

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
    <LearningListPage
      title='My tests'
      description='Manage your standalone tests. Topic exercises are listed with their topic.'
      actions={
        <>
          <Button asChild>
            <Link href={ROUTES.learningTestNew}>Create a test</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link href={ROUTES.learningTests}>Browse tests</Link>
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
    </LearningListPage>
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
