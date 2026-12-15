import Link from 'next/link'
import { Loader2, TriangleAlert, WifiOff } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import { Card, CardContent } from '@/shared/ui/core/card'

type SubmitState = {
  isSubmitting: boolean
  isWaitingForConnection: boolean
  hasPendingSubmission: boolean
}

function getSubmitLabel({
  isSubmitting,
  isWaitingForConnection,
  hasPendingSubmission,
}: SubmitState) {
  if (isWaitingForConnection) return 'Waiting for connection…'
  if (isSubmitting) return 'Submitting…'
  if (hasPendingSubmission) return 'Retry same submission'
  return 'Submit test'
}

function SubmitIcon({
  isSubmitting,
  isWaitingForConnection,
}: Pick<SubmitState, 'isSubmitting' | 'isWaitingForConnection'>) {
  if (isWaitingForConnection)
    return <WifiOff className='size-4' aria-hidden='true' />
  if (isSubmitting)
    return <Loader2 className='size-4 animate-spin' aria-hidden='true' />
  return null
}

export function PlayerSubmitCard({
  disabled,
  canClear,
  onSubmit,
  onClear,
  ...state
}: SubmitState & {
  disabled: boolean
  canClear: boolean
  onSubmit: () => void
  onClear: () => void
}) {
  const isRetry = state.hasPendingSubmission && !state.isSubmitting

  return (
    <Card className='gap-3 py-0 shadow-none'>
      <CardContent className='space-y-3 p-4'>
        <Button
          onClick={onSubmit}
          disabled={disabled}
          aria-busy={state.isSubmitting}
          variant={isRetry ? 'outline' : 'default'}
          className={cn(
            'w-full',
            isRetry && 'border-primary text-primary',
            state.isWaitingForConnection && 'bg-muted text-muted-foreground'
          )}
        >
          <SubmitIcon {...state} />
          {getSubmitLabel(state)}
        </Button>
        <p className='text-muted-foreground text-sm'>
          {state.isWaitingForConnection
            ? 'The submission will continue when the connection returns.'
            : 'Unanswered questions will be marked incorrect.'}
        </p>
        {canClear && (
          <Button
            className='w-full'
            type='button'
            variant='outline'
            onClick={onClear}
          >
            Clear answers
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

export function PlayerAccountCard({
  signedIn,
  showGuestNotice,
  isLoadingLatest,
  latestError,
  onViewLatest,
}: {
  signedIn: boolean
  showGuestNotice: boolean
  isLoadingLatest: boolean
  latestError: string | null
  onViewLatest: () => void
}) {
  return (
    <Card className='gap-3 py-0 shadow-none'>
      <CardContent className='space-y-3 p-4'>
        {signedIn && (
          <>
            <Button
              className='w-full'
              type='button'
              variant='outline'
              disabled={isLoadingLatest}
              onClick={onViewLatest}
              aria-busy={isLoadingLatest}
            >
              {isLoadingLatest && (
                <Loader2 className='size-4 animate-spin' aria-hidden='true' />
              )}
              {isLoadingLatest ? 'Loading result…' : 'View latest result'}
            </Button>
            {latestError && (
              <span role='alert' className='block text-sm'>
                {latestError}
              </span>
            )}
          </>
        )}
        {showGuestNotice && (
          <div className='bg-warning/20 flex items-start gap-2 rounded-lg p-3 text-sm text-amber-800 dark:text-amber-300'>
            <TriangleAlert
              className='mt-0.5 size-4 shrink-0'
              aria-hidden='true'
            />
            <p>
              Want to sign in?{' '}
              <Link href={ROUTES.signIn} className='underline'>
                Sign in
              </Link>
              . Guest answers and results are not transferred.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
