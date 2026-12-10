import { afterEach, describe, expect, it, vi } from 'vitest'
import { LearningPlatformAuditEventsDocument } from './generated/graphql'
import { platformAuditApi } from './platform-audit-api'

describe('platformAuditApi', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('requests only paginated audit summary fields', async () => {
    const page = {
      events: [
        {
          id: 'event-1',
          actorKey: 'user:deleted-account-key',
          action: 'MODERATION_TOPIC_REVIEWED',
          targetKind: 'TOPIC',
          targetId: 'topic-1',
          reason: 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW',
          occurredAt: '2026-12-10T12:00:00.000Z',
          expiresAt: '2027-12-10T12:00:00.000Z',
        },
      ],
      endCursor: 'opaque-cursor',
      hasNextPage: true,
    }
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(
        Response.json({ data: { learningPlatformAuditEvents: page } })
      )
    vi.stubGlobal('fetch', fetch)

    await expect(
      platformAuditApi.listPlatformAuditEvents({ first: 50, after: null })
    ).resolves.toEqual(page)
    expect(fetch).toHaveBeenCalledWith(
      '/api/learning/graphql',
      expect.objectContaining({
        body: JSON.stringify({
          query: LearningPlatformAuditEventsDocument.toString(),
          variables: { first: 50, after: null },
        }),
      })
    )
  })

  it('rejects a response that violates audit page cursor invariants', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            learningPlatformAuditEvents: {
              events: [],
              endCursor: null,
              hasNextPage: true,
            },
          },
        })
      )
    )
    await expect(
      platformAuditApi.listPlatformAuditEvents({ first: 50, after: null })
    ).rejects.toMatchObject({
      name: 'LearningApiError',
      code: 'INVALID_RESPONSE',
    })
  })
})
