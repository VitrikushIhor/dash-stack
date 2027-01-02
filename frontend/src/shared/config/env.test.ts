import { describe, expect, it } from 'vitest'
import { parseFrontendEnv } from './env'

describe('Frontend environment validation', () => {
  it('should_reject_missing_backend_url_in_production', () => {
    expect(() => parseFrontendEnv({ NODE_ENV: 'production' })).toThrow(
      'Invalid environment variables'
    )
  })

  it('should_reject_remote_http_backend_url_in_production', () => {
    expect(() =>
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: 'http://api.example.com',
      })
    ).toThrow('Invalid environment variables')
  })

  it.each([
    'https://user:pass@api.example.com',
    'https://api.example.com/path',
    'https://api.example.com/?token=secret',
    'https://api.example.com/#fragment',
  ])('should_reject_non_origin_backend_url_%s', (url) => {
    expect(() =>
      parseFrontendEnv({ NODE_ENV: 'production', API_URL: url })
    ).toThrow('Invalid environment variables')
  })

  it('should_accept_http_service_names_of_a_private_network_in_production', () => {
    const parsed = parseFrontendEnv({
      NODE_ENV: 'production',
      API_URL: 'http://backend:8000',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: 'true',
      SOCIAL_CHAT_URL: 'http://social-chat:8080',
      NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'http://localhost:8100/hubs/chat',
    })

    expect(parsed.API_URL).toBe('http://backend:8000')
    expect(parsed.SOCIAL_CHAT_URL).toBe('http://social-chat:8080')
  })

  it.each([
    'http://backend:8000/path',
    'http://user:pass@backend:8000',
    'http://backend.example:8000',
    'http://backend.:8000',
    'http://10.0.0.5:8000',
    'http://2130706434:8000',
    'http://0x0a000005:8000',
    'http://[fd00::1]:8000',
    'ftp://backend:8000',
  ])('should_reject_unsafe_service_address_%s', (url) => {
    expect(() =>
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: url,
        NEXT_PUBLIC_APP_URL: 'https://app.example.com',
      })
    ).toThrow('Invalid environment variables')
  })

  it('should_reject_production_without_app_origin_even_when_oauth_is_disabled', () => {
    expect(() =>
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: 'https://api.example.com',
      })
    ).toThrow('Invalid environment variables')
  })

  it.each([
    'http://app.example.com',
    'http://frontend:3000',
    'https://app.example.com/path',
    'invalid',
  ])('should_reject_unsafe_app_origin_without_oauth_%s', (appOrigin) => {
    expect(() =>
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: 'https://api.example.com',
        NEXT_PUBLIC_APP_URL: appOrigin,
      })
    ).toThrow('Invalid environment variables')
  })

  it('should_accept_https_and_local_loopback_backend_urls_in_production', () => {
    expect(
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: 'https://api.example.com',
        NEXT_PUBLIC_APP_URL: 'https://app.example.com',
      }).API_URL
    ).toBe('https://api.example.com')
    expect(
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: 'http://localhost:8000',
        FRONTEND_URL: 'http://localhost:3000',
      }).API_URL
    ).toBe('http://localhost:8000')
  })

  it('should_reject_partial_or_invalid_oauth_configuration_in_production', () => {
    const base = { NODE_ENV: 'production', API_URL: 'https://api.example.com' }
    for (const values of [
      { NEXT_PUBLIC_AUTH0_DOMAIN: 'tenant.auth0.com' },
      { NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123' },
      {
        NEXT_PUBLIC_AUTH0_DOMAIN: 'https://evil.example/path',
        NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123',
      },
      {
        NEXT_PUBLIC_AUTH0_DOMAIN: 'your-auth0-domain.auth0.com',
        NEXT_PUBLIC_AUTH0_CLIENT_ID: 'your-auth0-client-id',
      },
      {
        NEXT_PUBLIC_AUTH0_DOMAIN: 'tenant.auth0.com',
        NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123',
      },
      {
        NEXT_PUBLIC_AUTH0_DOMAIN: 'tenant.auth0.com',
        NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123',
        NEXT_PUBLIC_APP_URL: 'https://app.example.com/path',
      },
    ]) {
      expect(() => parseFrontendEnv({ ...base, ...values })).toThrow(
        'Invalid environment variables'
      )
    }
  })

  it('should_accept_complete_oauth_configuration_in_production', () => {
    const parsed = parseFrontendEnv({
      NODE_ENV: 'production',
      API_URL: 'https://api.example.com',
      NEXT_PUBLIC_AUTH0_DOMAIN: 'tenant.auth0.com',
      NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123',
      NEXT_PUBLIC_APP_URL: 'https://app.example.com',
    })
    expect(parsed.NEXT_PUBLIC_AUTH0_DOMAIN).toBe('tenant.auth0.com')
  })

  it('should_accept_frontend_url_fallback_for_local_oauth_in_production', () => {
    const parsed = parseFrontendEnv({
      NODE_ENV: 'production',
      API_URL: 'http://127.0.0.1:8000',
      NEXT_PUBLIC_AUTH0_DOMAIN: 'tenant.auth0.com',
      NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123',
      FRONTEND_URL: 'http://localhost:3000',
    })

    expect(parsed.FRONTEND_URL).toBe('http://localhost:3000')
  })

  it.each([
    'https://user:pass@app.example.com',
    'http://app.example.com',
    'https://app.example.com/path',
  ])('should_reject_unsafe_oauth_app_origin_%s', (appUrl) => {
    expect(() =>
      parseFrontendEnv({
        NODE_ENV: 'production',
        API_URL: 'https://api.example.com',
        NEXT_PUBLIC_AUTH0_DOMAIN: 'tenant.auth0.com',
        NEXT_PUBLIC_AUTH0_CLIENT_ID: 'client-123',
        NEXT_PUBLIC_APP_URL: appUrl,
      })
    ).toThrow('Invalid environment variables')
  })

  it('should_keep_local_development_defaults', () => {
    expect(
      parseFrontendEnv({ NODE_ENV: 'development' }).API_URL
    ).toBeUndefined()
  })

  describe('chat', () => {
    const production = {
      NODE_ENV: 'production',
      API_URL: 'https://api.example.com',
      NEXT_PUBLIC_APP_URL: 'https://app.example.com',
    }
    const chat = {
      NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: 'true',
      SOCIAL_CHAT_URL: 'https://social.example.com',
      NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'https://social.example.com/hubs/chat',
    }

    it.each([undefined, '', 'false'])('should be off for %j', (value) => {
      expect(
        parseFrontendEnv({
          ...production,
          NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: value,
        }).NEXT_PUBLIC_SOCIAL_CHAT_ENABLED
      ).toBe(false)
    })

    it('should be on only with complete addresses in production', () => {
      expect(
        parseFrontendEnv({ ...production, ...chat })
          .NEXT_PUBLIC_SOCIAL_CHAT_ENABLED
      ).toBe(true)
    })

    it.each(['development', 'production'])(
      'should ignore malformed addresses in %s while chat is off',
      (nodeEnv) => {
        expect(
          parseFrontendEnv({
            ...production,
            NODE_ENV: nodeEnv,
            SOCIAL_CHAT_URL: 'social-chat',
            NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'social-chat/hubs/chat',
          }).NEXT_PUBLIC_SOCIAL_CHAT_ENABLED
        ).toBe(false)
      }
    )

    it.each([
      { SOCIAL_CHAT_URL: 'social-chat' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'ftp://localhost/hubs/chat' },
    ])('should reject %j in development when chat is on', (change) => {
      expect(() =>
        parseFrontendEnv({ NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: 'true', ...change })
      ).toThrow('Invalid environment variables')
    })

    it('should not need the addresses in development', () => {
      expect(
        parseFrontendEnv({ NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: 'true' })
          .NEXT_PUBLIC_SOCIAL_CHAT_ENABLED
      ).toBe(true)
    })

    it.each([
      { NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: 'yes' },
      { SOCIAL_CHAT_URL: undefined },
      { SOCIAL_CHAT_URL: 'http://social.example.com' },
      { SOCIAL_CHAT_URL: 'https://social.example.com/api' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: '' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'not a url' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'http://social.example.com/hubs' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'http://social-chat:8080/hubs/chat' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'https://a:b@social.example.com' },
      { NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: 'https://social.example.com/?a=1' },
    ])('should reject %j in production', (change) => {
      expect(() =>
        parseFrontendEnv({ ...production, ...chat, ...change })
      ).toThrow('Invalid environment variables')
    })
  })
})
