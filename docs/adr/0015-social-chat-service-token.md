# ADR-0015: Sign in to social-chat with a short-lived ES256 token

- Status: Accepted
- Date: 2026-12-31
- Scope: service token issued by core-api, its signing keys, and when chat access ends after sign-out
- Related: [ADR-0001](0001-auth-session-protocol.md), [social-chat architecture §5](../social-chat/ARCHITECTURE.md#5-sign-in), [backlog card CH-B2](../scrum/backlog/chat.md), [key rotation](../specs/auth/SERVICE-TOKEN-KEYS.md)

## Context

`social-chat` is a separate .NET service with its own database. It must know who the caller is, but two things block the existing access JWT:

- It is signed with HS256. Any service that can check it can also create it, so sharing the secret would let `social-chat` issue core-api tokens.
- It lives in an HttpOnly cookie, and a browser cannot set a header for a WebSocket. SignalR sends the token in the query string, so that token must be useless elsewhere and expire soon.

core-api checks the session in PostgreSQL on every request (ADR-0001). `social-chat` has no access to that table.

## Decision

1. core-api issues a separate token at `POST /api/auth/service-token`. The caller needs an active session. The endpoint uses the same guard, CSRF `Origin` check and shared throttling as other auth endpoints, with 30 requests per minute per user.
2. The token is a JWT signed with ES256 and has a `kid`. Issuer is `dash-stack-auth`, audience is `dash-stack-social`, and it lives 5 minutes. The claims are listed in the architecture document.
3. `platformRole` is read from the database each time a token is issued. It is absent for people without a role.
4. Public keys are at `GET /api/auth/.well-known/jwks.json`. The private keys stay in core-api. The key set holds one or two keys, so a key can be replaced without downtime.
5. `social-chat` checks the token on its own and does not ask core-api about the session.
6. core-api does not accept this token as an access JWT. The access strategy allows only HS256 and audience `dash-stack-api`, and requires `tokenUse: access`.

## Consequences

- **Chat access ends within 5 minutes after sign-out, not at once.** The same limit applies to a revoked session, a password reset, and a deleted account: core-api issues no new token after any of these. A changed or removed platform role also applies from the next token.
- **The 5 minutes depend on `social-chat`.** It must set the allowed clock skew to a few seconds, because the .NET default adds 5 more minutes, and close hub connections when the token expires.
- **Keys must be configured.** Production does not start without valid `SERVICE_TOKEN_SIGNING_KEYS` and `SERVICE_TOKEN_ACTIVE_KEY_ID`. Development and tests start without them, and both endpoints then answer `503`.
- **The key set is not throttled.** It is served from memory. A shared limit would let anyone stop `social-chat` from reading the keys.

## Alternatives considered

- **Share the HS256 secret.** No new keys, but a leak in either service compromises both. Rejected.
- **Ask core-api about the session on every request.** Access would end at once, but every chat message would depend on core-api and add a network call. Rejected for the first version.
- **RS256.** Works the same way with longer signatures. ES256 keeps the token short, which matters in a query string.
- **Publish sign-out events to `social-chat`.** It would close the 5-minute gap, but needs a delivery channel that does not exist yet. It can be added later without changing the token.
