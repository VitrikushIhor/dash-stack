# Service token signing keys

core-api signs the `social-chat` token with ES256 ([ADR-0015](../../adr/0015-social-chat-service-token.md)). This page explains how to set the keys and replace them without downtime.

## Configuration

| Variable | Value |
|---|---|
| `SERVICE_TOKEN_SIGNING_KEYS` | JSON object with one or two entries: key ID → private key (EC P-256, PKCS#8 DER, base64 on one line) |
| `SERVICE_TOKEN_ACTIVE_KEY_ID` | ID of the key that signs new tokens; it must be in the object |

A key ID has 1–64 characters: letters, digits, `.`, `_`, `-`. Use a date, for example `2026-12-31`, and never reuse an ID for another key.

Create a key:

```bash
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -outform DER | base64 | tr -d '\n'
```

- Keep the values in the secret manager. Do not commit them or print them in logs or CI. Every environment has its own keys.
- core-api checks the keys at startup. Production does not start if they are missing or wrong. The error does not contain the value.
- All keys in the object appear in `GET /api/auth/.well-known/jwks.json`, public parts only.

## Planned rotation

Every key must be public before it signs, and stay public until its last token expires. Let `old` be the current key and `new` the next one.

1. **Publish.** Add `new` to `SERVICE_TOKEN_SIGNING_KEYS`, keep `SERVICE_TOKEN_ACTIVE_KEY_ID=old`, and deploy every core-api instance. Check that the JWKS of each instance lists both IDs.
2. **Wait** until every `social-chat` instance has read the key set again. It does so every 5 minutes, and the response may be cached for 5 more, so 10 minutes are enough.
3. **Switch.** Set `SERVICE_TOKEN_ACTIVE_KEY_ID=new` and deploy. Old and new core-api instances can run side by side, because both keys are public. Check that a new token has `kid: new` and that chat connects.
4. **Wait** at least 10 minutes after the last instance has switched: 5 minutes of token life plus a margin.
5. **Remove** `old` from `SERVICE_TOKEN_SIGNING_KEYS`, deploy, and delete it from the secret manager.

To roll back before step 5, set `SERVICE_TOKEN_ACTIVE_KEY_ID=old`.

## Leaked key

Do not wait: anyone with the key can sign in to `social-chat` as any user, with any platform role.

1. Replace the object with a single new key, make it active, and deploy every core-api instance.
2. Restart every `social-chat` instance after that, so it drops the cached key and closes open connections. Chat is unavailable for a short time. Without a restart, an instance trusts the old key until its next successful read, normally within 5 minutes; if it cannot read the keys, for at most 1 hour after its last successful read.
3. Check that a token signed with the old key is rejected. Then review the moderation audit in `social-chat` for the time of the leak.

The access JWT secret and core-api sessions are not affected.
