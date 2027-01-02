# social-chat architecture

Rules for the chat and partner search service. How to run it is in [`social-chat/README.md`](../../social-chat/README.md), why it is separate and why it is .NET in [ADR-0014](../adr/0014-social-chat-dotnet-service.md). The work is in the [backlog](../scrum/backlog/chat.md), the look and copy in the [design spec](../design-system/chat/README.md).

## 1. Stack

- ASP.NET Core on .NET 10, C# with nullable reference types, SignalR, EF Core with Npgsql, PostgreSQL. The product owner chose .NET on 2026-12-31 to work with it in a real service.
- The SDK version is pinned in `social-chat/global.json`, package versions in `Directory.Packages.props`. Warnings are errors.
- Do not add MediatR, AutoMapper or FluentAssertions: their current versions need a commercial licence, and the service does not need them. Call handlers directly, map by hand, assert with xUnit.

## 2. Layout and dependencies

```
social-chat/
├── src/
│   ├── DashStack.SocialChat.Domain/          entities, value objects, policies, domain errors
│   ├── DashStack.SocialChat.Application/     handlers, commands, queries, ports, read models
│   ├── DashStack.SocialChat.Infrastructure/  EF Core, repositories, clock, Redis, HTTP clients
│   └── DashStack.SocialChat.Api/             endpoints, hub, authentication, error mapping
└── tests/
    ├── DashStack.SocialChat.UnitTests/
    ├── DashStack.SocialChat.IntegrationTests/
    └── DashStack.SocialChat.ArchitectureTests/
```

- Dependencies go inward: `Api → Application → Domain`, `Infrastructure → Application → Domain`. `Api` references `Infrastructure` only to register services. Architecture tests check this.
- `Domain` has no package references: no EF Core, no ASP.NET Core.
- Inside a layer, group files by feature: `Profiles`, `Partners`, `Requests`, `Conversations`, `Groups`, `Safety`, `Moderation`.
- One handler per scenario. Reads return read models, not entities.
- A hub event is sent after the commit through a port such as `IRequestEvents`. It never fails the request: REST is the source of truth. It goes to people by their ID (`Clients.User`), not to a SignalR group, and only to members that were read in the same transaction.
- Hub methods and endpoints only read input, call a handler and map the result.

## 3. API

- Minimal APIs under `/v1`, one endpoint group per feature. JSON is camelCase, enum values are `UPPER_SNAKE_CASE`, times are UTC in ISO 8601.
- Errors are `application/problem+json` with an extra `code` from the list in the backlog (§0.6). Every error has one, also those of the framework (`ErrorResponses`). Hub methods return the same codes in `HubError`, next to the result: SignalR hides the text of exceptions. Expected failures are results (`Result<T>` with a `Failure`), not exceptions.
- A request DTO accepts null and any text, and the domain checks it. So `VALIDATION_FAILED` names every wrong field at once ([§0.6](../scrum/backlog/chat.md#06-api-contract)), and the rules are in one place. Check text that other people see with `UserText`: `CheckLine` for names and titles, `CheckText` for the rest.
- A property that holds a code as text, such as a language, has `[CodeOf(...)]`. Then the OpenAPI document lists the allowed values.
- A resource of another person is `404`, not `403`.
- Limits are for one person, never for an address or for everyone. A limit per minute is an ASP.NET Core rate limiting policy (`LimitCalls` with a name from `CallLimits`), in the memory of the instance. It runs after sign-in and before the handler. A limit per day is a rule in the handler and is counted in the database. Both answer `RATE_LIMITED`, and the values are in `LimitOptions`. The policies do not see hub methods, so a handler asks a port such as `IMessageLimits` there.
- A cursor is encrypted and bound to the person and the filters (`EncryptedCursor`), because some hold a hidden value.
- The contract is the OpenAPI document of the service. It is committed, and CI fails when it differs from the code. The frontend generates its types from it.

## 4. Data

- A user ID comes from core-api as a cuid string. Store it as `text`; never parse it. Our own IDs are UUID v7.
- Constraints from the data model live in the database (unique and check constraints), not only in code. Concurrency rules are tested with parallel calls.
- Take the lists and lengths in a constraint from the domain code, so they cannot differ. Enums are stored as text with the same `UPPER_SNAKE_CASE` codes as in the API (`EnumCode`).
- The service opens at most 20 connections: the PostgreSQL server is shared with core-api and allows 100 by default. A request holds one only while it uses the database.
- Migrations are a separate step before the service starts, never a side effect of starting in production.
- Locks are always taken in this order, each one only when it is needed. So there is no deadlock, and `GroupRaceTests` runs everything at once to prove it:
  1. the person who acts (advisory lock), for everything that a limit of a day counts: requests, groups, invites;
  2. the pair of people (advisory lock), for their requests and their chat;
  3. the row of the conversation (`FOR UPDATE`), for its messages, members, invites and name. At most one conversation in a transaction; who needs more takes them in the order of their IDs;
  4. rows of members, invites and requests.
- Code that changes the requests or the chat of two people runs inside of `IRequestRepository.LockPairAsync` and reads the state again after it. Sending uses `LockSenderAndPairAsync`: the sender first, the pair second. Never wait for a sender while you hold a pair.
- Code that changes a group, its members or its invites, also accepting and declining, calls `IGroupRepository.LockGroupAsync` first and decides with what it returns. A stranger gets null there and makes nobody wait.
- Count for a limit of a day in rows that nothing else deletes (`group_actions`), otherwise deleting the thing gives attempts back.
- Code that adds a message or changes the members of a chat locks the row of the conversation first (`IMessageRepository.LockChatAsync`) and reads the members after it. Send no event and wait for nothing else while you hold it.
- What a group says about a change (`SystemMessage`) is made by the method of `Group` that makes the change, and `IGroupRepository.SaveAsync` saves both together. After the commit, `IMessageEvents.GroupChanged` sends it. A new kind of change adds a `SystemEvent`; a client skips one that it does not know.
- `last_read_seq` moves in one statement that compares again after a wait (`ReadMarkRepository`), without the lock of the chat. So reading never slows sending, and a parallel call never moves the mark back.
- A count that a person sees has a maximum, and the query stops when it has found that many. Rows that do not count on the way are still read: for unread messages, my own ones after my mark. With a plain limit PostgreSQL can read everything, when it expects fewer rows than the limit; `ConversationReader` shows how to avoid that.
- Never tell a whole group that one member has read something: with 50 members that is 50 times 50 events. Only the authors get a number (`ReadCountsUpdated`), counted after the mark is saved, so the last of parallel readers counts all of them.
- Write every index by hand, also for a foreign key: the automatic ones are off. `ConversationPlanTests` and `GroupPlanTests` show how to check the plan of a query that the service sends.
- A migration that changes rows is tested from the migration before it, with and without rows, and in both directions.
- Use `TimeProvider`, never `DateTime.UtcNow`.
- Reads use `AsNoTracking` and projections. List endpoints run a constant number of queries.

## 5. Sign-in

core-api issues a service token (CH-B2). social-chat only checks it.

| Part | Value |
|---|---|
| Endpoint in core-api | `POST /api/auth/service-token` returns `{ "token", "expiresAt" }` |
| Public keys | `GET /api/auth/.well-known/jwks.json` |
| Algorithm | ES256 with `kid` |
| `iss`, `aud` | `dash-stack-auth`, `dash-stack-social` |
| `sub` | User ID |
| `sessionId` | Session ID in core-api |
| `platformRole` | `MODERATOR`, `SENIOR_MODERATOR` or `PLATFORM_ADMIN`; absent for other people |
| Life | 5 minutes |

- Accept only ES256, this issuer and this audience. The allowed clock difference is 5 seconds.
- Everything needs sign-in, also an unknown path. An endpoint that does not, such as health, says so with `AllowAnonymous`.
- The token is in the `Authorization` header for REST and in `access_token` for the hub only.
- The hub works only over WebSocket and without negotiation: `negotiate` answers `404`, so a client must set `skipNegotiation`. The hub closes the connection when the token expires. The client then connects again with a new token.
- The hub rejects a request with a missing or foreign `Origin` (`403`), because browsers do not apply CORS to a WebSocket. REST has no CORS rules: the browser reaches it through Next.js.
- The public keys are read at start and every 5 minutes. A token with an unknown `kid` causes one more read, but reads are at least 10 seconds apart. A failed read, or an answer without a usable key, keeps the known keys for at most 1 hour after the last successful read.
- Without keys every token is rejected with `401`, and `/health/ready` is unhealthy, so the instance gets no traffic. It becomes ready by itself when it reads the keys. While keys are known, a core-api outage changes nothing.
- Endpoints and hub methods get the person with `User.GetCurrentUser()` and pass this `CurrentUser` (ID, session ID, role) to the handler. A user ID in the input is never the caller. A role that the service does not know counts as no role.

## 6. Logs and privacy

- Never log message text, introductions, report details, tokens or the query string of the hub.
- The same goes for profile text. An error names a field and a reason, never the value.
- Other people get `PublicProfile`, never `MyProfile`. It has no time zone, settings or exact time of the last visit. `Partner` adds activity as a range.
- The sender of a request never learns that it was declined. `ChatRequest.StatusFor` is the only way to tell a person its state.
- The owner of a group never learns about a decline either. A declined invite is open for everyone but the invited person (`OpenForOwner`) and keeps its place until it expires. `SilentGroupDeclineTests` compares every answer with the one for silence; add a new path there.
- People in a group see `GroupPerson` of each other, also of a hidden profile, and never more.
- Never log the name of a group, also not the new name that a RENAMED message has in `body`.
- A SYSTEM message has IDs and never names of people. Names come with the answer (`MessagePerson`), so a deleted account has none.
- A member learns how many people have read their message, never who.
- Log IDs, codes, counts and durations. Every line has a request ID.

## 7. Tests

- xUnit. Unit tests for domain and handlers with fake ports. Integration tests with Testcontainers on a real PostgreSQL; the EF Core in-memory provider and SQLite are not allowed.
- Hub tests use a real SignalR client against the test server.
- Test names say the behaviour. Cover success, every error code, access of another person and, where the card asks for it, parallel calls.

## 8. Before a PR

From `social-chat/`:

```bash
dotnet build
dotnet format --verify-no-changes
dotnet test
```

Integration tests need a running Docker.
