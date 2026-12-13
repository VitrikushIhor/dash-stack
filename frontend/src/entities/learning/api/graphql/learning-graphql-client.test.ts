import { z } from 'zod'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CreateLearningTestDocument } from './generated/graphql'
import { executeLearningOperation } from './learning-graphql-client'

const created = { testId: 'test-1', revision: 1 }
const schema = z.object({
  createLearningTest: z.object({
    testId: z.string(),
    revision: z.number().int(),
  }),
})

describe('Learning GraphQL transport', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_send_a_typed_operation_and_validate_the_data_when_the_request_succeeds', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(
        Response.json({ data: { createLearningTest: created } })
      )
    vi.stubGlobal('fetch', fetch)

    const result = await executeLearningOperation(
      CreateLearningTestDocument,
      {},
      schema
    )

    expect(result).toEqual({ createLearningTest: created })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      '/api/learning/graphql',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          query: CreateLearningTestDocument.toString(),
          variables: {},
        }),
      })
    )
  })

  it('should_reject_partial_success_without_replaying_a_mutation_when_graphql_reports_an_error', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        data: { createLearningTest: created },
        errors: [
          { message: 'Access denied', extensions: { code: 'FORBIDDEN' } },
        ],
      })
    )
    vi.stubGlobal('fetch', fetch)

    await expect(
      executeLearningOperation(CreateLearningTestDocument, {}, schema)
    ).rejects.toMatchObject({
      name: 'LearningApiError',
      code: 'FORBIDDEN',
      message: 'Access denied',
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([
    { data: { createLearningTest: { testId: 'test-1', revision: '1' } } },
    { data: { wrongField: created } },
    { data: { createLearningTest: created }, errors: 'malformed' },
    null,
  ])(
    'should_reject_an_invalid_response_when_the_contract_is_not_satisfied: %j',
    async (payload) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn<typeof globalThis.fetch>()
          .mockResolvedValue(Response.json(payload))
      )

      await expect(
        executeLearningOperation(CreateLearningTestDocument, {}, schema)
      ).rejects.toMatchObject({
        name: 'LearningApiError',
        code: 'INVALID_RESPONSE',
      })
    }
  )

  it('should_preserve_the_http_status_when_the_proxy_rejects_authentication', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(
          Response.json(
            { message: 'Session expired', code: 'UNAUTHORIZED' },
            { status: 401 }
          )
        )
    )

    await expect(
      executeLearningOperation(CreateLearningTestDocument, {}, schema)
    ).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Session expired',
    })
  })

  it('should_not_retry_a_mutation_when_the_network_outcome_is_uncertain', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValue(new TypeError('Network failure'))
    vi.stubGlobal('fetch', fetch)

    await expect(
      executeLearningOperation(CreateLearningTestDocument, {}, schema)
    ).rejects.toMatchObject({ name: 'LearningApiError' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
