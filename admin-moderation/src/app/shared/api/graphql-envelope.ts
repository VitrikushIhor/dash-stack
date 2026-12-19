import { ApiError } from './api-error'
import { resolveErrorCode } from './backend-error-messages'
import { ERROR_CODES } from './error-codes'

export const GRAPHQL_URL = '/graphql'

type EnvelopeError = { message: string; code: string | undefined }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readFirstEnvelopeError(body: unknown): EnvelopeError | undefined {
  if (!isRecord(body) || !Array.isArray(body['errors'])) return undefined
  const first: unknown = body['errors'][0]
  if (!isRecord(first)) return undefined
  const extensions = first['extensions']
  const code = isRecord(extensions) ? extensions['code'] : undefined
  const message = typeof first['message'] === 'string' ? first['message'] : 'Request failed.'
  return { message, code: resolveErrorCode(typeof code === 'string' ? code : undefined, message) }
}

export function parseGraphqlResponse<TResult>(body: unknown): TResult {
  const error = readFirstEnvelopeError(body)
  if (error) throw new ApiError(error.message, { code: error.code })
  if (!isRecord(body) || !isRecord(body['data'])) {
    throw new ApiError('The server returned an invalid response.', {
      code: ERROR_CODES.INVALID_RESPONSE,
    })
  }
  return body['data'] as TResult
}
