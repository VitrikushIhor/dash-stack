import { z } from 'zod'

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

export class GraphqlApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'GraphqlApiError'
  }
}

export type GraphqlOperationDocument<TData, TVariables> = {
  toString(): string
  __apiType?: (variables: TVariables) => TData
}

export type GraphqlTransport = {
  endpoint: string
  serviceName: string
  createError: (
    message: string,
    code?: string,
    status?: number
  ) => GraphqlApiError
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function record(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null
}

export async function executeGraphqlOperation<
  TData,
  TVariables,
  TParsed extends NoInfer<TData>,
>(
  transport: GraphqlTransport,
  operation: GraphqlOperationDocument<TData, TVariables>,
  variables: NoInfer<TVariables>,
  schema: z.ZodType<TParsed>
): Promise<TParsed> {
  let response: Response
  try {
    response = await fetch(transport.endpoint, {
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
    throw transport.createError(
      `The ${transport.serviceName} service could not be reached. Retry when the connection is restored.`
    )
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw transport.createError(
      `The ${transport.serviceName} service returned an invalid response.`,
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
          : `The ${transport.serviceName} service is temporarily unavailable.`
    throw transport.createError(
      message,
      typeof error?.code === 'string' ? error.code : undefined,
      response.status
    )
  }

  const envelope = graphqlEnvelopeSchema.safeParse(payload)
  if (!envelope.success)
    throw transport.createError(
      `The ${transport.serviceName} service returned an invalid response.`,
      'INVALID_RESPONSE',
      response.status
    )
  const first = envelope.data.errors?.[0]
  if (first) {
    throw transport.createError(
      first.message,
      first.extensions?.code,
      response.status
    )
  }
  const parsed = schema.safeParse(envelope.data.data)
  if (!parsed.success)
    throw transport.createError(
      `The ${transport.serviceName} service returned an invalid response.`,
      'INVALID_RESPONSE',
      response.status
    )
  return parsed.data
}
