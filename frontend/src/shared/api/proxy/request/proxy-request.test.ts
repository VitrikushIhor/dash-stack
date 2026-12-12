import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { isTrustedMutation, maxRequestBodyBytes } from './proxy-request'

vi.mock('@/shared/config/env', () => ({
  env: {
    NODE_ENV: 'production',
    NEXT_PUBLIC_APP_URL: 'https://app.example.com',
  },
}))

describe('proxy mutation origin validation', () => {
  it('should_accept_the_configured_origin_in_production', () => {
    const request = new NextRequest(
      'https://internal.example/api/proxy/tasks',
      {
        method: 'POST',
        headers: {
          origin: 'https://app.example.com',
          'sec-fetch-site': 'same-origin',
        },
      }
    )

    expect(isTrustedMutation(request)).toBe(true)
  })

  it('should_reject_a_spoofed_host_origin_in_production', () => {
    const request = new NextRequest(
      'https://internal.example/api/proxy/tasks',
      {
        method: 'POST',
        headers: {
          host: 'evil.example',
          origin: 'https://evil.example',
          'sec-fetch-site': 'same-origin',
        },
      }
    )

    expect(isTrustedMutation(request)).toBe(false)
  })

  it('should_reject_a_local_origin_in_production', () => {
    const request = new NextRequest(
      'https://internal.example/api/proxy/tasks',
      {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'sec-fetch-site': 'same-origin',
        },
      }
    )

    expect(isTrustedMutation(request)).toBe(false)
  })
})

describe('proxy request body limits', () => {
  it('should_allow_the_agreed_10_mib_learning_graphql_request', () => {
    expect(maxRequestBodyBytes(['graphql'], 'POST', 'application/json')).toBe(
      10 * 1024 * 1024
    )
  })

  it('should_keep_the_default_limit_for_other_json_proxy_routes', () => {
    expect(maxRequestBodyBytes(['tasks'], 'POST', 'application/json')).toBe(
      5 * 1024 * 1024
    )
  })

  it('should_allow_a_five_mib_learning_media_file_with_multipart_overhead', () => {
    expect(
      maxRequestBodyBytes(
        ['learning', 'media'],
        'POST',
        'multipart/form-data; boundary=learning-image'
      )
    ).toBe(6 * 1024 * 1024)
  })
})
