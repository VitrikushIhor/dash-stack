'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { z } from 'zod'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/shared/ui/core/button'
import { Card, CardContent, CardHeader } from '@/shared/ui/core/card'
import { ErrorFallback } from '@/shared/ui/error-state'
import { WidgetErrorState } from '@/shared/ui/feedback'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import type { LearningPlatformRole } from '../api/generated/graphql'
import { LearningApiError } from '../api/learning-api'
import { learningQueryKeys } from '../api/learning-query-keys'
import { useManageLearningPlatformRole } from '../api/mutations/use-manage-learning-platform-role'
import { useRevokeLearningPlatformRole } from '../api/mutations/use-revoke-learning-platform-role'
import { useLearningPlatformRoleAssignments } from '../api/queries/use-learning-platform-role-assignments'
import { LearningSignInState } from './learning-sign-in-state'

const CONFIRMATION = 'CONFIRM_PLATFORM_ROLE_CHANGE'
const roles = [
  'MODERATOR',
  'SENIOR_MODERATOR',
  'PLATFORM_ADMIN',
] as const satisfies readonly LearningPlatformRole[]
const roleSchema = z.enum(roles)

const reasonAndConfirmationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(8)
    .max(500)
    .refine((value) => !/[\r\n\t]/.test(value)),
  confirmation: z.literal(CONFIRMATION),
})

const roleChangeFormSchema = reasonAndConfirmationSchema.extend({
  targetUserId: z.string().trim().min(1).max(128),
  role: roleSchema,
})

function formatRole(role: LearningPlatformRole): string {
  if (role === 'PLATFORM_ADMIN') return 'Platform administrator'
  if (role === 'SENIOR_MODERATOR') return 'Senior moderator'
  return 'Moderator'
}

export function LearningPlatformRoleManagementPage() {
  const session = useCurrentUserState()
  if (session.authState.status === AUTH_STATE_STATUS.LOADING) {
    return (
      <main className='mx-auto max-w-5xl px-4 py-8 sm:px-6'>
        <p role='status'>Loading platform roles…</p>
      </main>
    )
  }
  if (session.authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-5xl px-4 py-8 sm:px-6'>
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
        title='Platform roles'
        description='Sign in with an authorized platform administrator account to manage platform roles.'
      />
    )
  }

  return (
    <LearningPlatformRoleManagementSession
      key={session.authState.user.id}
      actorId={session.authState.user.id}
    />
  )
}

function LearningPlatformRoleManagementSession({
  actorId,
}: {
  actorId: string
}) {
  const queryClient = useQueryClient()
  const [accessFailure, setAccessFailure] = useState<
    'FORBIDDEN' | 'UNAUTHORIZED' | null
  >(null)
  const onAccessRevoked = useCallback(
    (code: 'FORBIDDEN' | 'UNAUTHORIZED') => setAccessFailure(code),
    []
  )
  const assignments = useLearningPlatformRoleAssignments(
    actorId,
    accessFailure === null,
    onAccessRevoked
  )
  const changeRole = useManageLearningPlatformRole(actorId)
  const revokeRole = useRevokeLearningPlatformRole(actorId)
  const [targetUserId, setTargetUserId] = useState('')
  const [role, setRole] = useState<LearningPlatformRole>('MODERATOR')
  const [reason, setReason] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [noticeIsError, setNoticeIsError] = useState(false)
  const [pendingKeys, setPendingKeys] = useState<Map<string, string>>(
    () => new Map()
  )
  const allAssignments =
    assignments.data?.pages.flatMap((page) => page.assignments) ?? []
  const assignmentAccessRevoked =
    assignments.isError &&
    assignments.error instanceof LearningApiError &&
    ['FORBIDDEN', 'UNAUTHORIZED'].includes(assignments.error.code ?? '')
  const selectedAssignment = allAssignments.find(
    (assignment) => assignment.userId === targetUserId.trim()
  )

  useEffect(() => {
    if (!assignmentAccessRevoked) return
    queryClient.removeQueries({
      queryKey: learningQueryKeys.platformRoleAssignments(actorId),
    })
  }, [actorId, assignmentAccessRevoked, queryClient])

  function isDefinitiveFailure(error: unknown): boolean {
    return (
      error instanceof LearningApiError &&
      [
        'BAD_REQUEST',
        'CONFLICT',
        'FORBIDDEN',
        'NOT_FOUND',
        'UNAUTHORIZED',
      ].includes(error.code ?? '')
    )
  }

  function handleMutationError(error: unknown, operationKey: string) {
    setNoticeIsError(true)
    setNotice(
      error instanceof Error
        ? error.message
        : 'The role operation could not be completed.'
    )
    if (isDefinitiveFailure(error)) {
      setPendingKeys((current) => {
        const next = new Map(current)
        next.delete(operationKey)
        return next
      })
    }
    if (
      error instanceof LearningApiError &&
      (error.code === 'FORBIDDEN' || error.code === 'UNAUTHORIZED')
    ) {
      queryClient.removeQueries({
        queryKey: learningQueryKeys.platformRoleAssignments(actorId),
      })
      setAccessFailure(error.code)
    } else if (error instanceof LearningApiError && error.code === 'CONFLICT') {
      setNoticeIsError(false)
      setNotice(
        'Assignments changed on the server. The list is being refreshed; load more pages to find the account before retrying.'
      )
      void assignments.refetch()
    }
  }

  function keyFor(operationKey: string, payload: string): string {
    const current = pendingKeys.get(operationKey)
    if (current?.startsWith(`${payload}:`))
      return current.slice(payload.length + 1)
    const idempotencyKey = crypto.randomUUID()
    setPendingKeys((previous) =>
      new Map(previous).set(operationKey, `${payload}:${idempotencyKey}`)
    )
    return idempotencyKey
  }

  function clearKey(operationKey: string) {
    setPendingKeys((current) => {
      const next = new Map(current)
      next.delete(operationKey)
      return next
    })
  }

  function getValidatedReasonAndConfirmation() {
    const parsed = reasonAndConfirmationSchema.safeParse({
      reason,
      confirmation,
    })
    if (!parsed.success) {
      setNotice(
        'Enter a valid account ID, a reason of 8–500 characters, and the exact confirmation text.'
      )
      return null
    }
    return parsed.data
  }

  function getValidatedForm() {
    const parsed = roleChangeFormSchema.safeParse({
      targetUserId,
      role,
      reason,
      confirmation,
    })
    if (!parsed.success) {
      setNotice(
        'Enter an account user ID, a valid reason, and the exact confirmation text.'
      )
      return null
    }
    return parsed.data
  }

  async function handleChangeRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = getValidatedForm()
    if (form === null) return

    const operationKey = `change:${form.targetUserId}`
    const payload = JSON.stringify([
      form.targetUserId,
      form.role,
      selectedAssignment?.revision ?? null,
      form.reason,
      form.confirmation,
    ])
    try {
      const result = await changeRole.mutateAsync({
        targetUserId: form.targetUserId,
        role: form.role,
        expectedRevision: selectedAssignment?.revision ?? null,
        reason: form.reason,
        confirmation: form.confirmation,
        idempotencyKey: keyFor(operationKey, payload),
      })
      clearKey(operationKey)
      setNoticeIsError(false)
      setNotice(
        result.changed
          ? `Role updated for ${result.targetUserId}.`
          : `No role change was needed for ${result.targetUserId}.`
      )
      setTargetUserId(form.targetUserId)
    } catch (error: unknown) {
      handleMutationError(error, operationKey)
    }
  }

  async function handleRevoke(assignment: (typeof allAssignments)[number]) {
    const form = getValidatedReasonAndConfirmation()
    if (form === null) return

    const operationKey = `revoke:${assignment.userId}`
    const payload = JSON.stringify([
      assignment.userId,
      assignment.revision,
      form.reason,
      form.confirmation,
    ])
    try {
      const result = await revokeRole.mutateAsync({
        targetUserId: assignment.userId,
        expectedRevision: assignment.revision,
        reason: form.reason,
        confirmation: form.confirmation,
        idempotencyKey: keyFor(operationKey, payload),
      })
      clearKey(operationKey)
      setNoticeIsError(false)
      setNotice(
        result.changed
          ? `Role revoked for ${result.targetUserId}.`
          : `No role change was needed for ${result.targetUserId}.`
      )
    } catch (error: unknown) {
      handleMutationError(error, operationKey)
    }
  }

  const unavailableAccess =
    accessFailure ??
    (assignmentAccessRevoked && assignments.error instanceof LearningApiError
      ? assignments.error.code
      : null)
  if (
    unavailableAccess === 'FORBIDDEN' ||
    unavailableAccess === 'UNAUTHORIZED'
  ) {
    return (
      <main className='mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6'>
        <h1 className='text-3xl font-semibold'>Platform roles</h1>
        <p role='alert'>
          {unavailableAccess === 'UNAUTHORIZED'
            ? 'Your session has expired. Sign in again to continue.'
            : 'Your platform role access is no longer available.'}
        </p>
        <Link
          className='underline'
          href={
            unavailableAccess === 'UNAUTHORIZED'
              ? '/sign-in'
              : '/learning/tests'
          }
        >
          {unavailableAccess === 'UNAUTHORIZED'
            ? 'Sign in'
            : 'Return to Learning'}
        </Link>
      </main>
    )
  }

  return (
    <main className='mx-auto max-w-5xl space-y-7 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning moderation</p>
        <h1 className='text-3xl font-semibold'>Platform roles</h1>
        <p className='text-muted-foreground max-w-3xl'>
          Assign, change, or revoke a role for an existing account. Every change
          requires a reason and is recorded in the platform audit log.
        </p>
      </header>

      <Card>
        <CardHeader>
          <h2 className='text-xl font-semibold'>Assign or change a role</h2>
          <p className='text-muted-foreground text-sm'>
            Role changes take effect immediately. The server checks
            administrator access and the last-administrator safeguard for every
            request.
          </p>
        </CardHeader>
        <CardContent>
          <form
            className='grid gap-4'
            onSubmit={(event) => void handleChangeRole(event)}
          >
            <label className='grid gap-2 text-sm font-medium'>
              Account user ID
              <input
                className='border-input bg-background h-10 rounded-md border px-3 font-normal'
                autoComplete='off'
                value={targetUserId}
                onChange={(event) => setTargetUserId(event.target.value)}
                required
              />
            </label>
            <label className='grid gap-2 text-sm font-medium'>
              Platform role
              <select
                className='border-input bg-background h-10 rounded-md border px-3 font-normal'
                value={role}
                onChange={(event) => {
                  const parsed = roleSchema.safeParse(event.target.value)
                  if (parsed.success) setRole(parsed.data)
                }}
              >
                {roles.map((item) => (
                  <option key={item} value={item}>
                    {formatRole(item)}
                  </option>
                ))}
              </select>
            </label>
            <label className='grid gap-2 text-sm font-medium'>
              Reason
              <input
                className='border-input bg-background h-10 rounded-md border px-3 font-normal'
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={8}
                maxLength={500}
                required
              />
            </label>
            <label className='grid gap-2 text-sm font-medium'>
              Confirmation
              <input
                className='border-input bg-background h-10 rounded-md border px-3 font-mono font-normal'
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                aria-describedby='platform-role-confirmation-help'
                required
              />
            </label>
            <p
              id='platform-role-confirmation-help'
              className='text-muted-foreground text-sm'
            >
              Type <code>{CONFIRMATION}</code> to confirm the audited change.
            </p>
            <div>
              <Button
                type='submit'
                disabled={changeRole.isPending || revokeRole.isPending}
              >
                Save role
              </Button>
            </div>
          </form>
          {notice && (
            <p
              role={noticeIsError ? 'alert' : 'status'}
              aria-live={noticeIsError ? 'assertive' : 'polite'}
              className='mt-4 text-sm'
            >
              {notice}
            </p>
          )}
        </CardContent>
      </Card>

      <section className='space-y-4' aria-labelledby='assignments-heading'>
        <div>
          <h2 id='assignments-heading' className='text-xl font-semibold'>
            Current role assignments
          </h2>
          <p className='text-muted-foreground text-sm'>
            Only active platform role assignments are listed.
          </p>
        </div>
        {assignments.isPending ? (
          <p role='status'>Loading role assignments…</p>
        ) : assignments.isError ? (
          <WidgetErrorState
            title='Could not load platform roles'
            description={assignments.error.message}
            onRetry={() => void assignments.refetch()}
          />
        ) : allAssignments.length === 0 ? (
          <p className='text-muted-foreground'>
            No platform roles are assigned.
          </p>
        ) : (
          <ul className='grid gap-3'>
            {allAssignments.map((assignment) => (
              <li key={assignment.userId}>
                <Card>
                  <CardContent className='flex flex-wrap items-center justify-between gap-4 py-4'>
                    <div className='space-y-1'>
                      <p className='font-medium'>{assignment.userId}</p>
                      <p className='text-muted-foreground text-sm'>
                        {formatRole(assignment.role)} · revision{' '}
                        {assignment.revision}
                      </p>
                    </div>
                    <Button
                      variant='outline'
                      disabled={changeRole.isPending || revokeRole.isPending}
                      onClick={() => void handleRevoke(assignment)}
                    >
                      Revoke role
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
        {assignments.hasNextPage && (
          <Button
            variant='outline'
            disabled={assignments.isFetchingNextPage}
            onClick={() => void assignments.fetchNextPage()}
          >
            Load more roles
          </Button>
        )}
      </section>
    </main>
  )
}
