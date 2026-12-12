import { afterEach, describe, expect, it, vi } from 'vitest'
import { learningMediaApi } from './learning-media-api'

describe('Learning media API', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_upload_a_valid_image_as_multipart_form_data', async () => {
    const uploaded = {
      id: 'bdf105e9-c77b-45e8-94f9-bd3d50964511',
      mimeType: 'image/png',
      byteSize: 5,
      width: 2,
      height: 3,
    } as const
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(Response.json(uploaded, { status: 201 }))
    vi.stubGlobal('fetch', fetch)
    const file = new File(['image'], 'chart.png', { type: 'image/png' })

    await expect(learningMediaApi.upload(file)).resolves.toEqual(uploaded)

    const request = fetch.mock.calls[0]
    expect(request?.[0]).toBe('/api/proxy/learning/media')
    const options = request?.[1]
    expect(options).toMatchObject({
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
    })
    expect(options?.headers).toBeUndefined()
    const body = options?.body
    if (!(body instanceof FormData))
      throw new Error('The upload body was not FormData')
    expect(body.get('file')).toBe(file)
  })

  it.each([
    [new File(['image'], 'chart.gif', { type: 'image/gif' }), 'unsupported'],
    [
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', {
        type: 'image/png',
      }),
      'size',
    ],
  ])('should_reject_an_invalid_image_before_uploading', async (file) => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    vi.stubGlobal('fetch', fetch)

    await expect(learningMediaApi.upload(file)).rejects.toBeInstanceOf(Error)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('should_reject_an_invalid_upload_response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json(
          { id: 'not-an-asset', mimeType: 'image/svg+xml' },
          {
            status: 201,
          }
        )
      )
    )
    const file = new File(['image'], 'chart.png', { type: 'image/png' })

    await expect(learningMediaApi.upload(file)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
  })
})
