import { unauthorized } from 'next/navigation'
import { QUERY_ERROR_CODES, type QueryErrorCode } from '@/shared/api'
import { RetryableError } from './retryable-error'

type LoadFailedStateProps = {
  error: { code: QueryErrorCode }
  title: string
}

export function LoadFailedState({ error, title }: LoadFailedStateProps) {
  if (error.code === QUERY_ERROR_CODES.UNAUTHORIZED) unauthorized()

  return <RetryableError title={title} />
}
