# social-chat

The chat and partner search service: ASP.NET Core on .NET 10 with its own database. Read the [rules](../docs/social-chat/ARCHITECTURE.md) before you change it; [ADR-0014](../docs/adr/0014-social-chat-dotnet-service.md) explains why it is a separate service.

## Run

With the rest of the stack, from the repository root:

```bash
pnpm run docker:up:build
```

The service answers on `http://localhost:8100`. `/health/live` says that the process works. `/health/ready` also needs the database and the public keys of core-api ([Sign-in](#sign-in)), so the service starts without core-api and becomes ready by itself some seconds after core-api answers. Docker shows it as `unhealthy` until then; that does not stop or block any container.

Only the service on the host, with the database in Docker:

```bash
docker compose --env-file backend/.env -f docker-compose.dev.yml run --rm --build social-chat-migrate
cd social-chat
dotnet run --project src/DashStack.SocialChat.Api
```

## Sign-in

The service checks tokens that core-api issues ([rules](../docs/social-chat/ARCHITECTURE.md#5-sign-in)). It does not start without these settings:

| Setting | Value | Compose | `dotnet run` |
|---|---|---|---|
| `ServiceToken__KeySetUrl` | Address of the public keys in core-api. Use `https` outside a private network | `SOCIAL_CHAT_KEY_SET_URL`, by default the `backend` container | `localhost:8000` |
| `Hub__AllowedOrigins__0`, `__1`, … | Pages that may open the hub, for example `https://example.com`: no path, no `/` at the end | `NEXT_PUBLIC_APP_URL`, by default `http://localhost:3000` | `http://localhost:3000` |

core-api needs a key to sign with; without one, this service never becomes ready. Create a key for local work, from the repository root, and restart core-api:

```bash
id="local-$(date +%Y%m%d-%H%M%S)"; printf '\nSERVICE_TOKEN_SIGNING_KEYS={"%s":"%s"}\nSERVICE_TOKEN_ACTIVE_KEY_ID=%s\n' "$id" "$(openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -outform DER | base64 | tr -d '\n')" "$id" >> backend/.env
```

Every key has its own ID, because a running service does not read the keys again for an ID it knows. `backend/.env` is not in Git; never commit a key. When core-api runs on the host and this service in Docker, set `SOCIAL_CHAT_KEY_SET_URL=http://host.docker.internal:8000/api/auth/.well-known/jwks.json`.

## Limits

What one person can do. Every value has a default and must be greater than 0, otherwise the service does not start. The [contract](../docs/scrum/backlog/chat.md#06-api-contract) says how they work.

| Setting | Default | What it limits |
|---|---|---|
| `Limits__RequestsPerDay` | 10 | New chat requests in any 24 hours, counted in the database |
| `Limits__RequestAttemptsPerMinute` | 15 | Calls to send a request, also those that fail |
| `Limits__SearchesPerMinute` | 60 | Partner searches; every page is one |
| `Limits__ProfileSavesPerMinute` | 10 | Saves of the profile |
| `Limits__MessagesPerTenSeconds` | 20 | Calls to send a message |
| `Limits__PeoplePerGroup` | 50 | Members and open invites of a group together; at least 2. The client shows 50 too, so change both |
| `Limits__GroupsPerDay` | 5 | New groups in any 24 hours, counted in the database |
| `Limits__GroupInvitesPerDay` | 30 | Invites to groups in any 24 hours, counted in the database. Also the most people in one call |
| `Limits__GroupChangesPerMinute` | 15 | Calls that create or rename a group, invite, remove or leave |

The limits per minute and per 10 seconds are in memory: each instance counts for itself, and a restart starts from zero.

## Database

- `database/ensure-database.sh` creates the `social_chat` database and user and closes the core database to that user. Compose runs it on every start (`social-chat-db-init`), so it also works on a volume that already has data. Elsewhere, run it once as the server administrator.
- The password comes from `SOCIAL_CHAT_DB_PASSWORD`. Without it Compose uses a default for local work only. The service reads the same variable, and it replaces the password in the connection string. If you changed it for Compose, also set it when you run the service or a migration on the host:

  ```bash
  SOCIAL_CHAT_DB_PASSWORD='<password>' dotnet run --project src/DashStack.SocialChat.Api
  ```

- Each instance keeps at most 20 connections for requests (`DatabaseConnectionString`), because core-api uses the same server and PostgreSQL allows 100 by default. Count this when you add instances.
- Migrations are a separate step. In Compose it is `social-chat-migrate`; on the host:

```bash
dotnet run --project src/DashStack.SocialChat.Api -- migrate
```

Add a migration:

```bash
dotnet tool restore
dotnet ef migrations add <Name> \
  --project src/DashStack.SocialChat.Infrastructure \
  --startup-project src/DashStack.SocialChat.Api \
  --output-dir Persistence/Migrations
```

## Check

```bash
dotnet build
dotnet format --verify-no-changes
dotnet test
```

Integration tests need a running Docker. Partner search with 50,000 profiles, and messages in a group with 50 connected members, are measured only on request, because the time depends on the machine. The commands print the times, and the first one also the query plans:

```bash
dotnet run --project tests/DashStack.SocialChat.IntegrationTests -- -explicit only -class '*PartnerSearchSpeedTests' -showLiveOutput
dotnet run --project tests/DashStack.SocialChat.IntegrationTests -- -explicit only -class '*GroupMessageSpeedTests' -showLiveOutput
```

The build also writes `openapi/social-chat.json`; commit it when it changes, because CI compares it with the code. The frontend has types made from it: run `pnpm --filter frontend social-chat:generate` and commit them too.
