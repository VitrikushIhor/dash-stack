import { z } from 'zod'
import type { TypedDocumentString } from './generated/graphql'

const graphqlEnvelopeSchema = z.object({
  data: z.unknown().optional(),
  errors: z
    .array(
      z.object({
        message: z.string(),
        extensions: z.object({ code: z.string().optional() }).optional(),
      })
    )
    .optional(),
})

export class LearningApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'LearningApiError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function record(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null
}

export async function executeLearningOperation<
  TData,
  TVariables,
  TParsed extends NoInfer<TData>,
>(
  operation: TypedDocumentString<TData, TVariables>,
  variables: NoInfer<TVariables>,
  schema: z.ZodType<TParsed>
): Promise<TParsed> {
  let response: Response
  try {
    response = await fetch('/api/learning/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query: operation.toString(), variables }),
      cache: 'no-store',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(35_000),
    })
  } catch {
    throw new LearningApiError(
      'The Learning service could not be reached. Retry when the connection is restored.'
    )
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new LearningApiError(
      'The Learning service returned an invalid response.',
      'INVALID_RESPONSE',
      response.status
    )
  }
  if (!response.ok) {
    const error = record(payload)
    const message =
      typeof error?.message === 'string'
        ? error.message
        : response.status === 401
          ? 'Your session could not be refreshed. Sign in again in another tab, then retry this operation.'
          : 'The Learning service is temporarily unavailable.'
    throw new LearningApiError(
      message,
      typeof error?.code === 'string' ? error.code : undefined,
      response.status
    )
  }

  const envelope = graphqlEnvelopeSchema.safeParse(payload)
  if (!envelope.success)
    throw new LearningApiError(
      'The Learning service returned an invalid response.',
      'INVALID_RESPONSE',
      response.status
    )
  const first = envelope.data.errors?.[0]
  if (first) {
    throw new LearningApiError(
      first.message,
      first.extensions?.code,
      response.status
    )
  }
  const parsed = schema.safeParse(envelope.data.data)
  if (!parsed.success)
    throw new LearningApiError(
      'The Learning service returned an invalid response.',
      'INVALID_RESPONSE',
      response.status
    )
  return parsed.data
}
