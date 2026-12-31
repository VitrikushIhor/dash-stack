# ADR-0014: Build chat and partner search as a separate .NET service

- Status: Accepted
- Date: 2026-12-31
- Scope: new service `social-chat/`, its database, Docker Compose and CI
- Related: [architecture](../social-chat/ARCHITECTURE.md), [backlog](../scrum/backlog/chat.md), [session protocol](0001-auth-session-protocol.md)

## Context

The product needs partner search, one to one and group chats, and moderation of chat reports. Nothing of this exists in the repository. The backend (core-api) is a NestJS application with one PostgreSQL database, and it has no WebSocket code.

The product owner decided on 2026-12-31 that chat is a .NET service, because they want to work with .NET in a real service.

## Decision

1. **Separate service.** `social-chat/` stands next to `backend/` and is built, tested and started on its own.
2. **.NET.** ASP.NET Core on .NET 10 (long-term support) with SignalR for real time messages, EF Core and Npgsql for data. The layers are Domain, Application, Infrastructure and Api.
3. **Own database on the same server.** The database is `social_chat`, with its own user. That user cannot connect to the core database. Data from core-api comes only through its API or in a token.
4. **The database is prepared by a script that runs on every start**, not by the init scripts of the `postgres` image: those run only on a new volume, and developers already have one.
5. **Migrations are a separate command** (`migrate`) of the same image. The service itself never changes the schema.
6. **The OpenAPI document is committed.** The build writes it, and CI fails when it differs.

## Why a separate service

- Chat keeps many connections open for a long time. It can be scaled and restarted without touching the rest of the product.
- Its data has no foreign keys to core data; it needs only a user ID.
- A second language in one process is not possible, so choosing .NET already means a separate service.

## Alternatives considered

- **A NestJS module in `backend/`.** It would reuse the session, the database and the deployment, and it is less work. Rejected by the product owner in favour of .NET.
- **A separate service that shares the core database.** No second database and no sync, but any migration in core-api could break chat, and an error in chat could expose core data.
- **A separate PostgreSQL server.** Stronger isolation, but one more server to run and back up. The database can be moved later, because nothing joins across the two.
- **Running migrations when the service starts.** One step less, but several instances would start with the right to change the schema, and a failed migration would look like a failed start.

## Consequences

- The repository has a second language and toolchain. Developers need the .NET 10 SDK to work on chat; everyone else can use the Docker image.
- core-api must issue a token for the service, because sharing its secret is unsafe (CH-B2, ADR-0015). Chat access ends some minutes after sign-out, not at once.
- Deleting an account must reach two databases, so it needs an outbox (CH-B12).
- `CONNECT` on the core database is revoked from `PUBLIC`. Any other database user that is not a superuser or the owner now needs an explicit grant.
- The service user owns its database, so the running service could change the schema. A second user only for migrations can be added when the service gets a production environment.
- The pre-commit hook does not check this service. CI does.
