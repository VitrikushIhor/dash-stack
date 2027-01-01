import { z } from 'zod'
import { ApiError } from '../http/api-error'
import {
  FieldErrorReason,
  RequestBox,
  RequestStatus,
} from './generated/social-chat'

const CURSOR_FIELD = 'cursor'

/** What some codes add to an error. An unknown value counts as missing. */
const problemSchema = z.object({
  box: z.enum(RequestBox).nullish().catch(null),
  state: z.enum(RequestStatus).nullish().catch(null),
  nextAttemptAt: z.iso.datetime({ offset: true }).nullish().catch(null),
})

type Problem = z.infer<typeof problemSchema>

export function readProblem({ details }: ApiError): Problem {
  return problemSchema.safeParse(details).data ?? {}
}

/** The service does not accept this cursor any more, so the list starts from the first page. */
export function isCursorRejected(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.fieldErrors.some(
      ({ field, reason }) =>
        field === CURSOR_FIELD && reason === FieldErrorReason.NOT_SUPPORTED
    )
  )
}
