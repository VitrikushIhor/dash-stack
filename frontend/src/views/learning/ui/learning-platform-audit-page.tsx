'use client'

import { useCallback, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/shared/ui/core/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/core/card'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningApiError } from '../api/learning-api'
import { learningQueryKeys } from '../api/learning-query-keys'
import { useLearningPlatformAuditEvents } from '../api/queries/use-learning-platform-audit-events'
import { LearningSignInState } from './learning-sign-in-state'

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function formatAction(action: string): string {
  return action.toLowerCase().replaceAll('_', ' ')
}

export function LearningPlatformAuditPage() {
  const session = useCurrentUserState()
  if (session.authState.status === AUTH_STATE_STATUS.LOADING) {
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <p role='status'>Loading platform audit…</p>
      </main>
    )
  }
  if (session.authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={session.authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  }
  if (session.authState.status !== AUTH_STATE_STATUS.AUTHENTICATED) {
    return (
      <LearningSignInState
        title='Platform audit'
        description='Sign in with an authorized platform administrator account to view audit history.'
      />
    )
  }

  return (
    <LearningPlatformAuditSession
      key={session.authState.user.id}
      actorId={session.authState.user.id}
    />
  )
}

function LearningPlatformAuditSession({ actorId }: { actorId: string }) {
  const queryClient = useQueryClient()
  const [accessFailure, setAccessFailure] = useState<
    'FORBIDDEN' | 'UNAUTHORIZED' | null
  >(null)
  const onAccessRevoked = useCallback(
    (code: 'FORBIDDEN' | 'UNAUTHORIZED') => setAccessFailure(code),
    []
  )
  const events = useLearningPlatformAuditEvents(
    actorId,
    accessFailure === null,
    onAccessRevoked
  )
  const accessDenied =
    events.isError &&
    events.error instanceof LearningApiError &&
    (events.error.code === 'FORBIDDEN' || events.error.code === 'UNAUTHORIZED')

  useEffect(() => {
    if (accessFailure === null && !accessDenied) return
    queryClient.removeQueries({
      queryKey: learningQueryKeys.platformAuditEvents(actorId),
    })
  }, [accessDenied, accessFailure, actorId, queryClient])

  if (accessFailure !== null || accessDenied) {
    return (
      <main className='mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6'>
        <h1 className='text-3xl font-semibold'>Platform audit</h1>
        <p role='alert'>
          {accessFailure === 'UNAUTHORIZED' ||
          (events.error instanceof LearningApiError &&
            events.error.code === 'UNAUTHORIZED')
            ? 'Your session needs to be refreshed. Sign in again to continue. Audit data was cleared from this page.'
            : 'Platform administrator access is required. Audit data was cleared from this page.'}
        </p>
      </main>
    )
  }

  const entries = events.data?.pages.flatMap((page) => page.events) ?? []

  return (
    <main className='mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning administration</p>
        <h1 className='text-3xl font-semibold'>Platform audit</h1>
        <p className='text-muted-foreground max-w-3xl'>
          Recent privileged actions. Records are shown as summary fields and
          expire after their retention period.
        </p>
      </header>

      {events.isPending && <p role='status'>Loading audit events…</p>}
      {events.isError && !accessDenied && (
        <ErrorFallback
          title='Audit history unavailable'
          message={
            events.error instanceof Error ? events.error.message : 'Try again.'
          }
          reset={() => void events.refetch()}
        />
      )}
      {events.isSuccess && entries.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No audit events</CardTitle>
          </CardHeader>
          <CardContent>
            <p className='text-muted-foreground'>
              There are no unexpired platform audit records.
            </p>
          </CardContent>
        </Card>
      )}
      {entries.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Audit events</CardTitle>
          </CardHeader>
          <CardContent className='overflow-x-auto'>
            <table className='w-full min-w-180 text-left text-sm'>
              <thead>
                <tr className='text-muted-foreground border-b'>
                  <th scope='col' className='p-2 font-medium'>
                    Time
                  </th>
                  <th scope='col' className='p-2 font-medium'>
                    Action
                  </th>
                  <th scope='col' className='p-2 font-medium'>
                    Actor key
                  </th>
                  <th scope='col' className='p-2 font-medium'>
                    Target
                  </th>
                  <th scope='col' className='p-2 font-medium'>
                    Reason
                  </th>
                  <th scope='col' className='p-2 font-medium'>
                    Expires
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((event) => (
                  <tr
                    key={event.id}
                    className='border-b align-top last:border-0'
                  >
                    <td className='p-2 whitespace-nowrap'>
                      {dateFormatter.format(new Date(event.occurredAt))}
                    </td>
                    <td className='p-2 capitalize'>
                      {formatAction(event.action)}
                    </td>
                    <td className='p-2 font-mono text-xs'>{event.actorKey}</td>
                    <td className='p-2 break-all'>
                      {event.targetKind}: {event.targetId}
                    </td>
                    <td className='p-2'>{event.reason}</td>
                    <td className='p-2 whitespace-nowrap'>
                      {dateFormatter.format(new Date(event.expiresAt))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      {events.isSuccess && events.hasNextPage && (
        <Button
          onClick={() => void events.fetchNextPage()}
          disabled={events.isFetchingNextPage}
        >
          {events.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </main>
  )
}
