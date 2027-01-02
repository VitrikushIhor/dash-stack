import { z } from 'zod'
import { ApiError } from '../http/api-error'
import {
  FieldErrorReason,
  RequestBox,
  RequestStatus,
} from './generated/social-chat'

const CURSOR_FIELD = 'cursor'

/** An unknown value counts as missing. */
const optional = <Schema extends z.ZodType>(schema: Schema) =>
  schema.nullish().catch(null)

/** What some codes add to an error. */
const problemSchema = z.object({
  box: optional(z.enum(RequestBox)),
  state: optional(z.enum(RequestStatus)),
  nextAttemptAt: optional(z.iso.datetime({ offset: true })),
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
