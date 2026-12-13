import { vi } from 'vitest'

type GraphQLResponseBody =
  | { data: Record<string, unknown> }
  | {
      errors: ReadonlyArray<{
        message: string
        extensions: { code: string }
      }>
    }

export function mockLearningFetch(...responses: GraphQLResponseBody[]) {
  const fetch = vi.fn<typeof globalThis.fetch>()
  for (const response of responses)
    fetch.mockResolvedValueOnce(Response.json(response))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
