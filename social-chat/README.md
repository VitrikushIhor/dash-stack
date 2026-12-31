# social-chat

The chat and partner search service: ASP.NET Core on .NET 10 with its own database. Read the [rules](../docs/social-chat/ARCHITECTURE.md) before you change it; [ADR-0014](../docs/adr/0014-social-chat-dotnet-service.md) explains why it is a separate service.

## Run

With the rest of the stack, from the repository root:

```bash
pnpm run docker:up:build
```

The service answers on `http://localhost:8100`. `/health/live` says that the process works, `/health/ready` also needs the database.

Only the service on the host, with the database in Docker:

```bash
docker compose --env-file backend/.env -f docker-compose.dev.yml run --rm --build social-chat-migrate
cd social-chat
dotnet run --project src/DashStack.SocialChat.Api
```

## Database

- `database/ensure-database.sh` creates the `social_chat` database and user and closes the core database to that user. Compose runs it on every start (`social-chat-db-init`), so it also works on a volume that already has data. Elsewhere, run it once as the server administrator.
- The password comes from `SOCIAL_CHAT_DB_PASSWORD`. Without it Compose uses a default for local work only. The service reads the same variable, and it replaces the password in the connection string. If you changed it for Compose, also set it when you run the service or a migration on the host:

  ```bash
  SOCIAL_CHAT_DB_PASSWORD='<password>' dotnet run --project src/DashStack.SocialChat.Api
  ```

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

Integration tests need a running Docker. The build also writes `openapi/social-chat.json`; commit it when it changes, because CI compares it with the code.
