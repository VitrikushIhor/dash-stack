import { z } from 'zod'
import { HTTP_METHODS } from '@/shared/api/http-methods'
import {
  SERVICE_TOKEN_STATUS,
  type ServiceTokenOutcome,
} from '@/shared/lib/service-token-cache'
import { buildUpstreamUrl, fetchUpstream } from '../proxy-upstream'

const SERVICE_TOKEN_PATH = ['auth', 'service-token']

const serviceTokenSchema = z.object({
  token: z.string().min(1),
  expiresAt: z.iso.datetime(),
})

/** Asks core-api for a token. Only its `401` means that the person is signed out. */
export async function issueServiceToken(
  accessToken: string,
  requestId: string
): Promise<ServiceTokenOutcome> {
  try {
    const response = await fetchUpstream(
      buildUpstreamUrl(SERVICE_TOKEN_PATH, ''),
      {
        method: HTTP_METHODS.POST,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
          'X-Request-Id': requestId,
        },
        cache: 'no-store',
      }
    )
    if (response.status === 401) {
      return { status: SERVICE_TOKEN_STATUS.UNAUTHENTICATED }
    }
    if (!response.ok) return { status: SERVICE_TOKEN_STATUS.UNAVAILABLE }

    const { token, expiresAt } = serviceTokenSchema.parse(await response.json())
    return {
      status: SERVICE_TOKEN_STATUS.ISSUED,
      token,
      expiresAt: Date.parse(expiresAt),
    }
  } catch {
    return { status: SERVICE_TOKEN_STATUS.UNAVAILABLE }
  }
}
