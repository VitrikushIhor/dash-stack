import { z } from 'zod'
import { api } from '../http/api-client'

const SERVICE_TOKEN_ENDPOINT = '/auth/service-token'

const hubTokenSchema = z.object({ token: z.string().min(1) })

export async function requestHubToken(signal: AbortSignal): Promise<string> {
  const response = await api.post<unknown>(SERVICE_TOKEN_ENDPOINT, undefined, {
    signal,
  })

  return hubTokenSchema.parse(response).token
}
